// ============================================
// chatbot-frontend.js - Frontend do Chatbot (VERSÃO COMPLETA CORRIGIDA)
// ============================================

// ============================================
// 🆕 PERFIS / PÁGINAS (usado para o chatbot ajudar no painel certo)
// ============================================
// ============================================
// 🆕 Garante o gerenciador de botões (draggable.js) em TODAS as páginas
// (aluno, professor, setores...): se a página não carregou o draggable.js,
// ele é carregado automaticamente da mesma pasta deste arquivo.
// ============================================
(function garantirGerenciadorDeBotoes() {
    if (window.__garantirWidgets) return;
    window.__garantirWidgets = true;
    const atual = document.currentScript && document.currentScript.src;
    const base = atual ? atual.replace(/[^\/?#]*([?#].*)?$/, '') : 'js/';
    const carregar = () => {
        if (window.__widgetsManager || document.querySelector('script[src*="draggable.js"]')) return;
        const s = document.createElement('script');
        s.src = base + 'draggable.js';
        document.head.appendChild(s);
    };
    if (document.readyState === 'complete') setTimeout(carregar, 1500);
    else window.addEventListener('load', () => setTimeout(carregar, 1500));
})();

// Nome do assistente (mantenha igual ao ASSISTENTE.nome do backend)
const CHATBOT_NOME = 'Plena';

const CHATBOT_PERFIS = {
    NOMES: {
        professor: 'Professor', aluno: 'Aluno', adminSimples: 'Administrador', superAdmin: 'Super Administrador',
        setorPedagogico: 'Setor Pedagógico', coordenacaoPatio: 'Coordenação de Pátio', cozinha: 'Cozinha',
        gestaoGeral: 'Gestão Geral', enfermaria: 'Enfermaria', supervisao: 'Supervisão', psicologia: 'Psicologia',
        assistenteSocial: 'Assistente Social', protagonismo: 'Protagonismo', biblioteca: 'Biblioteca',
        secretaria: 'Secretaria', recepcao: 'Recepção', gestaoAdm: 'Gestão Administrativa', login: 'Login',
        padrao: 'EducaPleno'
    },
    // Papel do usuário (user.role) -> perfil
    ROLE_PARA_PERFIL: {
        aluno: 'aluno', professor: 'professor', admin: 'adminSimples', super_admin: 'superAdmin',
        gestao_geral: 'gestaoGeral', 'gestao-geral': 'gestaoGeral', enfermaria: 'enfermaria', cozinha: 'cozinha',
        coordenacao_patio: 'coordenacaoPatio', 'coordenacao-patio': 'coordenacaoPatio',
        setor_pedagogico: 'setorPedagogico', 'setor-pedagogico': 'setorPedagogico',
        supervisao: 'supervisao', psicologia: 'psicologia',
        'assistente-social': 'assistenteSocial', assistente_social: 'assistenteSocial',
        protagonismo: 'protagonismo', biblioteca: 'biblioteca', secretaria: 'secretaria', recepcao: 'recepcao',
        'gestao-adm': 'gestaoAdm', gestao_adm: 'gestaoAdm'
    },
    // Caminho da página -> perfil (da regra mais específica para a mais geral).
    // Só o CAMINHO é analisado (nunca ?parametros), para "?aluno=1" não enganar.
    ROTAS: [
        [/supervis/, 'supervisao'],
        [/psicolog/, 'psicologia'],
        [/assistente[-_ ]?social/, 'assistenteSocial'],
        [/protagonismo/, 'protagonismo'],
        [/biblioteca/, 'biblioteca'],
        [/secretaria/, 'secretaria'],
        [/recep[cç][aã]o/, 'recepcao'],
        [/gestao[-_ ]?adm/, 'gestaoAdm'],
        [/gestao[-_ ]?geral/, 'gestaoGeral'],
        [/enfermaria/, 'enfermaria'],
        [/cozinha/, 'cozinha'],
        [/coordenacao[-_ ]?patio/, 'coordenacaoPatio'],
        [/setor[-_ ]?pedagogico/, 'setorPedagogico'],
        [/admin[-_ ]?simples/, 'adminSimples'],
        [/(^|\/)admin(\.html)?$|super[-_ ]?admin/, 'superAdmin'],
        [/\/professor|(^|\/)(index|dashboard)(\.html)?$/, 'professor'],
        [/\/aluno|aluno\.html|capturar-face|validar-face|resultado-aluno|editar-perfil|minhas-provas|meus-resultados/, 'aluno'],
        [/\/login|login\.html|\/register|\/cadastro|recuperar-senha|trocar-senha/, 'login']
    ],
    // Seção do painel admin (admin.currentSection / data-module) -> perfil
    SECOES_ADMIN: {
        'supervisao': 'supervisao', 'psicologia': 'psicologia', 'assistente-social': 'assistenteSocial',
        'protagonismo': 'protagonismo', 'biblioteca': 'biblioteca', 'secretaria': 'secretaria',
        'recepcao': 'recepcao', 'gestao-adm': 'gestaoAdm', 'gestao-geral': 'gestaoGeral',
        'setor-pedagogico': 'setorPedagogico', 'enfermaria': 'enfermaria', 'enfermaria-monitoramento': 'enfermaria',
        'cozinha': 'cozinha', 'cozinha-monitoramento': 'cozinha', 'coordenacao-patio': 'coordenacaoPatio',
        'admin-simples': 'adminSimples'
    },
    normalizar(t) {
        return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    }
};

class SistemaProvasChatbot {
    constructor() {
        this.isOpen = false;
        this.isTyping = false;
        this.conversation = [];
        this.userData = this.getUserData();
        this.currentPage = this.detectCurrentPage();
        this.sessionId = this.generateSessionId();
        
        this.config = {
            maxMessageLength: 500,
            maxConversationHistory: 50,
            responseTimeout: 45000,
            autoCloseInactive: 600000
        };
        
        this.inactivityTimer = null;
        this.messageQueue = [];
        this.isProcessing = false;
        this.connectionStatus = 'online';
        this.hasNewMessages = false;
        
        this.init();
        this.setupEventListeners();
        this.loadConversation();
        this.networkMonitor();
        
        setTimeout(() => this.showWelcomeMessage(), 1000);
    }

    generateSessionId() {
        return 'chatbot_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }
    
    getUserData() {
        try {
            const userData = localStorage.getItem('user_data');
            return userData ? JSON.parse(userData) : { role: 'guest' };
        } catch (error) {
            return { role: 'guest' };
        }
    }

    // ============================================
    // 🆕 CONTEXTO DA PÁGINA (perfil + seção + aba)
    // Ordem: painel aberto no admin > caminho da página > papel do usuário
    // ============================================
    resolverContexto() {
        const P = CHATBOT_PERFIS;
        const caminho = P.normalizar(window.location.pathname);
        let perfil = null;
        let secao = null;
        let tituloPagina = null;

        // 1) Dentro do painel admin: o módulo aberto (iframe) ou a seção atual define o perfil
        const ehAdmin = /(^|\/)admin(\.html)?$/.test(caminho) || document.getElementById('contentArea') !== null && document.getElementById('pageTitle') !== null;
        if (ehAdmin) {
            const modulo = document.querySelector('.iframe-module-wrapper[data-module]');
            secao = (modulo && modulo.dataset.module) || (window.admin && window.admin.currentSection) || null;
            const titulo = document.getElementById('pageTitle');
            tituloPagina = titulo ? titulo.textContent.trim() : null;
            perfil = (secao && P.SECOES_ADMIN[secao]) || 'superAdmin';
        }

        // 2) Caminho da página
        if (!perfil) {
            for (const [regex, nomePerfil] of P.ROTAS) {
                if (regex.test(caminho)) { perfil = nomePerfil; break; }
            }
        }

        // 3) Papel do usuário logado
        if (!perfil) {
            try {
                const user = JSON.parse(localStorage.getItem('user_data') || '{}');
                perfil = P.ROLE_PARA_PERFIL[P.normalizar(user.role)] || null;
            } catch (e) {}
        }

        // Aba ativa (ex.: "Em Andamento", "Dashboard", "Relatórios")
        let aba = null;
        try {
            const ativa = document.querySelector(
                '.nav-tabs .nav-link.active, .nav-pills .nav-link.active, .tab-btn.active, [role="tab"][aria-selected="true"], .tabs .tab.active'
            );
            if (ativa) aba = ativa.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) || null;
        } catch (e) {}

        if (!tituloPagina) {
            const h = document.title ? document.title.replace(/\s+/g, ' ').trim().slice(0, 80) : null;
            tituloPagina = h || null;
        }

        return {
            perfil: perfil || 'padrao',
            secao,
            aba,
            tituloPagina,
            anoLetivo: (window.AnoLetivo && window.AnoLetivo.ano) || null
        };
    }

    // ============================================
    // 🆕 NOME DO USUÁRIO + SAUDAÇÃO
    // ============================================
    getNomeUsuario() {
        const u = this.userData || {};
        const nome = u.nome || u.name || u.nome_completo || u.fullName || '';
        return String(nome).trim() || null;
    }

    escaparHTML(t) {
        return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    obterSaudacao() {
        const nome = this.getNomeUsuario();
        if (!nome) return 'Olá! Como posso ajudar?';
        const p = nome.split(/\s+/)[0];
        const primeiro = p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
        return `Olá, ${this.escaparHTML(primeiro)}! Como posso ajudar?`;
    }

    // ============================================
    // 🆕 LEITURA DA TELA (abas, botões e campos visíveis)
    // Só envia NOMES de abas/botões/campos — nunca o que foi digitado,
    // nem tabelas/listas (que podem ter nomes de alunos).
    // ============================================
    coletarElementosVisiveis() {
        try {
            const ignorar = '#chatbotContainer, #accessibilityPanel, .accessibility-toggle, .voice-command-toggle, #toggle-buttons-btn, [vw], [vw-access-button]';
            const emLista = 'table, tbody, li, [role="row"], [role="listitem"], [class*="lista"], [class*="list-"], [class*="aluno-"]';
            const limpar = (t) => String(t || '').replace(/\s+/g, ' ').trim();
            const visivel = (el) => {
                if (!el || el.closest(ignorar)) return false;
                const r = el.getBoundingClientRect();
                if (r.width < 2 || r.height < 2) return false;
                const cs = el.ownerDocument.defaultView.getComputedStyle(el);
                return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
            };

            const docs = [document];
            document.querySelectorAll('iframe').forEach(f => {
                try { if (f.contentDocument && f.getBoundingClientRect().width > 2) docs.push(f.contentDocument); } catch (e) { /* outro domínio */ }
            });

            const pegar = (seletor, { max, tamanho = 40, semLista = false }) => {
                const vistos = new Set();
                for (const d of docs) {
                    for (const el of d.querySelectorAll(seletor)) {
                        if (vistos.size >= max) break;
                        if (!visivel(el) || (semLista && el.closest(emLista))) continue;
                        const t = limpar(el.getAttribute('aria-label') || el.textContent || el.title).slice(0, tamanho);
                        if (t && t.length > 1) vistos.add(t);
                    }
                }
                return [...vistos];
            };

            const abas = pegar('.nav-tabs .nav-link, .nav-pills .nav-link, .tab-btn, [role="tab"], .tabs .tab', { max: 10 });
            const botoes = pegar('button, .btn, [role="button"]', { max: 16, tamanho: 32, semLista: true })
                .filter(t => !abas.includes(t));
            const campos = pegar('label', { max: 16, tamanho: 36, semLista: true });

            const partes = [];
            if (abas.length) partes.push('Abas: ' + abas.join(' | '));
            if (botoes.length) partes.push('Botões: ' + botoes.join(' | '));
            if (campos.length) partes.push('Campos: ' + campos.join(' | '));
            return partes.join('. ').slice(0, 850) || null;
        } catch (e) {
            return null;
        }
    }

    getPageContext() {
        const ctx = this.resolverContexto();
        this.contextoAtual = ctx;
        return ctx;
    }

    obterNomePerfil(perfil) {
        return CHATBOT_PERFIS.NOMES[perfil] || CHATBOT_PERFIS.NOMES.padrao;
    }

    // Mostra no cabeçalho do chat em qual painel o assistente está ajudando
    atualizarSubtitulo() {
        const el = document.querySelector('#chatbotContainer .chatbot-subtitle');
        if (!el) return;
        const perfil = this.currentPage || 'padrao';
        el.textContent = perfil === 'padrao' ? 'EducaPleno' : `Ajudando em: ${this.obterNomePerfil(perfil)}`;
        el.title = el.textContent;
    }

    // Recalcula o contexto (o admin troca de seção sem recarregar a página)
    atualizarContexto(abrindo = false) {
        const ctx = this.getPageContext();
        if (ctx.perfil !== 'padrao' && ctx.perfil !== this.currentPage) {
            const anterior = this.currentPage;
            this.currentPage = ctx.perfil;
            this.atualizarSubtitulo();
            this.updateQuickActions();
            if (anterior && anterior !== 'padrao' && (this.isOpen || abrindo)) {
                this.addMessage('system', `📍 Agora estou ajudando no painel de ${this.obterNomePerfil(ctx.perfil)}.`, 'info');
            }
        } else {
            this.atualizarSubtitulo();
        }
    }

    // ============================================
    // DETECTAR PERFIL (mantido por compatibilidade)
    // ============================================
    detectCurrentPage() {
        const ctx = this.getPageContext();
        if (ctx.perfil === 'padrao') {
            const path = window.location.pathname;
            if ((path === '/' || path === '') && localStorage.getItem('auth_token')) {
                this.buscarPerfilDoUsuario();
            }
            console.log('📍 Nenhum perfil específico detectado - usando PADRÃO');
        } else {
            console.log(`📍 Perfil detectado: ${ctx.perfil}${ctx.secao ? ' (seção ' + ctx.secao + ')' : ''}`);
        }
        return ctx.perfil;
    }

    // ============================================
    // BUSCAR PERFIL DO USUÁRIO (FALLBACK)
    // ============================================
    async buscarPerfilDoUsuario() {
        try {
            const token = localStorage.getItem('auth_token');
            if (!token) return;
            
            const response = await fetch('/api/auth/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            if (response.ok) {
                const data = await response.json();
                if (data.success && data.user) {
                    const user = data.user;
                    localStorage.setItem('user_data', JSON.stringify(user));
                    
                    // Atualizar perfil
                    const roleMap = CHATBOT_PERFIS.ROLE_PARA_PERFIL;
                    
                    if (roleMap[user.role]) {
                        this.currentPage = roleMap[user.role];
                        console.log(`✅ Perfil atualizado via API: ${user.role} → ${this.currentPage}`);
                        this.updateQuickActions();
                        this.showWelcomeMessage();
                    }
                }
            }
        } catch (error) {
            console.error('❌ Erro ao buscar perfil:', error);
        }
    }

    // ============================================
    // OBTER SUGESTÕES POR PERFIL
    // ============================================
    obterSugestoesPorPerfil(perfil) {
        const sugestoes = {
            'aluno': [
                '📝 Ver provas pendentes',
                '✅ Ver provas concluídas',
                '📊 Ver resultados',
                '📅 Calendário de provas',
                '🔔 Notificações',
                '👤 Editar perfil'
            ],
            'professor': [
                '📝 Nova prova',
                '🏫 Nova turma',
                '📚 Minhas provas',
                '📊 Resultados',
                '📅 Meu calendário',
                '♿ Adaptar documento',
                '👤 Editar perfil'
            ],
            'adminSimples': [
                '📊 Dashboard',
                '👥 Usuários',
                '🏫 Turmas',
                '📝 Provas',
                '📚 Eixos',
                '🎓 Cursos',
                '📊 Resultados',
                '♿ Adaptar documento'
            ],
            'superAdmin': [
                '📊 Dashboard',
                '👥 Usuários',
                '🏫 Turmas',
                '📝 Provas',
                '🖥️ Monitoramento',
                '📊 Resultados',
                '📚 Eixos',
                '🎓 Cursos',
                '💾 Backups',
                '⚙️ Configurações'
            ],
            'setorPedagogico': [
                '📊 Dashboard',
                '👥 Alunos com Acessibilidade',
                '📝 Provas Adaptadas',
                '📊 Relatórios',
                '♿ Adaptar documento'
            ],
            'coordenacaoPatio': [
                '📊 Dashboard',
                '🍽️ Registrar Refeição',
                '👥 Alunos',
                '🏫 Turmas',
                '📊 Relatórios'
            ],
            'cozinha': [
                '📊 Dashboard',
                '📋 Planejar Refeições',
                '📊 Monitorar',
                '📦 Estoque',
                '📊 Relatórios',
                '⭐ Feedback alunos'
            ],
            'gestaoGeral': [
                '📊 Dashboard',
                '🗂️ Atendimentos',
                '⏰ Atrasos',
                '🔄 Rodízio de Refeições',
                '🏫 Turmas',
                '📊 Relatórios'
            ],
            'enfermaria': [
                '📋 Como iniciar um atendimento?',
                '⏳ Em Atendimento',
                '📷 A câmera não abre',
                '📊 Dashboard',
                '📄 Relatórios'
            ],
            'supervisao': [
                '📝 Registrar atendimento',
                '📄 Advertência',
                '⛔ Suspensão',
                '⏳ Em andamento',
                '✍️ Assinatura',
                '📊 Relatórios',
                '🤝 Acompanhamento',
                '📅 Ano letivo'
            ],
            'psicologia': [
                '📝 Registrar atendimento',
                '📌 Tipos de atendimento',
                '⏳ Em andamento',
                '📅 Remarcar atendimento',
                '🔒 Sigilo',
                '📊 Relatórios',
                '🤝 Acompanhamento'
            ],
            'assistenteSocial': [
                '📝 Registrar atendimento',
                '📌 Tipos de atendimento',
                '⏳ Em andamento',
                '✅ Finalizar atendimento',
                '✍️ Assinatura',
                '📊 Relatórios',
                '🤝 Acompanhamento'
            ],
            'protagonismo': [
                '📝 Registrar atendimento',
                '📋 Histórico',
                '📊 Dashboard',
                '📊 Relatórios',
                '📅 Ano letivo'
            ],
            'biblioteca': ['❓ O que posso fazer aqui?', '📞 Suporte'],
            'secretaria': ['❓ O que posso fazer aqui?', '📞 Suporte'],
            'recepcao': ['❓ O que posso fazer aqui?', '📞 Suporte'],
            'gestaoAdm': ['❓ O que posso fazer aqui?', '📞 Suporte'],
            'login': [
                '🔐 Login',
                '📝 Criar Conta',
                '🔑 Recuperar Senha'
            ],
            'padrao': [
                '📝 Provas',
                '🏫 Turmas',
                '📞 Suporte'
            ]
        };

        return sugestoes[perfil] || sugestoes['padrao'];
    }

    // ============================================
    // OBTER MENSAGEM DE BOAS-VINDAS
    // ============================================
    obterMensagemBoasVindas(perfil) {
        const mensagens = {
            'aluno': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do EducaPleno.\n\n📌 No painel do aluno você pode:\n• 📝 Ver provas pendentes e concluídas\n• 📊 Acompanhar seus resultados\n• 📅 Visualizar o calendário de provas\n• 🔔 Receber notificações\n• 👤 Editar seu perfil\n\nComo posso ajudá-lo hoje? 😊',
            
            'professor': 'Olá Professor(a)! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do EducaPleno.\n\n📌 No painel do professor você pode:\n• 📝 Criar novas provas com IA\n• 🏫 Gerenciar turmas e alunos\n• 📚 Acompanhar minhas provas\n• 📊 Visualizar resultados\n• ♿ Adaptar documentos para acessibilidade\n• 📅 Ver meu calendário\n\nComo posso ajudá-lo hoje? 😊',
            
            'adminSimples': 'Olá Administrador(a)! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do EducaPleno.\n\n📌 No painel administrativo você pode:\n• 📊 Acompanhar o dashboard\n• 👥 Gerenciar usuários\n• 🏫 Gerenciar turmas\n• 📝 Gerenciar provas\n• 📚 Gerenciar eixos\n• 🎓 Gerenciar cursos\n• 📊 Visualizar resultados\n• ♿ Adaptar documentos\n\nComo posso ajudá-lo hoje? 😊',
            
            'superAdmin': 'Olá Super Administrador(a)! 👑 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do EducaPleno.\n\n📌 No painel completo você pode:\n• 📊 Dashboard completo\n• 👥 Gerenciar todos os usuários\n• 🏫 Gerenciar turmas\n• 📝 Gerenciar provas\n• 🖥️ Monitorar violações\n• 📊 Resultados gerais\n• 📚 Gerenciar eixos\n• 🎓 Gerenciar cursos\n• 💾 Gerenciar backups\n• ⚙️ Configurações do sistema\n\nComo posso ajudá-lo hoje? 😊',
            
            'setorPedagogico': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do Setor Pedagógico.\n\n📌 No painel do Setor Pedagógico você pode:\n• 📊 Dashboard com visão geral\n• 👥 Gerenciar alunos com acessibilidade\n• 📝 Gerenciar provas adaptadas\n• 📊 Gerar relatórios\n• ♿ Adaptar documentos\n\nComo posso ajudá-lo hoje? 😊',
            
            'coordenacaoPatio': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Coordenação de Pátio.\n\n📌 No painel você pode:\n• 📊 Dashboard do dia\n• 🍽️ Registrar refeições\n• 👥 Visualizar alunos\n• 🏫 Visualizar turmas\n• 📊 Gerar relatórios\n\nComo posso ajudá-lo hoje? 😊',
            
            'cozinha': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Cozinha.\n\n📌 No painel da Cozinha você pode:\n• 📊 Dashboard com estatísticas\n• 📋 Planejar refeições\n• 📊 Monitorar produção\n• 📦 Gerenciar estoque\n• 📊 Gerar relatórios\n• ⭐ Ver feedback dos alunos\n\nComo posso ajudá-lo hoje? 😊',
            
            'gestaoGeral': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Gestão Geral.\n\n📌 No painel da Gestão Geral você pode:\n• 📊 Dashboard do rodízio\n• 🗂️ Registrar atendimentos a alunos e responsáveis\n• ⏰ Registrar atrasos\n• 🔄 Gerenciar rodízio de refeições\n• 🏫 Visualizar turmas\n• 📊 Gerar relatórios\n\nComo posso ajudá-lo hoje? 😊',
            
            'enfermaria': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Enfermaria.\n\n📌 No painel da Enfermaria você pode:\n• 📋 Iniciar atendimentos (QR Code ou modo manual)\n• ⏳ Acompanhar e finalizar os alunos em atendimento\n• 📊 Ver o dashboard\n• 📄 Gerar relatórios\n\nPergunte o que quiser — posso ajudar com o painel e com outras dúvidas. 😊',
            
            'supervisao': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Supervisão.\n\n📌 No painel da Supervisão você pode:\n• 📝 Registrar advertências, atendimentos e suspensões\n• ✍️ Coletar assinatura por QR Code\n• ⏳ Acompanhar e finalizar atendimentos em andamento\n• 📊 Ver o dashboard e gerar relatórios\n• 🤝 Consultar o acompanhamento compartilhado\n\nComo posso ajudá-lo hoje? 😊',

            'psicologia': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Psicologia.\n\n📌 No painel da Psicologia você pode:\n• 📝 Registrar escutas, manejo de crises e ações em grupo\n• ⏳ Acompanhar, remarcar e finalizar atendimentos\n• 📊 Ver o dashboard e gerar relatórios\n• 🔒 Os registros são confidenciais e criptografados\n\nComo posso ajudá-lo hoje? 😊',

            'assistenteSocial': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do Serviço Social.\n\n📌 No painel do Assistente Social você pode:\n• 📝 Registrar atendimentos (evasão, disciplina, encaminhamentos...)\n• ✍️ Coletar assinatura por QR Code\n• ⏳ Acompanhar e finalizar atendimentos\n• 📊 Ver o dashboard e gerar relatórios\n\nComo posso ajudá-lo hoje? 😊',

            'protagonismo': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do Protagonismo.\n\n📌 Na aba de atendimento você pode:\n• 📝 Registrar atendimentos por categoria\n• 📋 Consultar e filtrar o histórico\n• 📊 Ver estatísticas e gerar relatórios\n\nComo posso ajudá-lo hoje? 😊',

            'biblioteca': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Biblioteca.\n\nMe diga o que você quer fazer neste painel e eu explico o passo a passo. 😊',

            'secretaria': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Secretaria.\n\nMe diga o que você quer fazer neste painel e eu explico o passo a passo. 😊',

            'recepcao': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Recepção.\n\nMe diga o que você quer fazer neste painel e eu explico o passo a passo. 😊',

            'gestaoAdm': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual da Gestão Administrativa.\n\nMe diga o que você quer fazer neste painel e eu explico o passo a passo. 😊',

            'login': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do EducaPleno.\n\n📌 Na página de login você pode:\n• 🔐 Fazer login com email e senha\n• 📝 Criar uma nova conta\n• 🔑 Recuperar sua senha\n\nComo posso ajudá-lo hoje? 😊',
            
            'padrao': 'Olá! 👋 Sou a ' + CHATBOT_NOME + ', sua assistente virtual do EducaPleno.\n\nComo posso ajudá-lo hoje? 😊'
        };

        return mensagens[perfil] || mensagens['padrao'];
    }

    // ============================================
    // ATUALIZAR AÇÕES RÁPIDAS
    // ============================================
    updateQuickActions() {
        const actionsContainer = document.getElementById('chatbotActions');
        if (!actionsContainer) return;
        
        console.log(`🔄 Atualizando ações rápidas para o perfil: ${this.currentPage}`);
        
        // Usar o perfil atual
        const perfil = this.currentPage || this.detectCurrentPage() || 'padrao';
        
        // Se o perfil ainda não foi detectado, tentar buscar do usuário
        let perfilFinal = perfil;
        if (perfilFinal === 'padrao') {
            try {
                const userData = localStorage.getItem('user_data');
                if (userData) {
                    const user = JSON.parse(userData);
                    const roleMap = CHATBOT_PERFIS.ROLE_PARA_PERFIL;
                    if (roleMap[user.role]) {
                        perfilFinal = roleMap[user.role];
                        this.currentPage = perfilFinal;
                        console.log(`✅ Perfil atualizado do localStorage: ${user.role} → ${perfilFinal}`);
                    }
                }
            } catch (e) {}
        }
        
        console.log(`📋 Usando perfil: ${perfilFinal}`);
        
        const actions = this.obterSugestoesPorPerfil(perfilFinal);
        
        actionsContainer.innerHTML = actions.map(action => `
            <button class="chatbot-action-btn" onclick="window.chatbot.suggestAction('${action.replace(/'/g, "\\'")}')" ${this.connectionStatus === 'offline' ? 'disabled' : ''}>
                ${action}
            </button>
        `).join('');
        
        console.log(`✅ ${actions.length} ações rápidas exibidas para ${perfilFinal}`);
    }

    // ============================================
    // MENSAGEM DE BOAS-VINDAS
    // ============================================
    showWelcomeMessage() {
        const lastWelcome = localStorage.getItem('chatbot_last_welcome');
        const today = new Date().toDateString();
        if (lastWelcome === today) return;
        
        // Detectar perfil atual
        const perfil = this.currentPage || this.detectCurrentPage() || 'padrao';
        
        // Tentar obter do user_data se ainda for padrao
        let perfilFinal = perfil;
        if (perfilFinal === 'padrao') {
            try {
                const userData = localStorage.getItem('user_data');
                if (userData) {
                    const user = JSON.parse(userData);
                    const roleMap = CHATBOT_PERFIS.ROLE_PARA_PERFIL;
                    if (roleMap[user.role]) {
                        perfilFinal = roleMap[user.role];
                        this.currentPage = perfilFinal;
                        console.log(`✅ Perfil da boas-vindas: ${user.role} → ${perfilFinal}`);
                    }
                }
            } catch (e) {}
        }
        
        console.log(`👋 Exibindo boas-vindas para: ${perfilFinal}`);
        
        const mensagem = this.obterMensagemBoasVindas(perfilFinal);
        const sugestoes = this.obterSugestoesPorPerfil(perfilFinal);
        
        // Criar botões a partir das sugestões
        let botoesHTML = sugestoes.slice(0, 4).map(s => `
            <button onclick="window.chatbot.suggestAction('${s.replace(/'/g, "\\'")}')" 
                style="background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 6px; padding: 3px 10px; font-size: 12px; cursor: pointer; margin: 2px;">
                ${s}
            </button>
        `).join('');
        
        const welcomeHTML = `
            <div class="message bot" style="background: white; border: 1px solid #e5e7eb; border-radius: 14px; padding: 14px;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                    <span style="font-size: 22px;">👋</span>
                    <strong style="font-size: 15px;">${this.obterSaudacao()}</strong>
                </div>
                <p style="color: #6b7280; font-size: 13px; margin: 0 0 10px 0; white-space: pre-wrap;">${mensagem}</p>
                <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                    ${botoesHTML}
                </div>
                <div style="margin-top: 8px; font-size: 10px; color: #9ca3af; border-top: 1px solid #f3f4f6; padding-top: 6px;">
                    💡 Clique nos botões para perguntas rápidas
                </div>
            </div>
        `;
        
        const messagesContainer = document.getElementById('chatbotMessages');
        if (messagesContainer) {
            // Verificar se já tem mensagem de boas-vindas
            const existing = messagesContainer.querySelector('.message.bot .chatbot-welcome');
            if (!existing) {
                messagesContainer.insertAdjacentHTML('beforeend', welcomeHTML);
                localStorage.setItem('chatbot_last_welcome', today);
            }
        }
        
        // Atualizar ações rápidas
        this.updateQuickActions();
    }

    init() {
        if (!document.getElementById('chatbotContainer')) {
            this.createChatbotHTML();
        }
        this.addDynamicStyles();
        this.setupInactivityTimer();
        this.updateConnectionStatus();
        this.atualizarSubtitulo();
    }

    createChatbotHTML() {
        const chatbotHTML = `
            <div class="chatbot-container" id="chatbotContainer">
                <div class="chatbot-window" id="chatbotWindow" role="dialog" aria-label="Assistente Virtual">
                    <div class="chatbot-header">
                        <div class="header-content">
                            <div class="header-brand">
                                <div class="chatbot-avatar">
                                    <i class="fas fa-graduation-cap"></i>
                                </div>
                                <div class="header-info">
                                    <h3>${CHATBOT_NOME}</h3>
                                    <p class="chatbot-subtitle">EducaPleno</p>
                                </div>
                            </div>
                            <div class="chatbot-status">
                                <div class="status-indicator">
                                    <span class="status-dot" id="statusDot"></span>
                                    <span class="status-text" id="statusText">Online</span>
                                </div>
                            </div>
                        </div>
                        <div class="header-controls">
                            <button class="chatbot-minimize" id="minimizeChatbot" aria-label="Minimizar" title="Minimizar">
                                <i class="fas fa-minus"></i>
                            </button>
                            <button class="chatbot-close" id="closeChatbot" aria-label="Fechar" title="Fechar">
                                <i class="fas fa-times"></i>
                            </button>
                        </div>
                    </div>
                    <div class="chatbot-messages" id="chatbotMessages" role="log" aria-live="polite"></div>
                    <div class="chatbot-actions" id="chatbotActions" role="toolbar" aria-label="Ações rápidas"></div>
                    <div class="chatbot-input-area">
                        <div class="input-wrapper">
                            <textarea id="chatbotInput" rows="1" placeholder="${this.connectionStatus === 'offline' ? 'Conecte-se...' : 'Pergunte qualquer coisa...'}" maxlength="${this.config.maxMessageLength}" ${this.connectionStatus === 'offline' ? 'disabled' : ''}></textarea>
                            <button id="sendMessage" class="send-button" aria-label="Enviar" ${this.connectionStatus === 'offline' ? 'disabled' : ''}>
                                <i class="fas fa-paper-plane"></i>
                            </button>
                        </div>
                        <div class="input-footer">
                            <span class="char-count" id="charCount">0/${this.config.maxMessageLength}</span>
                        </div>
                    </div>
                </div>
                <button class="chatbot-toggle" id="chatbotToggle" aria-label="Abrir assistente" title="Assistente Virtual">
                    <i class="fas fa-graduation-cap"></i>
                    <span class="notification-badge" id="notificationBadge" style="display:none;">1</span>
                </button>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', chatbotHTML);
    }

    addDynamicStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .chatbot-container {
                position: fixed;
                bottom: 20px;
                right: 20px;
                z-index: 10000;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }
            .chatbot-toggle {
                width: 56px;
                height: 56px;
                background: linear-gradient(135deg, #1a56db 0%, #1e40af 100%);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                color: white;
                font-size: 24px;
                cursor: pointer;
                box-shadow: 0 4px 16px rgba(26, 86, 219, 0.35);
                transition: all 0.3s ease;
                border: none;
                outline: none;
                z-index: 10001;
                position: relative;
            }
            .chatbot-toggle:hover {
                transform: scale(1.05);
                box-shadow: 0 6px 24px rgba(26, 86, 219, 0.45);
            }
            .notification-badge {
                position: absolute;
                top: -4px;
                right: -4px;
                background: #ef4444;
                color: white;
                font-size: 11px;
                font-weight: 600;
                min-width: 20px;
                height: 20px;
                border-radius: 10px;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 0 6px;
                border: 2px solid white;
            }
            .chatbot-window {
                position: absolute;
                bottom: 68px;
                right: 0;
                width: 360px;
                max-width: calc(100vw - 40px);
                height: 480px;
                max-height: 60vh;
                background: white;
                border-radius: 16px;
                box-shadow: 0 12px 40px rgba(0, 0, 0, 0.15);
                display: none;
                flex-direction: column;
                overflow: hidden;
                border: 1px solid #e5e7eb;
            }
            .chatbot-window.active { display: flex; }
            .chatbot-header {
                background: linear-gradient(135deg, #1a56db 0%, #1e40af 100%);
                color: white;
                padding: 12px 16px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                flex-shrink: 0;
                border-radius: 16px 16px 0 0;
            }
            .header-content {
                display: flex;
                align-items: center;
                gap: 10px;
                flex: 1;
            }
            .header-brand { display: flex; align-items: center; gap: 8px; }
            .chatbot-avatar {
                width: 32px;
                height: 32px;
                background: rgba(255,255,255,0.2);
                border-radius: 8px;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 16px;
            }
            .header-info h3 { margin: 0; font-size: 14px; font-weight: 600; line-height: 1.2; }
            .chatbot-subtitle { margin: 0; font-size: 10px; opacity: 0.8; }
            .chatbot-status { margin-left: auto; }
            .status-indicator {
                display: flex;
                align-items: center;
                gap: 4px;
                font-size: 10px;
                background: rgba(255,255,255,0.15);
                padding: 3px 8px;
                border-radius: 10px;
            }
            .status-dot {
                width: 6px;
                height: 6px;
                border-radius: 50%;
                background: #10b981;
                animation: blink 2s infinite;
            }
            .header-controls {
                display: flex;
                gap: 4px;
                margin-left: 8px;
            }
            .chatbot-minimize, .chatbot-close {
                background: rgba(255,255,255,0.1);
                border: none;
                color: white;
                font-size: 12px;
                cursor: pointer;
                padding: 4px;
                border-radius: 6px;
                transition: all 0.2s ease;
                width: 24px;
                height: 24px;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .chatbot-minimize:hover, .chatbot-close:hover { background: rgba(255,255,255,0.2); }
            .chatbot-messages {
                flex: 1;
                padding: 16px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 10px;
                background: #f9fafb;
                scroll-behavior: smooth;
            }
            .message {
                max-width: 85%;
                padding: 8px 12px;
                border-radius: 12px;
                line-height: 1.4;
                word-wrap: break-word;
                animation: messageAppear 0.2s ease-out;
                font-size: 13px;
            }
            .message.bot {
                align-self: flex-start;
                background: white;
                color: #1f2937;
                border: 1px solid #e5e7eb;
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                border-radius: 12px 12px 12px 4px;
            }
            .message.user {
                align-self: flex-end;
                background: linear-gradient(135deg, #1a56db 0%, #1e40af 100%);
                color: white;
                border-radius: 12px 12px 4px 12px;
            }
            .message.system {
                align-self: center;
                background: #f3f4f6;
                color: #374151;
                font-size: 12px;
                padding: 6px 12px;
                border-radius: 8px;
                max-width: 90%;
                text-align: center;
                border: 1px solid #e5e7eb;
            }
            .message.error { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
            .message.success { background: #f0fdf4; color: #16a34a; border: 1px solid #bbf7d0; }
            .message.info { background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; }
            .message.warning { background: #fffbeb; color: #d97706; border: 1px solid #fde68a; }
            .message.loading {
                background: white;
                padding: 10px 14px;
                border: 1px solid #e5e7eb;
                border-radius: 12px 12px 12px 4px;
                display: flex;
                align-items: center;
                gap: 8px;
                width: fit-content;
            }
            .loading-dots { display: flex; gap: 4px; }
            .loading-dots span {
                width: 5px;
                height: 5px;
                border-radius: 50%;
                background: #1a56db;
                animation: bounce 1.4s infinite;
            }
            .loading-dots span:nth-child(2) { animation-delay: 0.2s; }
            .loading-dots span:nth-child(3) { animation-delay: 0.4s; }
            .message-time {
                font-size: 9px;
                opacity: 0.5;
                margin-top: 3px;
                text-align: right;
                display: block;
            }
            .message.user .message-time { color: rgba(255,255,255,0.7); }
            .chatbot-input-area {
                padding: 12px 16px;
                border-top: 1px solid #e5e7eb;
                background: white;
                flex-shrink: 0;
            }
            .input-wrapper {
                display: flex;
                align-items: flex-end;
                gap: 8px;
                background: #f9fafb;
                border-radius: 12px;
                padding: 2px;
                border: 1px solid #e5e7eb;
                transition: all 0.3s ease;
            }
            .input-wrapper:focus-within {
                border-color: #1a56db;
                background: white;
                box-shadow: 0 0 0 2px rgba(26,86,219,0.1);
            }
            .chatbot-input-area textarea {
                flex: 1;
                padding: 8px 12px;
                border: none;
                background: transparent;
                font-size: 13px;
                line-height: 1.4;
                resize: none;
                max-height: 60px;
                outline: none;
                font-family: inherit;
            }
            .chatbot-input-area textarea:disabled { cursor: not-allowed; opacity: 0.5; }
            .send-button {
                width: 32px;
                height: 32px;
                border-radius: 8px;
                background: linear-gradient(135deg, #1a56db 0%, #1e40af 100%);
                color: white;
                border: none;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.3s ease;
                flex-shrink: 0;
                font-size: 13px;
            }
            .send-button:hover:not(:disabled) { transform: scale(1.05); }
            .send-button:disabled { opacity: 0.5; cursor: not-allowed; background: #9ca3af; }
            .input-footer { display: flex; justify-content: flex-end; margin-top: 4px; padding: 0 4px; }
            .char-count { font-size: 10px; color: #6b7280; }
            .chatbot-actions {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                padding: 8px 12px;
                border-top: 1px solid #e5e7eb;
                background: white;
                flex-shrink: 0;
            }
            .chatbot-action-btn {
                padding: 4px 10px;
                background: white;
                border: 1px solid #e5e7eb;
                border-radius: 8px;
                font-size: 11px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s ease;
                flex: 1;
                min-width: calc(50% - 2px);
                text-align: center;
                color: #4b5563;
                height: 28px;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 4px;
            }
            .chatbot-action-btn:hover:not(:disabled) {
                background: #1a56db;
                color: white;
                border-color: #1a56db;
            }
            .chatbot-action-btn:disabled { opacity: 0.5; cursor: not-allowed; }
            @keyframes blink { 0%,50% { opacity: 1; } 51%,100% { opacity: 0.6; } }
            @keyframes bounce { 0%,60%,100% { transform: translateY(0); } 30% { transform: translateY(-4px); } }
            @keyframes messageAppear { from { opacity: 0; transform: translateY(4px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
            @media (max-width: 480px) {
                .chatbot-container { bottom: 16px; right: 16px; }
                .chatbot-window { width: calc(100vw - 32px); height: calc(100vh - 120px); max-height: none; bottom: 64px; border-radius: 16px; }
                .chatbot-header { padding: 10px 14px; }
                .chatbot-messages { padding: 12px; gap: 8px; }
                .chatbot-input-area { padding: 10px 14px; }
                .chatbot-actions { padding: 6px 10px; gap: 3px; }
                .chatbot-action-btn { font-size: 10px; height: 26px; padding: 3px 8px; }
                .message { font-size: 12px; padding: 6px 10px; }
            }
            .chatbot-messages::-webkit-scrollbar { width: 3px; }
            .chatbot-messages::-webkit-scrollbar-track { background: transparent; }
            .chatbot-messages::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 2px; }
            .chatbot-messages::-webkit-scrollbar-thumb:hover { background: #9ca3af; }

            /* 🆕 Posição da janela controlada pelo gerenciador de widgets (draggable.js):
               ela abre PARA O LADO do botão (nunca por cima dos outros botões). */
            .chatbot-container[data-fw-h="r"] .chatbot-window { right: calc(100% + 14px); left: auto; }
            .chatbot-container[data-fw-h="l"] .chatbot-window { left: calc(100% + 14px); right: auto; }
            .chatbot-container[data-fw-v="b"] .chatbot-window { bottom: 0; top: auto; }
            .chatbot-container[data-fw-v="t"] .chatbot-window { top: 0; bottom: auto; }
            .chatbot-container[data-fw-h] .chatbot-window { height: min(540px, calc(100vh - 40px)); max-height: calc(100vh - 40px); }
            .chatbot-subtitle { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .chatbot-toggle { touch-action: none; }
            /* o botão fica sempre no canto do container (ignora bottom/right antigos de outros CSS) */
            .chatbot-container .chatbot-toggle { top: auto !important; left: auto !important; right: auto !important; bottom: auto !important; margin: 0 !important; }
            /* Celular: a janela vira uma folha na parte de baixo da tela */
            @media (max-width: 600px) {
                .chatbot-container .chatbot-window,
                .chatbot-container[data-fw-h] .chatbot-window {
                    position: fixed !important;
                    left: 12px !important; right: 12px !important; top: auto !important;
                    bottom: calc(12px + env(safe-area-inset-bottom, 0px)) !important;
                    width: auto !important; max-width: none !important;
                    height: min(78vh, 620px) !important; max-height: none !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    setupEventListeners() {
        document.getElementById('chatbotToggle').addEventListener('click', () => this.toggleChat());
        document.getElementById('closeChatbot').addEventListener('click', () => this.closeChat());
        document.getElementById('minimizeChatbot').addEventListener('click', () => this.minimizeChat());
        document.getElementById('sendMessage').addEventListener('click', () => this.sendMessage());
        
        const textarea = document.getElementById('chatbotInput');
        textarea.addEventListener('input', () => {
            this.adjustTextareaHeight(textarea);
            const count = textarea.value.length;
            document.getElementById('charCount').textContent = `${count}/${this.config.maxMessageLength}`;
        });
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.isOpen) this.closeChat();
        });

        // 🆕 Trocou de seção/aba? Recalcula em qual painel o assistente está ajudando
        document.addEventListener('click', (e) => {
            if (e.target && e.target.closest && e.target.closest('[data-section], .nav-tabs .nav-link, .nav-pills .nav-link, .tab-btn, [role="tab"]')) {
                setTimeout(() => this.atualizarContexto(), 400);
            }
        });
        window.addEventListener('hashchange', () => this.atualizarContexto());
    }

    adjustTextareaHeight(textarea) {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 60) + 'px';
    }

    resetInactivityTimer() {
        if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
        if (this.isOpen) {
            this.inactivityTimer = setTimeout(() => {
                if (this.isOpen) {
                    this.closeChat();
                    this.addMessage('system', '💤 Chat pausado por inatividade.', 'info');
                }
            }, this.config.autoCloseInactive);
        }
    }

    networkMonitor() {
        window.addEventListener('online', () => {
            this.connectionStatus = 'online';
            this.updateConnectionStatus();
        });
        window.addEventListener('offline', () => {
            this.connectionStatus = 'offline';
            this.updateConnectionStatus();
        });
        setInterval(() => {
            if (navigator.onLine && this.connectionStatus !== 'online') {
                this.connectionStatus = 'online';
                this.updateConnectionStatus();
            }
        }, 5000);
    }

    updateConnectionStatus() {
        const statusDot = document.querySelector('.status-dot');
        const statusText = document.querySelector('.status-text');
        if (statusDot && statusText) {
            if (this.connectionStatus === 'online') {
                statusDot.style.background = '#10b981';
                statusDot.style.boxShadow = '0 0 8px #10b981';
                statusText.textContent = 'Online';
                statusText.style.color = '#10b981';
            } else {
                statusDot.style.background = '#ef4444';
                statusDot.style.boxShadow = '0 0 8px #ef4444';
                statusText.textContent = 'Offline';
                statusText.style.color = '#ef4444';
            }
        }
    }

    setupInactivityTimer() {
        const resetTimer = () => {
            if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
            if (this.isOpen) {
                this.inactivityTimer = setTimeout(() => {
                    if (this.isOpen) {
                        this.closeChat();
                        this.addMessage('system', '💤 Chat pausado por inatividade.', 'info');
                    }
                }, this.config.autoCloseInactive);
            }
        };
        const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
        events.forEach(event => document.addEventListener(event, resetTimer, { passive: true }));
        resetTimer();
    }

    toggleChat() {
        this.isOpen = !this.isOpen;
        const windowElement = document.getElementById('chatbotWindow');
        if (this.isOpen) {
            windowElement.classList.add('active');
            this.atualizarContexto(true);
            window.dispatchEvent(new CustomEvent('widgets:abriu', { detail: { id: 'chat' } }));
            document.getElementById('chatbotInput').focus();
            this.updateQuickActions();
            this.resetInactivityTimer();
            this.clearNotification();
        } else {
            windowElement.classList.remove('active');
            this.resetInactivityTimer();
            window.dispatchEvent(new CustomEvent('widgets:fechou', { detail: { id: 'chat' } }));
        }
    }

    minimizeChat() {
        this.isOpen = false;
        document.getElementById('chatbotWindow').classList.remove('active');
        window.dispatchEvent(new CustomEvent('widgets:fechou', { detail: { id: 'chat' } }));
    }

    closeChat() {
        this.isOpen = false;
        document.getElementById('chatbotWindow').classList.remove('active');
        if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
        window.dispatchEvent(new CustomEvent('widgets:fechou', { detail: { id: 'chat' } }));
    }

    addMessage(sender, content, type = 'normal') {
        if (!content || content.trim() === '') return;
        const messagesContainer = document.getElementById('chatbotMessages');
        if (!messagesContainer) return;
        
        const messageId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
        const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        
        let messageClass = sender;
        if (type !== 'normal') messageClass = type;
        
        let contentLimpo = content;
        if (content.includes('<think>')) {
            contentLimpo = content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
            if (!contentLimpo) contentLimpo = content;
        }
        
        const messageHTML = `
            <div class="message ${messageClass}" id="${messageId}" role="article">
                ${this.formatMessage(contentLimpo)}
                <span class="message-time">${time}</span>
            </div>
        `;
        messagesContainer.insertAdjacentHTML('beforeend', messageHTML);
        
        this.conversation.push({ id: messageId, sender, content: contentLimpo, type, time, timestamp: Date.now() });
        this.saveConversation();
        
        setTimeout(() => {
            const element = document.getElementById(messageId);
            if (element) element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
        
        if (!this.isOpen && sender === 'bot') this.showNotification();
        return messageId;
    }

    formatMessage(content) {
        if (!content) return '';
        return content
            .replace(/[<>]/g, (m) => m === '<' ? '&lt;' : '&gt;')
            .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" style="color: #1a56db; text-decoration: underline;">$1</a>')
            .replace(/^\s*[-•]\s+(.*$)/gm, '<div style="display: flex; gap: 4px; margin: 2px 0;"><span>•</span><span>$1</span></div>')
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }

    showTypingIndicator() {
        if (this.isTyping) return;
        const messagesContainer = document.getElementById('chatbotMessages');
        if (!messagesContainer) return;
        
        const typingId = 'typing_' + Date.now();
        const typingHTML = `
            <div class="message bot loading" id="${typingId}">
                <div class="loading-dots"><span></span><span></span><span></span></div>
                <span style="font-size: 11px; color: #6b7280;">Digitando...</span>
            </div>
        `;
        messagesContainer.insertAdjacentHTML('beforeend', typingHTML);
        this.isTyping = true;
        this.typingIndicatorId = typingId;
        setTimeout(() => {
            const indicator = document.getElementById(typingId);
            if (indicator) indicator.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
    }

    hideTypingIndicator() {
        if (!this.isTyping || !this.typingIndicatorId) return;
        const indicator = document.getElementById(this.typingIndicatorId);
        if (indicator) indicator.remove();
        this.isTyping = false;
        this.typingIndicatorId = null;
    }

    showNotification() {
        const badge = document.getElementById('notificationBadge');
        if (!this.isOpen && badge) {
            badge.style.display = 'flex';
            badge.textContent = '1';
            this.hasNewMessages = true;
        }
    }

    clearNotification() {
        const badge = document.getElementById('notificationBadge');
        if (badge) { badge.style.display = 'none'; }
        this.hasNewMessages = false;
    }

    async sendMessage() {
        if (this.connectionStatus === 'offline') {
            this.addMessage('error', '⚠️ Você está offline. Conecte-se à internet.', 'warning');
            return;
        }

        const textarea = document.getElementById('chatbotInput');
        const message = textarea.value.trim();
        if (!message) { textarea.focus(); return; }
        if (message.length > this.config.maxMessageLength) {
            this.addMessage('error', `Mensagem muito longa (${message.length} caracteres). Limite: ${this.config.maxMessageLength}.`, 'error');
            return;
        }
        if (this.isTyping || this.isProcessing) {
            this.messageQueue.push(message);
            this.addMessage('system', 'Aguarde a resposta atual...', 'info');
            return;
        }
        
        this.addMessage('user', message);
        textarea.value = '';
        textarea.style.height = 'auto';
        document.getElementById('charCount').textContent = `0/${this.config.maxMessageLength}`;
        
        textarea.disabled = true;
        document.getElementById('sendMessage').disabled = true;
        this.isProcessing = true;
        
        try {
            this.showTypingIndicator();
            const response = await Promise.race([
                this.getBackendResponse(message),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), this.config.responseTimeout))
            ]);
            this.hideTypingIndicator();
            if (response) this.addMessage('bot', response);
        } catch (error) {
            console.error('❌ Erro no chatbot:', error);
            this.hideTypingIndicator();
            this.addMessage('bot', this.getFallbackMessage(), 'error');
        } finally {
            textarea.disabled = false;
            document.getElementById('sendMessage').disabled = false;
            this.isProcessing = false;
            textarea.focus();
            if (this.messageQueue.length > 0) {
                setTimeout(() => {
                    const nextMessage = this.messageQueue.shift();
                    textarea.value = nextMessage;
                    this.adjustTextareaHeight(textarea);
                    this.sendMessage();
                }, 1000);
            }
        }
    }

    getFallbackMessage() {
        return `Desculpe, estou com dificuldades técnicas.

📞 Entre em contato com o suporte:
Email: caua.veloso@iemasaoluiscentro.net
Telefone: (98) 98308-6504
Site: educapleno.com

🔄 Tente novamente em alguns instantes.`;
    }

    async getBackendResponse(userMessage) {
        const token = localStorage.getItem('auth_token');
        const endpoint = token ? '/api/chatbot/message' : '/api/chatbot/public/message';
        
        this.userData = this.getUserData();
        // 🆕 Contexto da tela atual (perfil, seção, aba, ano letivo)
        this.atualizarContexto();
        const ctx = this.getPageContext();
        const url = window.location.href.toLowerCase();
        const path = window.location.pathname.toLowerCase();

        console.log(`📤 Enviando mensagem | perfil: ${ctx.perfil} | seção: ${ctx.secao || '-'} | aba: ${ctx.aba || '-'}`);

        const requestData = {
            sessionId: this.sessionId,
            message: userMessage,
            conversationHistory: this.conversation.filter(m => m.sender === 'user' || m.sender === 'bot').slice(-10).map(msg => ({
                sender: msg.sender,
                content: msg.content,
                timestamp: msg.timestamp
            })),
            context: {
                currentPage: ctx.perfil,
                currentPath: path,
                fullUrl: url,
                perfil: ctx.perfil,
                secao: ctx.secao,
                aba: ctx.aba,
                tituloPagina: ctx.tituloPagina,
                anoLetivo: ctx.anoLetivo,
                elementosVisiveis: this.coletarElementosVisiveis(),
                userNome: this.getNomeUsuario(),
                userRole: this.userData.role || 'guest',
                timestamp: new Date().toISOString()
            }
        };
        
        const headers = {
            'Content-Type': 'application/json',
            'X-Chatbot-Session': this.sessionId
        };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(requestData)
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Erro ${response.status}: ${errorText || response.statusText}`);
        }
        
        const data = await response.json();
        if (!data.success) throw new Error(data.error || 'Erro na resposta');
        return data.response;
    }

    suggestAction(actionText) {
        if (this.connectionStatus === 'offline') {
            this.addMessage('warning', '⚠️ Esta ação requer internet.', 'warning');
            return;
        }
        const textarea = document.getElementById('chatbotInput');
        textarea.value = actionText;
        this.adjustTextareaHeight(textarea);
        textarea.focus();
        setTimeout(() => this.sendMessage(), 200);
    }

    loadConversation() {
        try {
            const saved = localStorage.getItem('chatbot_conversation');
            if (saved) {
                const parsed = JSON.parse(saved);
                const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);
                this.conversation = parsed.filter(msg => msg.timestamp && msg.timestamp > twentyFourHoursAgo);
                if (this.conversation.length > this.config.maxConversationHistory) {
                    this.conversation = this.conversation.slice(-this.config.maxConversationHistory);
                }
            }
        } catch (error) {
            console.error('❌ Erro ao carregar conversação:', error);
            this.conversation = [];
        }
    }

    saveConversation() {
        try {
            if (this.conversation.length > this.config.maxConversationHistory) {
                this.conversation = this.conversation.slice(-this.config.maxConversationHistory);
            }
            localStorage.setItem('chatbot_conversation', JSON.stringify(this.conversation));
        } catch (error) {
            console.error('❌ Erro ao salvar conversação:', error);
        }
    }

    async clearConversation() {
        const confirmar = await confirm('Limpar histórico da conversa?');
        if (confirmar) {
            this.conversation = [];
            localStorage.removeItem('chatbot_conversation');
            const messagesContainer = document.getElementById('chatbotMessages');
            if (messagesContainer) messagesContainer.innerHTML = '';
            this.addMessage('system', '🗑️ Histórico limpo.', 'info');
            setTimeout(() => this.showWelcomeMessage(), 500);
        }
    }

    // ============================================
    // ENVIAR MENSAGEM DE SISTEMA (NOVO MÉTODO)
    // ============================================
    sendSystemMessage(mensagem) {
        if (!mensagem) return;
        
        // Log no console
        console.log('📢 [chatbot system]', mensagem);
        
        // Adicionar como mensagem do sistema no chat
        this.addMessage('system', mensagem, 'info');
        
        // Se o chat estiver fechado, mostrar notificação no badge
        if (!this.isOpen) {
            this.showNotification();
        }
    }

    debug() {
        console.group('🎓 Chatbot Debug');
        console.log('Session ID:', this.sessionId);
        console.log('Open:', this.isOpen);
        console.log('Processing:', this.isProcessing);
        console.log('Page:', this.currentPage);
        console.log('URL:', window.location.href);
        console.log('Role:', this.userData.role);
        console.log('Status:', this.connectionStatus);
        console.log('Messages:', this.conversation.length);
        console.groupEnd();
    }
}

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    // 🆕 Painéis abertos dentro do admin (iframe) não criam um segundo chatbot:
    // o assistente da página de fora já sabe qual painel está aberto.
    if (window.self !== window.top) return;
    setTimeout(() => {
        try {
            if (!window.chatbot) {
                window.chatbot = new SistemaProvasChatbot();
                window.chatbotDebug = () => window.chatbot.debug();
                window.chatbotClear = () => window.chatbot.clearConversation();
                console.log('🎓 Chatbot inicializado!');
                console.log('💡 Comandos: chatbotDebug(), chatbotClear()');
            } else {
                console.log('🔄 Chatbot já inicializado, atualizando perfil...');
                window.chatbot.currentPage = window.chatbot.detectCurrentPage();
                window.chatbot.updateQuickActions();
            }
        } catch (error) {
            console.error('❌ Falha ao inicializar chatbot:', error);
        }
    }, 1000);
});

if (typeof module !== 'undefined' && module.exports) {
    module.exports = SistemaProvasChatbot;
} else {
    window.SistemaProvasChatbot = SistemaProvasChatbot;
}