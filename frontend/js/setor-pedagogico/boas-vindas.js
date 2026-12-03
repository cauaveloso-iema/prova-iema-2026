// frontend/js/setor-pedagogico/boas-vindas.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    // ============================================================================
    // 🏠 BOAS-VINDAS (HOME)
    // ============================================================================
    loadBoasVindas() {
        const content = document.getElementById('content');
        if (!content) return;

        // Mata o intervalo antigo do relógio (se existir) para evitar múltiplos
        if (this._intervaloRelogioBoasVindas) {
            clearInterval(this._intervaloRelogioBoasVindas);
            this._intervaloRelogioBoasVindas = null;
        }

        const agora = new Date();
        const hora = agora.getHours();
        let saudacao = 'Bom dia';
        let iconeSaudacao = 'fa-sun';
        let corSaudacao = '#f59e0b';

        if (hora >= 12 && hora < 18) {
            saudacao = 'Boa tarde';
            iconeSaudacao = 'fa-cloud-sun';
            corSaudacao = '#f97316';
        } else if (hora >= 18 || hora < 5) {
            saudacao = 'Boa noite';
            iconeSaudacao = 'fa-moon';
            corSaudacao = '#6366f1';
        }

        const nome = (this.currentUser?.nome || 'Servidor(a)').split(' ')[0];

        const dataFormatada = agora.toLocaleDateString('pt-BR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });

        // 🔥 MENSAGEM COMPLETA E DESCRITIVA
        const mensagemCompleta = 'Aqui você acompanha o AEE, autorizações de visitas, gestão e substituição de professores, 2ª chamada e muito mais. Escolha um dos módulos abaixo para começar.';

        const modulos = [];

        if (this.temPermissaoAEE) {
            modulos.push({
                section: 'aee',
                titulo: 'AEE',
                subtitulo: 'Atendimento Educacional Especializado',
                descricao: 'Acompanhamento de alunos com necessidades educacionais específicas',
                icone: 'fa-universal-access',
                cor: 'linear-gradient(135deg, #6366f1, #8b5cf6)'
            });
        }

        if (this.temPermissaoVisitas) {
            modulos.push({
                section: 'visitas',
                titulo: 'Autorização de Visitas',
                subtitulo: 'Controle de visitas e saídas',
                descricao: 'Gerencie autorizações e registros de visitas',
                icone: 'fa-map-marked-alt',
                cor: 'linear-gradient(135deg, #10b981, #059669)'
            });
        }

        if (this.temPermissaoGestaoProfessores) {
            modulos.push({
                section: 'gestao-professores',
                titulo: 'Gestão de Professores',
                subtitulo: 'Cadastro e manutenção',
                descricao: 'Cadastre, edite e gerencie o corpo docente',
                icone: 'fa-chalkboard-teacher',
                cor: 'linear-gradient(135deg, #f59e0b, #d97706)'
            });
        }

        if (this.temPermissaoSubstituicao) {
            modulos.push({
                section: 'substituicao-professores',
                titulo: 'Substituição de Professores',
                subtitulo: 'Registro de substituições e atrasos',
                descricao: 'Controle de ausências e substituições do corpo docente',
                icone: 'fa-people-arrows',
                cor: 'linear-gradient(135deg, #ec4899, #db2777)'
            });
        }

        if (this.temPermissao2Chamada) {
            modulos.push({
                section: 'segunda-chamada',
                titulo: '2ª Chamada',
                subtitulo: 'Registro de provas em segunda chamada',
                descricao: 'Registre e gerencie as segundas chamadas dos alunos',
                icone: 'fa-redo',
                cor: 'linear-gradient(135deg, #06b6d4, #0891b2)'
            });
        }
        if (this.temPermissaoProtocoloProvas) {
            modulos.push({
                section: 'protocolo-provas',
                titulo: 'Protocolo de Provas',
                subtitulo: 'Recebimento de provas',
                descricao: 'Registre o recebimento das provas dos professores',
                icone: 'fa-file-signature',
                cor: 'linear-gradient(135deg, #1e3c72, #2a5298)'
            });
        }

        content.innerHTML = `
            <div class="welcome-container">
                <div class="welcome-hero">
                    <div class="welcome-hero-bg"></div>
                    <div class="welcome-hero-content">

                        <div class="welcome-hero-main">
                            <div class="welcome-hero-left">
                                <div class="welcome-saudacao-icon" style="background: ${corSaudacao}20; color: ${corSaudacao};">
                                    <i class="fas ${iconeSaudacao}"></i>
                                </div>
                                <h1 class="welcome-title">
                                    ${saudacao}, <span>${this.escapeHtml(nome)}</span>! 👋
                                </h1>
                                <p class="welcome-subtitle">
                                    Bem-vindo(a) ao <strong>Setor Pedagógico</strong> do <strong>EducaPleno</strong>. ${this.escapeHtml(mensagemCompleta)}
                                </p>
                                <div class="welcome-data">
                                    <i class="fas fa-calendar-alt"></i>
                                    ${this.escapeHtml(dataFormatada)}
                                </div>
                            </div>

                            <div class="welcome-hero-right">
                                <div class="welcome-relogio-card">
                                    <div class="welcome-relogio-topo">
                                        <i class="fas fa-clock"></i>
                                        <span>Horário atual</span>
                                    </div>
                                    <div class="welcome-relogio-hora" id="welcomeRelogioHora">--:--</div>
                                    <div class="welcome-relogio-segundos" id="welcomeRelogioSegundos">--s</div>
                                    <div class="welcome-relogio-periodo" id="welcomeRelogioPeriodo">—</div>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>

                ${modulos.length > 0 ? `
                    <div class="welcome-modulos-section">
                        <div class="welcome-modulos-header">
                            <h2><i class="fas fa-th-large"></i> Módulos Disponíveis</h2>
                            <span class="welcome-modulos-count">${modulos.length} ${modulos.length === 1 ? 'módulo' : 'módulos'}</span>
                        </div>
                        <div class="welcome-modulos-grid">
                            ${modulos.map(m => `
                                <div class="welcome-modulo-card" onclick="setorPedagogico.navigateTo('${m.section}')">
                                    <div class="welcome-modulo-icon" style="background: ${m.cor};">
                                        <i class="fas ${m.icone}"></i>
                                    </div>
                                    <div class="welcome-modulo-body">
                                        <h3>${m.titulo}</h3>
                                        <p class="welcome-modulo-subtitulo">${m.subtitulo}</p>
                                        <p class="welcome-modulo-descricao">${m.descricao}</p>
                                    </div>
                                    <div class="welcome-modulo-arrow">
                                        <i class="fas fa-arrow-right"></i>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : `
                    <div class="welcome-empty">
                        <i class="fas fa-lock"></i>
                        <h2>Nenhum módulo liberado ainda</h2>
                        <p>Solicite ao administrador a liberação dos módulos que você precisa acessar.</p>
                    </div>
                `}

                <div class="welcome-footer">
                    <div class="welcome-footer-item">
                        <i class="fas fa-shield-alt"></i>
                        <span>Acesso seguro</span>
                    </div>
                    <div class="welcome-footer-item">
                        <i class="fas fa-heart" style="color: #ec4899;"></i>
                        <span>EducaPleno</span>
                    </div>
                    <div class="welcome-footer-item">
                        <i class="fas fa-graduation-cap"></i>
                        <span>Setor Pedagógico</span>
                    </div>
                </div>
            </div>
        `;

        // 🔥 Inicia o relógio em tempo real
        this._iniciarRelogioBoasVindas();
    },

    // 🔥 Relógio em tempo real do hero
    _iniciarRelogioBoasVindas() {
        const horaEl = document.getElementById('welcomeRelogioHora');
        const segEl = document.getElementById('welcomeRelogioSegundos');
        const perEl = document.getElementById('welcomeRelogioPeriodo');
        if (!horaEl || !segEl || !perEl) return;

        const atualizar = () => {
            const agora = new Date();
            const hh = String(agora.getHours()).padStart(2, '0');
            const mm = String(agora.getMinutes()).padStart(2, '0');
            const ss = String(agora.getSeconds()).padStart(2, '0');

            horaEl.textContent = `${hh}:${mm}`;
            segEl.textContent = `${ss}s`;

            const h = agora.getHours();
            let periodo = 'Madrugada';
            if (h >= 5 && h < 12) periodo = 'Manhã';
            else if (h >= 12 && h < 18) periodo = 'Tarde';
            else if (h >= 18 && h < 24) periodo = 'Noite';
            perEl.textContent = periodo;
        };

        atualizar();
        this._intervaloRelogioBoasVindas = setInterval(atualizar, 1000);
    },

});
