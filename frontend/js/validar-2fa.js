// ============================================================================
// frontend/js/validar-2fa.js
// 2FA do EducaPleno — o usuário ESCOLHE o método antes de qualquer envio:
//   - Biometria  → NAVEGADOR: passkey WebAuthn (/api/biometria, tipo 'webauthn')
//                  APP KODULAR: biometria nativa (Biometric_Prompt, tipo 'app')
//   - SMS        → o código só é enviado quando o usuário escolhe SMS
//   - Aplicativo autenticador (QR Code / TOTP)
//   - Código de backup
// O botão de biometria só aparece se houver credencial ativa DO AMBIENTE ATUAL.
// Nenhuma mudança é necessária nos blocos do Kodular.
// ============================================================================
'use strict';

(function () {

    const SMS_VALIDADE_PADRAO_SEG = 300;   // validade do código se o servidor não informar
    const SMS_COOLDOWN_SEG = 60;           // intervalo mínimo entre envios

    // ---------------------------------------------------------------------
    // 🔙 RETORNO PARA A PÁGINA DE ORIGEM (ex.: corrigir-prova)
    // Mantenha esta lista igual à do login.js
    // ---------------------------------------------------------------------
    const RETORNO_PAGINAS_PERMITIDAS = {
        '/corrigir-prova.html': ['professor', 'admin', 'super_admin', 'setor_pedagogico', 'supervisao', 'gestao_geral']
    };

    // A página de vínculo vale para qualquer perfil (igual ao login.js)
    const PAGINA_VINCULO = '/vincular-dispositivo.html';

    function voltaParaVinculo() {
        return sessionStorage.getItem('login_return_url') === PAGINA_VINCULO;
    }

    // Se a pessoa precisar refazer o login, o retorno não se perde
    function urlLogin() {
        return voltaParaVinculo() ? '/login.html?redirect=vincular' : '/login.html';
    }

    function obterDestinoFinal(destinoPadrao, role) {
        const salvo = sessionStorage.getItem('login_return_url');
        if (!salvo) return destinoPadrao;
        sessionStorage.removeItem('login_return_url');
        try {
            const url = new URL(salvo, window.location.origin);
            if (url.origin !== window.location.origin) return destinoPadrao;
            if (url.pathname === PAGINA_VINCULO) return PAGINA_VINCULO;
            const rolesPermitidos = RETORNO_PAGINAS_PERMITIDAS[url.pathname];
            if (!rolesPermitidos || !rolesPermitidos.includes(role)) return destinoPadrao;
            return url.pathname + url.search + url.hash;
        } catch (e) {
            return destinoPadrao;
        }
    }

    // ---------------------------------------------------------------------
    // Detecção de ambiente
    // ---------------------------------------------------------------------
    const isKodularWebView = (function () {
        const ua = navigator.userAgent || '';
        return /\bwv\b/i.test(ua)
            || /Kodular/i.test(ua)
            || (typeof window.Kodular !== 'undefined')
            || (typeof window.AppInventor !== 'undefined');
    })();

    // ---------------------------------------------------------------------
    // Utilitários
    // ---------------------------------------------------------------------
    const $ = (id) => document.getElementById(id);

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function decodeJwtPayload(token) {
        try {
            const parts = String(token).split('.');
            if (parts.length !== 3) return null;
            const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
            const json = decodeURIComponent(
                atob(base64).split('').map(c =>
                    '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
                ).join('')
            );
            return JSON.parse(json);
        } catch (_) { return null; }
    }

    function isValidObjectId(id) {
        return typeof id === 'string' && /^[a-fA-F0-9]{24}$/.test(id);
    }

    // Base64url helpers (fluxo WebAuthn do navegador)
    function b64urlParaBuf(b64url) {
        const s = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
        const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
        const bin = atob(s + pad);
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        return buf;
    }

    function bufParaB64url(buf) {
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function limparSessao2fa() {
        ['2fa_token', '2fa_userId', '2fa_message', '2fa_from_social', '2fa_user_nome', '2fa_user_role']
            .forEach(k => sessionStorage.removeItem(k));
    }

    function destinoPorRole(role) {
        if (role === 'super_admin') return '/admin.html';
        if (role === 'admin') return '/admin-simples.html';
        if (role === 'professor') return '/index.html';
        if (role === 'aluno') return '/aluno.html';
        return '/login.html';
    }

    // "(98) •••••-1234" — aceita com ou sem DDI/máscara, com 10 ou 11 dígitos
    function mascararTelefone(phone) {
        let d = String(phone || '').replace(/\D/g, '');
        if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
        if (d.length < 8) return '';
        const final = d.slice(-4);
        return d.length >= 10 ? `(${d.slice(0, 2)}) •••••-${final}` : `•••••-${final}`;
    }

    function formatarTempo(totalSeg) {
        const s = Math.max(0, totalSeg);
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }

    // Erros de rede/JSON viram mensagem amigável; erros do servidor são mantidos
    function mensagemErro(err, padrao) {
        if (!err || err instanceof TypeError || err.name === 'SyntaxError') return padrao;
        return err.message || padrao;
    }

    async function copiarTexto(texto) {
        try {
            await navigator.clipboard.writeText(texto);
            return true;
        } catch (_) {
            return false;
        }
    }

    const TEXTOS_ETAPA = {
        metodos: {
            titulo: 'Como deseja confirmar?',
            sub: 'Escolha uma das opções abaixo.'
        },
        qr: {
            titulo: 'Código do aplicativo',
            sub: 'Abra o aplicativo autenticador e digite o código de 6 dígitos.'
        },
        backup: {
            titulo: 'Código de backup',
            sub: 'Digite um dos códigos de 8 caracteres. Cada código vale para um único acesso.'
        }
    };

    // ---------------------------------------------------------------------
    // Função global que o Kodular chama via EvaluateJavascript.
    // Serve para DOIS usos:
    //   1) Login (padrão)
    //   2) Cadastro da biometria do app (quando instancia._modoBio está definido)
    // ---------------------------------------------------------------------
    window.receberResultadoBiometria = function (sucesso, mensagem) {
        const instancia = window.twoFactorInstance;
        if (!instancia) return;

        // ---- Modo CADASTRO da biometria do app ----
        const modo = instancia._modoBio;
        instancia._modoBio = null;
        if (modo && modo.tipo === 'registrar') {
            if (!sucesso) {
                modo.reject(new Error(mensagem || 'Biometria cancelada.'));
                return;
            }
            fetch('/api/biometria/app/registrar', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${modo.authToken}`,
                    'Content-Type': 'application/json'
                }
            })
            .then(r => r.json())
            .then(d => d.success
                ? modo.resolve(d)
                : modo.reject(new Error(d.error || 'Falha ao ativar biometria.')))
            .catch(() => modo.reject(new Error('Erro de rede ao ativar biometria.')));
            return;
        }

        // ---- Modo LOGIN ----
        if (!sucesso) {
            instancia.showAlert(mensagem || 'Biometria cancelada.', 'error');
            return;
        }

        const token2fa = sessionStorage.getItem('2fa_token');
        if (!token2fa) {
            instancia.showAlert('Sessão expirada. Faça login novamente.', 'error');
            return;
        }

        fetch('/api/biometria/autenticar/nativo', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token2fa}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ nativo: true })
        })
        .then(r => r.json())
        .then(data => {
            if (data.success) {
                instancia.showAlert('Biometria validada.', 'success');
                instancia._finalizarLogin(data.token, data.user, data.redirectTo);
            } else {
                instancia.showAlert(data.error || 'Falha na autenticação nativa.', 'error');
            }
        })
        .catch(() => {
            instancia.showAlert('Erro ao validar biometria nativa.', 'error');
        });
    };

    // ---------------------------------------------------------------------
    // Classe principal
    // ---------------------------------------------------------------------
    class TwoFactorAuth {
        constructor() {
            this.token = sessionStorage.getItem('2fa_token');
            this.userId = sessionStorage.getItem('2fa_userId');
            this.metodoAtual = null;          // null = tela de escolha
            this.verificando = false;
            this.backupCodes = [];
            this.backupTotal = null;          // null = não foi possível consultar
            this.backupPrimeiraVez = false;
            this.qrData = null;
            this.qrSecretHideTimer = null;
            this.biometriaDisponivel = false;
            this.userRoleDestino = null;
            this.telefoneMascarado = '';

            // Estado do SMS — nada é enviado até o usuário escolher SMS
            this.estadoSms = 'inicial';       // inicial | enviando | pronto | falha
            this.smsEnviando = false;
            this.smsExpiresAt = 0;
            this.cooldownUntil = 0;
            this.avisouExpiracao = false;
            this.relogio = null;
            this._alertTimer = null;

            // Estado WebAuthn do fluxo de autenticação (navegador)
            this._bioChallenge = null;
            this._bioOptions = null;
            this._bioLoading = false;

            // Estado do cadastro da biometria do app (ponte com o Kodular)
            this._modoBio = null;

            if (!this.token || !this.userId) {
                this.showAlert('Sessão expirada. Faça login novamente.', 'error');
                setTimeout(() => window.location.href = urlLogin(), 2000);
                return;
            }
            if (!isValidObjectId(this.userId)) {
                this.showAlert('Sessão inválida. Faça login novamente.', 'error');
                setTimeout(() => window.location.href = urlLogin(), 2000);
                return;
            }

            const payload = decodeJwtPayload(this.token);
            if (!payload) {
                this.showAlert('Token inválido. Faça login novamente.', 'error');
                setTimeout(() => window.location.href = urlLogin(), 2000);
                return;
            }
            if (payload.exp && payload.exp * 1000 < Date.now()) {
                this.showAlert('Sessão expirada. Faça login novamente.', 'error');
                setTimeout(() => window.location.href = urlLogin(), 2000);
                return;
            }

            setTimeout(() => this.init(), 100);
        }

        async init() {
            this.setupEventListeners();
            this.mostrarEtapa('metodos');
            this.exibirSaudacao(sessionStorage.getItem('2fa_user_nome'));

            // IMPORTANTE: aqui NÃO se envia SMS. O envio só acontece em selecionarSms().
            await Promise.all([
                this.loadUserData(),
                this.loadBackupCodes(),
                this.verificarBiometriaDisponivel()
            ]);
        }

        // =================================================================
        // INTERFACE — etapas, cabeçalho e progresso
        // =================================================================
        mostrarEtapa(etapa) {
            const emMetodos = etapa === 'metodos';
            this.metodoAtual = emMetodos ? null : etapa;

            $('stepMethods')?.classList.toggle('hidden', !emMetodos);
            $('stepVerify')?.classList.toggle('hidden', emMetodos);
            [['sms', 'smsForm'], ['qr', 'qrForm'], ['backup', 'backupForm']].forEach(([metodo, id]) => {
                $(id)?.classList.toggle('hidden', etapa !== metodo);
            });

            this.setStepper(emMetodos ? 1 : 2);

            const alertas = $('alertContainer');
            if (alertas) alertas.innerHTML = '';

            if (etapa === 'sms') {
                this.atualizarTextoSms();
            } else {
                const t = TEXTOS_ETAPA[etapa];
                if (t) this.setFlowHeader(t.titulo, t.sub);
            }
        }

        setFlowHeader(titulo, subtitulo, opcoes = {}) {
            const t = $('flowTitle');
            const s = $('flowSubtitle');
            if (t) t.textContent = titulo;
            if (s) s.textContent = subtitulo;
            $('flowBadge')?.classList.toggle('hidden', !opcoes.badge);
        }

        // 1 = escolhendo · 2 = confirmando · 3 = concluído
        setStepper(passo) {
            const escolher = $('stepperChoose');
            const confirmar = $('stepperConfirm');
            const estado = (el, numero, atual) => {
                if (!el) return;
                const concluido = passo > atual;
                el.classList.toggle('is-current', passo === atual);
                el.classList.toggle('is-done', concluido);
                const dot = el.querySelector('.stepper-dot');
                if (dot) dot.innerHTML = concluido ? '<i class="fas fa-check"></i>' : String(numero);
            };
            estado(escolher, 1, 1);
            estado(confirmar, 2, 2);
            if (passo === 3) {
                confirmar?.classList.remove('is-current');
                confirmar?.classList.add('is-done');
                const dot = confirmar?.querySelector('.stepper-dot');
                if (dot) dot.innerHTML = '<i class="fas fa-check"></i>';
            }
        }

        exibirSaudacao(nomeCompleto) {
            const nome = String(nomeCompleto || '').trim().split(/\s+/)[0];
            if (!nome) return;
            const alvo = $('userName');
            if (alvo) alvo.textContent = nome;
            $('userGreeting')?.classList.remove('hidden');
        }

        // =================================================================
        // ESCOLHA DO MÉTODO
        // =================================================================
        async selecionarSms() {
            const aindaValido = this.smsExpiresAt > Date.now();
            if (!aindaValido && !this.smsEnviando) this.estadoSms = 'enviando';

            this.mostrarEtapa('sms');
            this.atualizarControlesSms();

            if (aindaValido) {
                // Já existe um código válido: não dispara outro SMS ao voltar para esta opção
                $('smsCode')?.focus();
                return;
            }
            await this.enviarSms();
        }

        selecionarApp() {
            this.mostrarEtapa('qr');
            if (!this.qrData) this.gerarQRCode();
            else $('qrCode')?.focus();
        }

        selecionarBackup() {
            this.mostrarEtapa('backup');
            $('backupCode')?.focus();
        }

        // =================================================================
        // BIOMETRIA — verificar disponibilidade (Kodular ou Navegador)
        // =================================================================
        mostrarBiometria(classeIcone, rotulo) {
            this.biometriaDisponivel = true;
            const icon = $('biometricIcon');
            const txt = $('biometricBtnText');
            if (icon) icon.className = classeIcone;
            if (txt) txt.textContent = rotulo;
            $('biometricSection')?.classList.remove('hidden');
        }

        async verificarBiometriaDisponivel() {
            // =============================================================
            // 1. AMBIENTE KODULAR — biometria nativa (tipo 'app')
            // =============================================================
            if (isKodularWebView) {
                console.log('ℹ️ Kodular detectado — verificando biometria do app.');
                try {
                    const resp = await fetch('/api/biometria/autenticar/iniciar', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${this.token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ ambiente: 'app' })
                    });
                    const data = await resp.json();

                    if (!data.success) {
                        if (data.codigo === 'NO_CREDENTIALS') {
                            console.log('ℹ️ Biometria do app não cadastrada — opção oculta');
                        }
                        return;
                    }

                    this.mostrarBiometria('fas fa-fingerprint', 'Entrar com biometria');
                    console.log('✅ Biometria nativa (Kodular) disponível');
                } catch (err) {
                    console.warn('⚠️ Falha ao checar biometria no Kodular:', err);
                }
                return;
            }

            // =============================================================
            // 2. AMBIENTE NAVEGADOR — WebAuthn (tipo 'webauthn')
            // =============================================================
            if (!window.PublicKeyCredential) {
                console.log('ℹ️ WebAuthn não suportado');
                return;
            }
            try {
                if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
                    const ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
                    if (!ok) {
                        console.log('ℹ️ Sem autenticador de plataforma');
                        return;
                    }
                }
            } catch (_) {}

            try {
                const resp = await fetch('/api/biometria/autenticar/iniciar', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ ambiente: 'navegador' })
                });
                const data = await resp.json();

                if (!data.success) {
                    if (data.codigo === 'NO_CREDENTIALS') {
                        console.log('ℹ️ Nenhuma passkey do navegador cadastrada — opção oculta');
                    }
                    return;
                }

                this._bioChallenge = data._challenge;
                this._bioOptions = data.opcoes;

                if (/iPhone|iPad|Mac/i.test(navigator.userAgent)) {
                    this.mostrarBiometria('fas fa-face-smile', 'Entrar com Face ID / Touch ID');
                } else if (/Android/i.test(navigator.userAgent)) {
                    this.mostrarBiometria('fas fa-fingerprint', 'Entrar com digital');
                } else {
                    this.mostrarBiometria('fas fa-fingerprint', 'Entrar com Windows Hello');
                }
                console.log('✅ Biometria (WebAuthn) disponível');
            } catch (err) {
                console.warn('⚠️ Falha ao checar biometria:', err);
            }
        }

        // =================================================================
        // BIOMETRIA NATIVA (KODULAR) — LOGIN
        // =================================================================
        loginComBiometriaNativa() {
            if (window.AppInventor && typeof window.AppInventor.setWebViewString === 'function') {
                this._modoBio = null; // garante modo LOGIN
                window.AppInventor.setWebViewString('SOLICITAR_BIOMETRIA');
            } else {
                this.showAlert('Biometria indisponível neste aplicativo.', 'error');
            }
        }

        // =================================================================
        // BIOMETRIA NATIVA (KODULAR) — CADASTRO
        // Reaproveita o mesmo comando 'SOLICITAR_BIOMETRIA' que o Kodular já trata.
        // =================================================================
        _registrarBiometriaApp(authToken) {
            return new Promise((resolve, reject) => {
                if (!(window.AppInventor && typeof window.AppInventor.setWebViewString === 'function')) {
                    return reject(new Error('Biometria indisponível neste aplicativo.'));
                }
                this._modoBio = { tipo: 'registrar', authToken, resolve, reject };
                window.AppInventor.setWebViewString('SOLICITAR_BIOMETRIA');
            });
        }

        // =================================================================
        // BIOMETRIA WEBAUTHN (NAVEGADOR) — LOGIN
        // =================================================================
        async loginComBiometria() {
            if (this._bioLoading) return;
            if (!this._bioOptions || !this._bioChallenge) {
                this.showAlert('Biometria indisponível. Escolha outra forma de confirmar.', 'info');
                return;
            }

            this._bioLoading = true;
            const btn = $('biometricBtn');
            const btnText = $('biometricBtnText');
            const icon = $('biometricIcon');
            const originalHTML = btn.innerHTML;

            btn.disabled = true;
            if (icon) icon.className = 'fas fa-spinner fa-spin';
            if (btnText) btnText.textContent = 'Aguardando biometria...';

            try {
                const o = this._bioOptions;
                const publicKey = {
                    challenge: b64urlParaBuf(o.challenge),
                    rpId: o.rpId,
                    timeout: o.timeout || 60000,
                    userVerification: o.userVerification || 'required',
                    allowCredentials: (o.allowCredentials || []).map(c => ({
                        id: b64urlParaBuf(c.id),
                        type: c.type,
                        transports: c.transports || []
                    }))
                };

                let cred;
                try {
                    cred = await navigator.credentials.get({ publicKey });
                } catch (err) {
                    console.error('WebAuthn erro:', err.name, err.message);
                    if (err.name === 'NotAllowedError' || err.name === 'AbortError') {
                        throw new Error('Biometria cancelada. Você pode escolher outra forma de confirmar.');
                    }
                    if (err.name === 'SecurityError') {
                        throw new Error(`Biometria bloqueada pelo navegador (${err.message}). Escolha outra forma de confirmar.`);
                    }
                    throw new Error(err.message || 'Falha na biometria.');
                }

                if (!cred) throw new Error('Biometria cancelada.');

                if (btnText) btnText.textContent = 'Validando...';

                const resp = await fetch('/api/biometria/autenticar/concluir', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        challenge: this._bioChallenge,
                        credential: {
                            id: cred.id,
                            rawId: bufParaB64url(cred.rawId),
                            type: cred.type,
                            response: {
                                clientDataJSON: bufParaB64url(cred.response.clientDataJSON),
                                authenticatorData: bufParaB64url(cred.response.authenticatorData),
                                signature: bufParaB64url(cred.response.signature),
                                userHandle: cred.response.userHandle
                                    ? bufParaB64url(cred.response.userHandle) : null
                            }
                        }
                    })
                });

                const data = await resp.json();
                if (!data.success) {
                    if (data.codigo === 'NO_CREDENTIALS') {
                        this.showAlert('Nenhuma biometria registrada. Escolha outra forma de confirmar.', 'info');
                        $('biometricSection')?.classList.add('hidden');
                        btn.innerHTML = originalHTML;
                        btn.disabled = false;
                        return;
                    }
                    throw new Error(data.error || 'Falha na autenticação.');
                }

                this.showAlert('Biometria validada.', 'success');
                this._finalizarLogin(data.token, data.user, data.redirectTo);
            } catch (err) {
                console.error('❌ Biometria:', err);
                this.showAlert(err.message || 'Falha na biometria.', 'error');
                btn.innerHTML = originalHTML;
                btn.disabled = false;
            } finally {
                this._bioLoading = false;
            }
        }

        // =================================================================
        // OFERECER CADASTRO DE BIOMETRIA (pós-2FA bem-sucedido)
        // Navegador → passkey WebAuthn | App → biometria nativa
        // =================================================================
        async oferecerCadastroBiometria(authToken, role) {
            this.userRoleDestino = role;
            const tipo = isKodularWebView ? 'app' : 'webauthn';

            if (tipo === 'webauthn' && !window.PublicKeyCredential) {
                this.redirecionarFinal();
                return;
            }
            if (tipo === 'app' && !(window.AppInventor && typeof window.AppInventor.setWebViewString === 'function')) {
                this.redirecionarFinal();
                return;
            }

            // Só considera credenciais do MESMO ambiente
            try {
                const resp = await fetch('/api/biometria/minhas', {
                    headers: { 'Authorization': `Bearer ${authToken}` }
                });
                const data = await resp.json();
                if (data.success && Array.isArray(data.biometrias)) {
                    const ativas = data.biometrias.filter(b =>
                        b.ativo !== false && (tipo === 'app' ? b.tipo === 'app' : b.tipo !== 'app')
                    );
                    if (ativas.length > 0) {
                        this.redirecionarFinal();
                        return;
                    }
                }
            } catch (_) {}

            const header = $('mainHeader');
            if (!header) { this.redirecionarFinal(); return; }

            // O título já diz "Acesso autorizado": remove o aviso repetido
            clearTimeout(this._alertTimer);
            const alertas = $('alertContainer');
            if (alertas) alertas.innerHTML = '';

            // Esconde tudo da tela de 2FA
            ['stepMethods', 'stepVerify', 'backupCodesPanel', 'flowFooter']
                .forEach(id => $(id)?.classList.add('hidden'));

            this.setStepper(3);
            this.setFlowHeader('Acesso autorizado', 'Você entrou com sucesso.', { badge: true });

            const box = document.createElement('div');
            box.className = 'bio-offer';
            box.innerHTML = `
                <h3><i class="fas fa-fingerprint"></i> Ativar acesso rápido?</h3>
                <p>${tipo === 'app'
                    ? 'Da próxima vez, entre neste aplicativo com a biometria do aparelho em vez de digitar um código.'
                    : 'Da próxima vez, entre com biometria em vez de digitar um código.'}</p>
                <button type="button" class="btn-ativar" id="btnAtivarBio">
                    <i class="fas fa-fingerprint"></i> Ativar biometria
                </button>
                <button type="button" class="btn-pular" id="btnPularBio">
                    ${voltaParaVinculo() ? 'Pular e vincular o dispositivo' : 'Pular e ir para o painel'}
                </button>
            `;
            header.insertAdjacentElement('afterend', box);

            $('btnAtivarBio').addEventListener('click', async (e) => {
                const b = e.currentTarget;
                const pularBtn = $('btnPularBio');
                const orig = b.innerHTML;
                b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ativando...';
                b.disabled = true;
                if (pularBtn) pularBtn.disabled = true;

                try {
                    if (tipo === 'app') await this._registrarBiometriaApp(authToken);
                    else await this._registrarPasskey(authToken);

                    this.showAlert('Biometria ativada.', 'success');
                    box.innerHTML = '<p class="bio-offer-done"><i class="fas fa-check-circle"></i> Biometria ativada com sucesso!</p>';
                    setTimeout(() => this.redirecionarFinal(), 1500);
                } catch (err) {
                    console.error('❌ Erro ao registrar biometria:', err);
                    this.showAlert(err.message || 'Erro ao ativar biometria.', 'error');
                    b.innerHTML = orig;
                    b.disabled = false;
                    if (pularBtn) pularBtn.disabled = false;
                }
            });

            $('btnPularBio').addEventListener('click', () => {
                this._modoBio = null;
                this.redirecionarFinal();
            });
        }

        async _registrarPasskey(authToken) {
            // 1. Inicia
            const respInicio = await fetch('/api/biometria/registrar/iniciar', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                }
            });
            const dataInicio = await respInicio.json();
            if (!dataInicio.success) throw new Error(dataInicio.error || 'Falha ao iniciar cadastro.');

            const o = dataInicio.opcoes;
            const publicKey = {
                challenge: b64urlParaBuf(o.challenge),
                rp: o.rp,
                user: {
                    id: b64urlParaBuf(o.user.id),
                    name: o.user.name,
                    displayName: o.user.displayName
                },
                pubKeyCredParams: o.pubKeyCredParams,
                authenticatorSelection: o.authenticatorSelection,
                timeout: o.timeout,
                attestation: o.attestation,
                excludeCredentials: (o.excludeCredentials || []).map(c => ({
                    id: b64urlParaBuf(c.id),
                    type: c.type
                }))
            };

            let cred;
            try {
                cred = await navigator.credentials.create({ publicKey });
            } catch (err) {
                console.error('WebAuthn create erro:', err.name, err.message);
                if (err.name === 'NotAllowedError') throw new Error('Cadastro cancelado.');
                if (err.name === 'InvalidStateError') throw new Error('Este dispositivo já tem passkey cadastrada.');
                if (err.name === 'SecurityError') throw new Error(`Cadastro bloqueado pelo navegador (${err.message}).`);
                throw new Error(err.message || 'Falha ao criar passkey.');
            }
            if (!cred) throw new Error('Cadastro cancelado.');

            // 2. Rótulo do dispositivo (deixa claro que é do navegador)
            let deviceLabel = 'Dispositivo';
            if (/iPhone|iPad/i.test(navigator.userAgent)) deviceLabel = 'iPhone/iPad';
            else if (/Android/i.test(navigator.userAgent)) deviceLabel = 'Android';
            else if (/Mac/i.test(navigator.userAgent)) deviceLabel = 'Mac';
            else if (/Windows/i.test(navigator.userAgent)) deviceLabel = 'Windows';
            deviceLabel = 'Navegador · ' + deviceLabel;

            // 3. Conclui
            const respFim = await fetch('/api/biometria/registrar/concluir', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    challenge: dataInicio._challenge,
                    deviceLabel,
                    credential: {
                        id: cred.id,
                        rawId: bufParaB64url(cred.rawId),
                        type: cred.type,
                        response: {
                            clientDataJSON: bufParaB64url(cred.response.clientDataJSON),
                            attestationObject: bufParaB64url(cred.response.attestationObject),
                            transports: (cred.response.getTransports && cred.response.getTransports()) || []
                        }
                    }
                })
            });
            const dataFim = await respFim.json();
            if (!dataFim.success) throw new Error(dataFim.error || 'Falha ao salvar passkey.');
            return dataFim;
        }

        // =================================================================
        // LOGIN GENÉRICO (verifyCode, biometria WebAuthn e Nativa)
        // =================================================================
        _finalizarLogin(token, user, redirectTo) {
            localStorage.setItem('auth_token', token);
            if (user) localStorage.setItem('user_data', JSON.stringify(user));

            limparSessao2fa();

            const role = user?.role || this.userRoleDestino;
            const destino = obterDestinoFinal(redirectTo || destinoPorRole(role), role);
            setTimeout(() => { window.location.href = destino; }, 1000);
        }

        redirecionarFinal() {
            const role = this.userRoleDestino;
            window.location.href = obterDestinoFinal(destinoPorRole(role), role);
        }

        // =================================================================
        // EVENTOS
        // =================================================================
        setupEventListeners() {
            const on = (id, evento, handler) => {
                const el = $(id);
                if (el) el.addEventListener(evento, handler);
            };

            // Escolha do método
            on('methodSms', 'click', () => this.selecionarSms());
            on('methodQr', 'click', () => this.selecionarApp());
            on('methodBackup', 'click', () => this.selecionarBackup());
            on('biometricBtn', 'click', () => {
                if (isKodularWebView) this.loginComBiometriaNativa();
                else this.loginComBiometria();
            });
            on('changeMethodBtn', 'click', () => this.mostrarEtapa('metodos'));

            // Envio dos formulários
            on('smsForm', 'submit', (e) => { e.preventDefault(); this.verifyCode('sms'); });
            on('backupForm', 'submit', (e) => { e.preventDefault(); this.verifyCode('backup'); });
            on('perdiAcessoBtn', 'click', () => this.solicitarRecuperacao());
            on('qrForm', 'submit', (e) => { e.preventDefault(); this.verifyCode('qr'); });
            on('resendBtn', 'click', () => this.enviarSms());

            on('backBtn', 'click', () => {
                limparSessao2fa();
                window.location.href = urlLogin();
            });

            // Máscaras dos campos
            on('smsCode', 'input', (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').substring(0, 6);
            });
            on('qrCode', 'input', (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').substring(0, 6);
            });
            on('backupCode', 'input', (e) => {
                e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').substring(0, 8);
            });

            on('secretKeyDisplay', 'click', () => this.copiarChave());
        }

        // =================================================================
        // SMS — só é enviado quando o usuário escolhe esta opção
        // =================================================================
        smsExpirado() {
            return this.smsExpiresAt > 0 && Date.now() >= this.smsExpiresAt;
        }

        setEstadoSms(estado) {
            this.estadoSms = estado;
            this.atualizarTextoSms();
            this.atualizarControlesSms();
        }

        atualizarTextoSms() {
            if (this.metodoAtual !== 'sms') return;
            const alvo = this.telefoneMascarado || 'o seu celular cadastrado';
            if (this.estadoSms === 'enviando') {
                this.setFlowHeader('Enviando o código...', `Estamos enviando um SMS para ${alvo}.`);
            } else if (this.estadoSms === 'falha') {
                this.setFlowHeader('Não foi possível enviar', 'Verifique sua conexão e tente novamente.');
            } else {
                this.setFlowHeader('Digite o código recebido', `Enviamos um SMS para ${alvo}. Digite o código de 6 dígitos.`);
            }
        }

        atualizarControlesSms() {
            const pronto = this.estadoSms === 'pronto';
            const input = $('smsCode');
            const btn = $('smsBtn');
            if (input) input.disabled = !pronto;
            if (btn && !this.verificando) btn.disabled = !pronto;
            this.atualizarTimer();
            this.atualizarReenvio();
        }

        atualizarTimer() {
            const timer = $('timer');
            const display = $('timerDisplay');
            if (!timer || !display) return;

            const ativo = this.estadoSms === 'pronto';
            timer.classList.toggle('hidden', !ativo);
            if (!ativo) return;

            const restante = Math.max(0, Math.ceil((this.smsExpiresAt - Date.now()) / 1000));
            display.textContent = formatarTempo(restante);
            timer.classList.toggle('is-warning', restante > 0 && restante <= 60);
            timer.classList.toggle('is-expired', restante === 0);

            if (restante === 0 && !this.avisouExpiracao) {
                this.avisouExpiracao = true;
                if (this.metodoAtual === 'sms') {
                    this.showAlert('O código expirou. Solicite um novo.', 'info');
                }
            }
        }

        atualizarReenvio() {
            const btn = $('resendBtn');
            if (!btn) return;

            if (this.estadoSms === 'enviando') {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enviando...';
                return;
            }
            if (this.estadoSms === 'falha') {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Tentar novamente';
                return;
            }

            const restante = Math.ceil((this.cooldownUntil - Date.now()) / 1000);
            if (restante > 0) {
                btn.disabled = true;
                btn.innerHTML = `<i class="fas fa-clock"></i> Reenviar em ${formatarTempo(restante)}`;
            } else {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-sync-alt"></i> Reenviar código';
            }
        }

        iniciarRelogio() {
            if (this.relogio) clearInterval(this.relogio);
            this.atualizarTimer();
            this.atualizarReenvio();
            this.relogio = setInterval(() => {
                this.atualizarTimer();
                this.atualizarReenvio();
                if (this.smsExpirado() && Date.now() >= this.cooldownUntil) {
                    clearInterval(this.relogio);
                    this.relogio = null;
                }
            }, 1000);
        }

        async enviarSms() {
            if (this.smsEnviando) return;
            if (this.estadoSms === 'pronto' && Date.now() < this.cooldownUntil) return;

            const tinhaCodigoValido = this.smsExpiresAt > Date.now();
            this.smsEnviando = true;
            this.setEstadoSms('enviando');

            try {
                const response = await fetch('/api/auth/2fa/resend', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ userId: this.userId })
                });
                const data = await response.json();
                if (!data.success) throw new Error(data.error || 'Não foi possível enviar o código.');

                const agora = Date.now();
                this.smsExpiresAt = agora + (Number(data.expiresIn) || SMS_VALIDADE_PADRAO_SEG) * 1000;
                this.cooldownUntil = agora + SMS_COOLDOWN_SEG * 1000;
                this.avisouExpiracao = false;

                const input = $('smsCode');
                if (input) input.value = '';

                this.setEstadoSms('pronto');
                this.iniciarRelogio();
                this.showAlert('Código enviado por SMS.', 'success');
                if (this.metodoAtual === 'sms') $('smsCode')?.focus();
            } catch (err) {
                if (tinhaCodigoValido) {
                    // O reenvio falhou, mas o código anterior ainda vale
                    this.setEstadoSms('pronto');
                } else {
                    this.smsExpiresAt = 0;
                    this.setEstadoSms('falha');
                }
                this.showAlert(
                    mensagemErro(err, 'Erro de conexão ao enviar o código. Tente novamente.'),
                    'error'
                );
            } finally {
                this.smsEnviando = false;
                this.atualizarReenvio();
            }
        }

        // =================================================================
        // DADOS DO USUÁRIO
        // =================================================================
        async loadUserData() {
            try {
                const response = await fetch('/api/auth/me', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                });
                const data = await response.json();
                if (!data.success || !data.user) return;

                if (data.user.telefone) {
                    this.telefoneMascarado = mascararTelefone(data.user.telefone);
                    const sub = $('smsMethodSub');
                    if (sub && this.telefoneMascarado) {
                        sub.textContent = `Enviar um código para ${this.telefoneMascarado}`;
                    }
                }
                if (!sessionStorage.getItem('2fa_user_nome') && data.user.nome) {
                    this.exibirSaudacao(data.user.nome);
                }
            } catch (error) {}
        }

        // =================================================================
        // VERIFICAÇÃO DO CÓDIGO (SMS, aplicativo ou backup)
        // =================================================================
        async get2FAStatus() {
            try {
                const response = await fetch('/api/auth/2fa/status', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                });
                return await response.json();
            } catch (e) {
                return { twoFactorEnabled: false };
            }
        }

        async verifyCode(type) {
            if (this.verificando) return;

            const cfg = {
                sms:    { input: 'smsCode',    btn: 'smsBtn',    tamanho: 6, unidade: 'dígitos' },
                qr:     { input: 'qrCode',     btn: 'qrBtn',     tamanho: 6, unidade: 'dígitos' },
                backup: { input: 'backupCode', btn: 'backupBtn', tamanho: 8, unidade: 'caracteres' }
            }[type];
            if (!cfg) return;

            const inputEl = $(cfg.input);
            const btn = $(cfg.btn);
            const code = inputEl?.value || '';

            if (code.length < cfg.tamanho) {
                this.showAlert(`Digite o código completo, com ${cfg.tamanho} ${cfg.unidade}.`, 'error');
                inputEl?.focus();
                return;
            }

            const originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verificando...';
            btn.disabled = true;
            this.verificando = true;

            try {
                // /api/auth/login aceita o token temporário no corpo, valida SMS,
                // aplicativo (inclusive a 1ª ativação) e backup, e devolve o token final
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token: this.token, twoFactorCode: code })
                });
                const data = await response.json();

                if (!data.success) throw new Error(data.error || 'Código inválido');

                this.showAlert('Acesso autorizado.', 'success');
                localStorage.setItem('auth_token', data.token);

                try {
                    const userRes = await fetch('/api/auth/me', {
                        headers: { 'Authorization': `Bearer ${data.token}` }
                    });
                    const userData = await userRes.json();
                    if (userData.success) {
                        localStorage.setItem('user_data', JSON.stringify(userData.user));
                    }
                } catch (e) {
                    const payload = decodeJwtPayload(data.token);
                    if (payload) {
                        localStorage.setItem('user_data', JSON.stringify({
                            id: payload.id,
                            nome: payload.nome || 'Usuário',
                            role: payload.role || 'aluno'
                        }));
                    }
                }

                limparSessao2fa();
                // Primeira ativação: os códigos de backup só aparecem agora
                if (data.backupCodes?.length) await this.mostrarCodigosNovos(data.backupCodes);
                await this.oferecerCadastroBiometria(data.token, data.user?.role);
            } catch (error) {
                this.showAlert(mensagemErro(error, 'Erro de conexão. Tente novamente.'), 'error');
                btn.innerHTML = originalText;
                btn.disabled = false;
                this.verificando = false;
                inputEl?.select();
            }
        }

        // Mostra os códigos recém-gerados e espera a confirmação do usuário
        mostrarCodigosNovos(codigos) {
            this.backupCodes = codigos;
            this.renderBackupCodes();
            const painel = $('backupCodesPanel');
            if (!painel) return Promise.resolve();
            ['stepMethods', 'stepVerify'].forEach(id => $(id)?.classList.add('hidden'));

            return new Promise(resolve => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'action-secondary';
                btn.textContent = 'Já guardei os códigos, continuar';
                btn.addEventListener('click', () => { btn.remove(); resolve(); });
                painel.appendChild(btn);
                painel.scrollIntoView({ behavior: 'smooth' });
            });
        }

        // =================================================================
        // APLICATIVO AUTENTICADOR (QR Code)
        // =================================================================
        async gerarQRCode() {
            const qrDisplay = $('qrCodeDisplay');
            const secretDisplay = $('secretKeyDisplay');
            if (!qrDisplay) return;

            try {
                qrDisplay.innerHTML = '<i class="fas fa-spinner fa-spin qr-loading"></i>';

                const response = await fetch('/api/auth/2fa/generate-qr', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${this.token}` }
                });
                const data = await response.json();
                // 2FA já ativo: não há QR novo, é só digitar o código do aplicativo
                if (response.status === 403) {
                    qrDisplay.innerHTML = '<i class="fas fa-mobile-alt" style="font-size:40px;color:#1e40af"></i><p>Seu autenticador já está configurado.</p>';
                    const dica = qrDisplay.parentElement.querySelector('[data-dica-qr]');
                    if (dica) dica.textContent = 'Digite o código que aparece no aplicativo.';
                    return;
                }
                if (!data.success) throw new Error(data.error || 'Erro ao gerar QR Code');

                this.qrData = data;
                qrDisplay.innerHTML = `<img src="${escapeHtml(data.qrCode)}" alt="QR Code para configurar o aplicativo autenticador">`;

                if (secretDisplay) {
                    secretDisplay.textContent = data.secret;
                    secretDisplay.style.display = 'block';
                    secretDisplay.style.opacity = '1';
                    if (this.qrSecretHideTimer) clearTimeout(this.qrSecretHideTimer);
                    this.qrSecretHideTimer = setTimeout(() => {
                        if (this.qrData?.secret) {
                            secretDisplay.textContent = 'Chave oculta. Clique para copiar.';
                            secretDisplay.style.opacity = '0.6';
                        }
                    }, 30000);
                }
                if (this.metodoAtual === 'qr') $('qrCode')?.focus();
            } catch (error) {
                console.error('❌ Erro ao gerar QR Code:', error);
                this.qrData = null;
                qrDisplay.innerHTML = `
                    <div class="qr-error">
                        <i class="fas fa-exclamation-triangle"></i>
                        <p>Erro ao gerar o QR Code</p>
                        <button type="button" class="qr-retry" id="qrRetryBtn">
                            <i class="fas fa-sync-alt"></i> Tentar novamente
                        </button>
                    </div>`;
                $('qrRetryBtn')?.addEventListener('click', () => this.gerarQRCode());
            }
        }

        async copiarChave() {
            if (!this.qrData?.secret) return;
            const ok = await copiarTexto(this.qrData.secret);
            this.showAlert(ok ? 'Chave copiada.' : 'Não foi possível copiar. Selecione a chave e copie manualmente.', ok ? 'success' : 'error');
            const secretDisplay = $('secretKeyDisplay');
            if (secretDisplay) {
                secretDisplay.textContent = this.qrData.secret;
                secretDisplay.style.opacity = '1';
            }
        }

        // =================================================================
        // CÓDIGOS DE BACKUP
        // =================================================================
        async loadBackupCodes() {
            try {
                const response = await fetch('/api/auth/2fa/backup-codes', {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                });
                const data = await response.json();

                if (data.success && data.firstTime && data.backupCodes?.length > 0) {
                    this.backupCodes = data.backupCodes;
                    this.backupPrimeiraVez = true;
                    this.backupTotal = this.backupCodes.length;
                    this.renderBackupCodes();
                } else {
                    this.backupTotal = parseInt(data.total, 10) || 0;
                }
            } catch (error) {
                this.backupTotal = null;
            }
            this.renderBackupStatus();
        }

        // Painel visível em todas as etapas: os códigos só aparecem nesta vez
        renderBackupCodes() {
            const painel = $('backupCodesPanel');
            const container = $('backupCodesGrid');
            if (!painel || !container) return;

            const desc = $('backupDescriptionText');
            if (desc) {
                desc.textContent = `Eles aparecem só desta vez. Guarde os ${this.backupCodes.length} códigos em local seguro; cada um vale para um único acesso.`;
            }

            let html = '<div class="codes-grid">';
            this.backupCodes.forEach(code => {
                html += `<button type="button" class="code-item" data-code="${escapeHtml(code)}" title="Clique para copiar">${escapeHtml(code)}</button>`;
            });
            html += '</div><button type="button" class="action-secondary" id="downloadBackupBtn"><i class="fas fa-download"></i> Baixar códigos</button>';
            container.innerHTML = html;
            painel.classList.remove('hidden');

            container.querySelectorAll('.code-item').forEach(el => {
                el.addEventListener('click', async (e) => {
                    const item = e.currentTarget;
                    const code = item.dataset.code;
                    const ok = await copiarTexto(code);
                    if (!ok) {
                        this.showAlert('Não foi possível copiar. Anote o código manualmente.', 'error');
                        return;
                    }
                    item.classList.add('copied');
                    item.textContent = 'Copiado';
                    setTimeout(() => {
                        item.classList.remove('copied');
                        item.textContent = code;
                    }, 1500);
                });
            });
            $('downloadBackupBtn')?.addEventListener('click', () => this.downloadBackupCodes());
        }

        // Resumo mostrado na etapa "Código de backup"
        renderBackupStatus() {
            const el = $('backupStatus');
            if (!el) return;
            const n = this.backupTotal;

            if (n === null) {
                el.innerHTML = '<div class="status-line is-low">Não foi possível consultar seus códigos de backup. Se você tiver um, pode digitá-lo abaixo.</div>';
                return;
            }
            if (this.backupPrimeiraVez) {
                el.innerHTML = `<div class="status-line">Seus <strong>${escapeHtml(n)}</strong> códigos estão no quadro ao final da página. Use um deles aqui.</div>`;
                return;
            }
            if (n === 0) {
                el.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-exclamation-circle"></i>
                        <h3>Sem códigos disponíveis</h3>
                        <p>Peça novos códigos ao administrador.</p>
                        <button type="button" class="btn-contact" id="contactAdminBtn">
                            <i class="fas fa-envelope"></i> Solicitar novos códigos
                        </button>
                    </div>`;
                $('contactAdminBtn')?.addEventListener('click', () => this.contactAdmin());
                return;
            }

            const poucos = n <= 5;
            el.innerHTML = `
                <div class="status-line${poucos ? ' is-low' : ''}">
                    Você tem <strong>${escapeHtml(n)}</strong> ${n === 1 ? 'código disponível' : 'códigos disponíveis'}.
                    ${poucos ? 'Restam poucos: peça novos ao administrador antes que acabem.' : 'Cada código vale para um único acesso.'}
                </div>`;
        }

        async downloadBackupCodes() {
            if (this.backupCodes.length === 0) {
                this.showAlert('Nenhum código disponível.', 'error');
                return;
            }
            if (!await window.confirm('Baixar os códigos de backup? Guarde o arquivo em local seguro.')) return;

            const content = [
                '='.repeat(50),
                'CÓDIGOS DE BACKUP - EDUCAPLENO',
                '='.repeat(50),
                '',
                'ATENÇÃO: guarde estes códigos em local seguro.',
                'Cada código pode ser usado apenas UMA vez.',
                '',
                ...this.backupCodes,
                '',
                '='.repeat(50),
                `Gerado em: ${new Date().toLocaleString('pt-BR')}`,
                '='.repeat(50)
            ].join('\n');

            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'educapleno-codigos-backup.txt';
            a.click();
            window.URL.revokeObjectURL(url);
            this.showAlert('Download iniciado.', 'success');
        }

        // Trava o botão e mostra o spinner; devolve a função que restaura
        _ocupar(btn, texto) {
            const original = btn.innerHTML;
            btn.disabled = true;
            btn.setAttribute('aria-busy', 'true');
            btn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> ${texto}`;
            return () => {
                btn.disabled = false;
                btn.removeAttribute('aria-busy');
                btn.innerHTML = original;
            };
        }

        // "Perdi o acesso": uma única solicitação por vez
        async solicitarRecuperacao() {
            const btn = $('perdiAcessoBtn');
            if (!btn || btn.disabled) return;
            const liberar = this._ocupar(btn, 'Aguarde...');
            let espera = 0;
            try {
                const r = await fetch('/api/auth/2fa/reset/solicitar', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${this.token}` }
                });
                const d = await r.json();
                if (d.perguntas) {
                    this.perguntasRecuperacao(d.perguntas);
                } else {
                    this.showAlert(d.message || d.error || 'Não foi possível solicitar.', d.success ? 'success' : 'error');
                    // pedido enviado: evita repetir logo em seguida
                    if (d.success) espera = 30000;
                }
            } catch (e) {
                this.showAlert('Erro de conexão. Tente novamente.', 'error');
            } finally {
                if (espera) {
                    btn.innerHTML = '<i class="fas fa-check" aria-hidden="true"></i> Solicitação enviada';
                    setTimeout(liberar, espera);
                } else {
                    liberar();
                }
            }
        }

        // super admin: responde as perguntas que cadastrou
        perguntasRecuperacao(perguntas) {
            if (document.querySelector('.rec-overlay')) return;

            const form = document.createElement('form');
            form.className = 'rec-overlay';
            form.setAttribute('role', 'dialog');
            form.setAttribute('aria-modal', 'true');
            form.setAttribute('aria-labelledby', 'recTitulo');
            form.innerHTML = `
                <div class="rec-box">
                    <span class="rec-icon" aria-hidden="true"><i class="fas fa-shield-halved"></i></span>
                    <h3 id="recTitulo">Recuperar meu acesso</h3>
                    <p class="rec-sub">Responda às perguntas de segurança que você cadastrou.</p>
                    ${perguntas.map(p => `
                        <label class="rec-campo">
                            <span>${escapeHtml(p)}</span>
                            <input type="text" required autocomplete="off" spellcheck="false">
                        </label>`).join('')}
                    <p class="rec-erro" data-erro role="alert"></p>
                    <div class="rec-acoes">
                        <button type="submit" class="action-primary">
                            <i class="fas fa-check-circle" aria-hidden="true"></i> Confirmar respostas
                        </button>
                        <button type="button" class="action-secondary" data-fechar>Cancelar</button>
                    </div>
                </div>`;

            const confirmar = form.querySelector('[type="submit"]');
            const cancelar = form.querySelector('[data-fechar]');
            const erro = form.querySelector('[data-erro]');
            const campos = [...form.querySelectorAll('input')];
            let enviando = false;

            cancelar.onclick = () => form.remove();
            form.onkeydown = (e) => {
                if (e.key === 'Escape' && !enviando) form.remove();
            };

            form.onsubmit = async (e) => {
                e.preventDefault();
                if (enviando) return; // Enter repetido ou clique duplo
                enviando = true;
                erro.textContent = '';
                const liberar = this._ocupar(confirmar, 'Confirmando...');
                cancelar.disabled = true;
                campos.forEach(i => i.readOnly = true);

                try {
                    const r = await fetch('/api/auth/2fa/reset/recuperar', {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${this.token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ respostas: campos.map(i => i.value) })
                    });
                    const d = await r.json();
                    if (!d.success) throw new Error(d.error || 'Não foi possível confirmar as respostas.');

                    // mensagem na própria página: alert() trava o WebView
                    form.firstElementChild.innerHTML = `
                        <span class="rec-icon is-ok" aria-hidden="true"><i class="fas fa-check"></i></span>
                        <h3 id="recTitulo">Autenticador redefinido</h3>
                        <p class="rec-sub">Entre de novo para configurar o novo autenticador.</p>
                        <a href="${urlLogin()}" class="action-primary">
                            <i class="fas fa-right-to-bracket" aria-hidden="true"></i> Fazer login
                        </a>`;
                    const link = form.querySelector('a');
                    link.onclick = () => limparSessao2fa();
                    link.focus();
                } catch (err) {
                    // só destrava quando deu erro; no sucesso a tela é trocada
                    enviando = false;
                    liberar();
                    cancelar.disabled = false;
                    campos.forEach(i => i.readOnly = false);
                    erro.textContent = mensagemErro(err, 'Erro de conexão. Tente novamente.');
                }
            };

            document.body.appendChild(form);
            campos[0]?.focus();
        }

        async contactAdmin() {
            const btn = $('contactAdminBtn');
            const textoOriginal = '<i class="fas fa-envelope"></i> Solicitar novos códigos';
            try {
                if (btn) {
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Enviando...';
                    btn.disabled = true;
                }
                const response = await fetch('/api/backup/solicitar', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json'
                    }
                });
                const data = await response.json();
                if (!data.success) throw new Error(data.error || 'Erro ao enviar solicitação');

                this.showAlert('Solicitação enviada ao administrador.', 'success');
                setTimeout(() => {
                    if (btn) {
                        btn.innerHTML = textoOriginal;
                        btn.disabled = false;
                    }
                }, 30000);
            } catch (error) {
                this.showAlert(mensagemErro(error, 'Erro de conexão. Tente novamente.'), 'error');
                if (btn) {
                    btn.innerHTML = textoOriginal;
                    btn.disabled = false;
                }
            }
        }

        // =================================================================
        // AVISOS
        // =================================================================
        showAlert(message, type) {
            const container = $('alertContainer');
            if (!container) return;

            const tipo = (type === 'success' || type === 'error') ? type : 'info';
            const icone = tipo === 'success' ? 'fa-check-circle'
                        : tipo === 'error' ? 'fa-exclamation-circle'
                        : 'fa-info-circle';

            container.innerHTML = `
                <div class="notice notice-${tipo}">
                    <i class="fas ${icone}" aria-hidden="true"></i>
                    <span id="alertMessageText"></span>
                </div>`;
            const msgEl = $('alertMessageText');
            if (msgEl) msgEl.textContent = String(message);

            // Um único temporizador: o aviso antigo não apaga o novo
            clearTimeout(this._alertTimer);
            this._alertTimer = setTimeout(() => { container.innerHTML = ''; }, 6000);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        window.twoFactorInstance = new TwoFactorAuth();
    });
})();