// frontend/js/admin-simples/provas-impressao.js (extraído de admin-simples.js)
// Métodos da classe AdminSimples. São acoplados à classe pelo admin-simples.js,
// por isso este arquivo precisa ser carregado ANTES dele.
'use strict';

window.__adminSimplesMixins = window.__adminSimplesMixins || {};
window.__adminSimplesMixins['provas-impressao'] = {
    // ============================================================================
    // IMPRESSÃO DE PROVAS
    // ============================================================================
    async baixarImprimirProva(provaId) {
        console.log('🖨️ Preparando impressão:', provaId);

        try {
            const token = localStorage.getItem('auth_token');
            this.closeAllModals();

            const IS_LOCALHOST = window.location.hostname === 'localhost' ||
                                window.location.hostname === '127.0.0.1';
            const API_BASE_URL = IS_LOCALHOST ? 'http://localhost:3000/api' : '/api';

            this.showToast('📄 Preparando prova...', 'info');

            const response = await fetch(`${API_BASE_URL}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) throw new Error('Erro ao carregar prova');

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro');

            const prova = data.prova;
            const questoes = data.questoes || [];

            // QR Code (com fallback)
            let qrCodeDataUrl = '';
            try {
                const correcaoUrl = `${window.location.origin}/corrigir-prova.html?prova=${provaId}`;
                const qrResponse = await fetch(`${API_BASE_URL}/qrcode/gerar`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ url: correcaoUrl })
                });

                const ct = qrResponse.headers.get('content-type');
                if (qrResponse.ok && ct && ct.includes('application/json')) {
                    const qrData = await qrResponse.json();
                    if (qrData.success && qrData.qrCode) qrCodeDataUrl = qrData.qrCode;
                }
            } catch (qrError) {
                console.warn('⚠️ QR Code não gerado:', qrError.message);
            }

            window.provaParaImpressao = { prova, questoes, qrCodeDataUrl, API_BASE_URL, token };
            await this.carregarAlunosParaImpressao();
            this.mostrarModalPerguntaAdaptacao();
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    async carregarAlunosParaImpressao() {
        try {
            const { prova } = window.provaParaImpressao || {};
            if (!prova) { window.alunosDaTurma = []; return; }

            const turmaId = prova.turmaId || prova.turma?.id || prova.turma;
            if (!turmaId) { window.alunosDaTurma = []; return; }

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/turmas/${turmaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) throw new Error(`Erro ${response.status}`);

            const data = await response.json();
            let alunosRaw = [];
            if (data.success && data.turma && data.turma.alunos) alunosRaw = data.turma.alunos;
            else if (data.turma && data.turma.alunos) alunosRaw = data.turma.alunos;
            else if (data.alunos) alunosRaw = data.alunos;

            const alunosUnicos = new Map();
            for (const aluno of alunosRaw) {
                const alunoId = aluno._id || aluno.id || aluno.alunoId;
                if (alunoId && !alunosUnicos.has(alunoId.toString())) {
                    alunosUnicos.set(alunoId.toString(), {
                        id: alunoId,
                        nome: aluno.nome || aluno.alunoNome || 'Aluno',
                        email: aluno.email || aluno.alunoEmail || '',
                        matricula: aluno.matricula || ''
                    });
                }
            }
            window.alunosDaTurma = Array.from(alunosUnicos.values());
        } catch (error) {
            console.error('❌ Erro ao carregar alunos:', error);
            window.alunosDaTurma = [];
        }
    },

    mostrarModalPerguntaAdaptacao() {
        if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
            this.showToast('❌ Dados não encontrados', 'error');
            return;
        }

        this.closeAllModals();

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalPerguntaAdaptacao';
        modal.style.cssText = `position:fixed;top:0;left:0;width:100%;height:100%;
            background:rgba(0,0,0,0.5);z-index:10001;display:flex;align-items:center;justify-content:center;`;

        const alunos = window.alunosDaTurma || [];
        const temAlunos = alunos.length > 0;

        let selectOptions = '<option value="">Selecione um aluno...</option>';
        if (temAlunos) {
            selectOptions += alunos.map(a => `
                <option value="${a.id}">${a.nome} ${a.matricula ? `(${a.matricula})` : ''}</option>
            `).join('');
        } else {
            selectOptions = '<option value="" disabled>Nenhum aluno encontrado</option>';
        }

        modal.innerHTML = `
            <div style="max-width:500px;width:90%;background:white;border-radius:24px;
                padding:0;box-shadow:0 20px 40px rgba(0,0,0,0.2);">
                <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);color:white;
                    padding:20px 25px;border-radius:24px 24px 0 0;display:flex;
                    justify-content:space-between;align-items:center;">
                    <h3 style="margin:0;display:flex;align-items:center;gap:10px;">
                        <i class="fas fa-print"></i> Imprimir Prova
                    </h3>
                    <button onclick="adminSimples.fecharModalImpressao()"
                        style="background:none;border:none;color:white;font-size:28px;cursor:pointer;">&times;</button>
                </div>
                <div style="padding:25px;">
                    <p style="color:#4b5563;margin-bottom:20px;text-align:center;font-size:1rem;">
                        Deseja adaptar esta prova para acessibilidade?
                    </p>
                    <div style="margin-bottom:20px;padding:15px;background:#f8fafc;border-radius:16px;">
                        <label style="display:flex;align-items:center;gap:12px;cursor:pointer;margin-bottom:12px;">
                            <input type="radio" name="tipoImpressao" value="individual"
                                ${temAlunos ? 'checked' : 'disabled'}
                                onchange="adminSimples.toggleOpcaoAlunos()">
                            <span><strong>👤 Imprimir para um aluno específico</strong></span>
                        </label>
                        <label style="display:flex;align-items:center;gap:12px;cursor:pointer;">
                            <input type="radio" name="tipoImpressao" value="todos"
                                ${temAlunos ? '' : 'checked disabled'}
                                onchange="adminSimples.toggleOpcaoAlunos()">
                            <span><strong>👥 Imprimir para todos os alunos</strong></span>
                        </label>
                        <div id="selectAlunosContainer" style="margin-top:15px;${temAlunos ? 'display:block;' : 'display:none;'}">
                            <label style="display:block;margin-bottom:8px;font-weight:500;">
                                <i class="fas fa-user-graduate"></i> Selecione o aluno:
                            </label>
                            <select id="selectAlunoImpressao"
                                style="width:100%;padding:10px;border-radius:8px;border:1px solid #ddd;">
                                ${selectOptions}
                            </select>
                        </div>
                        <div style="margin-top:12px;padding:10px;background:#e0f2fe;
                            border-radius:8px;font-size:0.85rem;">
                            <i class="fas fa-info-circle"></i>
                            <span id="infoImpressao">
                                ${temAlunos ? 'Selecione um aluno ou imprima para todos.' : 'Nenhum aluno encontrado.'}
                            </span>
                        </div>
                    </div>
                    <div style="display:flex;gap:15px;">
                        <button onclick="adminSimples.gerarImpressaoNormal()"
                            style="flex:1;padding:14px;background:#6b7280;color:white;border:none;
                                   border-radius:12px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-times"></i> Não, imprimir normal
                        </button>
                        <button onclick="adminSimples.mostrarModalOpcoesAdaptacao()"
                            style="flex:1;padding:14px;background:linear-gradient(135deg,#10b981,#059669);
                                   color:white;border:none;border-radius:12px;font-weight:600;cursor:pointer;">
                            <i class="fas fa-universal-access"></i> Sim, adaptar
                        </button>
                    </div>
                </div>
            </div>`;

        document.body.appendChild(modal);
    },

    toggleOpcaoAlunos() {
        const tipo = document.querySelector('input[name="tipoImpressao"]:checked')?.value;
        const selectContainer = document.getElementById('selectAlunosContainer');
        const infoSpan = document.getElementById('infoImpressao');

        if (tipo === 'individual') {
            if (selectContainer) selectContainer.style.display = 'block';
            if (infoSpan) infoSpan.innerHTML = 'Será gerada uma prova com QR Code específico para o aluno.';
        } else {
            if (selectContainer) selectContainer.style.display = 'none';
            if (infoSpan) infoSpan.innerHTML = 'Será gerado um documento único com todos os alunos.';
        }
    },

    mostrarModalOpcoesAdaptacao() {
        if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
            this.showToast('❌ Dados não encontrados', 'error');
            return;
        }

        const modalPergunta = document.getElementById('modalPerguntaAdaptacao');
        if (modalPergunta) modalPergunta.style.display = 'none';

        const existing = document.getElementById('modalOpcoesAdaptacao');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalOpcoesAdaptacao';
        modal.style.cssText = `position:fixed;top:0;left:0;width:100%;height:100%;
            background:rgba(0,0,0,0.5);z-index:10002;display:flex;align-items:center;justify-content:center;`;

        const { prova } = window.provaParaImpressao;
        const isAdaptada = prova?.tipoProva === 'adaptada' || prova?.adaptada === true;

        modal.innerHTML = `
            <div style="max-width:580px;width:90%;background:white;border-radius:24px;
                max-height:90vh;overflow-y:auto;">
                <div style="background:linear-gradient(135deg,#10b981,#059669);color:white;
                    padding:20px 25px;border-radius:24px 24px 0 0;display:flex;
                    justify-content:space-between;position:sticky;top:0;z-index:10;">
                    <h3 style="margin:0;"><i class="fas fa-universal-access"></i> Opções de Adaptação</h3>
                    <button onclick="adminSimples.fecharModalOpcoesAdaptacao()"
                        style="background:none;border:none;color:white;font-size:28px;cursor:pointer;">&times;</button>
                </div>
                <div style="padding:25px;">
                    ${isAdaptada ? `<div style="background:#dbeafe;padding:10px;margin-bottom:15px;border-radius:8px;">
                        <i class="fas fa-info-circle"></i> Prova adaptada - 3 alternativas
                    </div>` : ''}

                    <div style="display:flex;flex-direction:column;gap:15px;">
                        <div style="background:#f8fafc;padding:15px;border-radius:16px;border:2px solid #e5e7eb;">
                            <label style="display:flex;align-items:center;gap:12px;cursor:pointer;margin-bottom:10px;">
                                <input type="checkbox" id="optFonteDinamica" style="width:20px;height:20px;">
                                <div>
                                    <strong>🔍 Fonte Dinâmica</strong>
                                    <p style="margin:5px 0 0;font-size:0.85rem;color:#6b7280;">
                                        Amplie o tamanho da fonte
                                    </p>
                                </div>
                            </label>
                            <div id="sliderContainer" style="display:none;margin-top:15px;padding-top:10px;
                                border-top:1px solid #e5e7eb;">
                                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                                    <span style="font-size:12px;">Normal (12pt)</span>
                                    <span style="font-size:12px;font-weight:bold;" id="tamanhoFonteAtual">12pt</span>
                                    <span style="font-size:12px;">Máximo (48pt)</span>
                                </div>
                                <input type="range" id="fonteSlider" min="12" max="48" step="1" value="12"
                                    style="width:100%;margin:10px 0;">
                                <div style="display:flex;justify-content:space-between;gap:10px;margin-top:10px;">
                                    <button type="button" onclick="adminSimples.ajustarFonte(12)"
                                        style="flex:1;padding:6px;background:#e5e7eb;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Normal</button>
                                    <button type="button" onclick="adminSimples.ajustarFonte(18)"
                                        style="flex:1;padding:6px;background:#e5e7eb;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Médio</button>
                                    <button type="button" onclick="adminSimples.ajustarFonte(24)"
                                        style="flex:1;padding:6px;background:#e5e7eb;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Grande</button>
                                    <button type="button" onclick="adminSimples.ajustarFonte(36)"
                                        style="flex:1;padding:6px;background:#e5e7eb;border:none;border-radius:6px;cursor:pointer;font-size:12px;">M.Grande</button>
                                    <button type="button" onclick="adminSimples.ajustarFonte(48)"
                                        style="flex:1;padding:6px;background:#e5e7eb;border:none;border-radius:6px;cursor:pointer;font-size:12px;">Máximo</button>
                                </div>
                                <div style="margin-top:10px;padding:8px;background:#f1f5f9;border-radius:8px;
                                    text-align:center;font-size:12px;color:#475569;">
                                    <i class="fas fa-mouse-pointer"></i> <strong>Pré-visualização:</strong>
                                    <span id="previewFonte" style="font-size:12px;margin-left:8px;">Texto exemplo</span>
                                </div>
                            </div>
                        </div>

                        <div style="background:#f8fafc;padding:15px;border-radius:16px;border:2px solid #e5e7eb;">
                            <label style="display:flex;align-items:center;gap:12px;cursor:pointer;">
                                <input type="checkbox" id="optCaixaAlta" style="width:20px;height:20px;">
                                <div>
                                    <strong>🔠 CAIXA ALTA</strong>
                                    <p style="margin:5px 0 0;font-size:0.85rem;color:#6b7280;">Converte para maiúsculas</p>
                                </div>
                            </label>
                        </div>

                        <div style="background:#f8fafc;padding:15px;border-radius:16px;border:2px solid #e5e7eb;">
                            <label style="display:flex;align-items:center;gap:12px;cursor:pointer;">
                                <input type="checkbox" id="optNegrito" style="width:20px;height:20px;">
                                <div>
                                    <strong>🔤 Negrito</strong>
                                    <p style="margin:5px 0 0;font-size:0.85rem;color:#6b7280;">Texto em negrito</p>
                                </div>
                            </label>
                        </div>

                        <div style="background:#f8fafc;padding:15px;border-radius:16px;border:2px solid #e5e7eb;">
                            <label style="display:flex;align-items:center;gap:12px;cursor:pointer;">
                                <input type="checkbox" id="optAltoContraste" style="width:20px;height:20px;">
                                <div>
                                    <strong>🎨 Alto Contraste</strong>
                                    <p style="margin:5px 0 0;font-size:0.85rem;color:#6b7280;">Fundo escuro, texto claro</p>
                                </div>
                            </label>
                        </div>

                        <div style="background:#f8fafc;padding:15px;border-radius:16px;border:2px solid #e5e7eb;">
                            <label style="display:flex;align-items:center;gap:12px;cursor:pointer;">
                                <input type="checkbox" id="optLayoutSimplificado" style="width:20px;height:20px;">
                                <div>
                                    <strong>📄 Layout Simplificado</strong>
                                    <p style="margin:5px 0 0;font-size:0.85rem;color:#6b7280;">Remover decorações</p>
                                </div>
                            </label>
                        </div>
                    </div>

                    <div style="margin-top:20px;padding:12px;background:#fef3c7;border-radius:12px;">
                        <p style="margin:0;font-size:0.85rem;">
                            <i class="fas fa-lightbulb"></i> Combine várias opções conforme a necessidade.
                        </p>
                    </div>

                    <div style="display:flex;gap:12px;margin-top:25px;">
                        <button type="button" onclick="adminSimples.gerarImpressaoComOpcoes()"
                            style="flex:1;padding:14px;background:linear-gradient(135deg,#10b981,#059669);
                                   color:white;border:none;border-radius:12px;font-weight:600;cursor:pointer;">
                            Imprimir com Adaptações
                        </button>
                        <button type="button" onclick="adminSimples.fecharModalOpcoesAdaptacao()"
                            style="flex:1;padding:14px;background:#6b7280;color:white;border:none;
                                   border-radius:12px;font-weight:600;cursor:pointer;">Cancelar</button>
                    </div>
                </div>
            </div>`;

        document.body.appendChild(modal);

        const fonteDinamicaCheckbox = document.getElementById('optFonteDinamica');
        const sliderContainer = document.getElementById('sliderContainer');
        const fonteSlider = document.getElementById('fonteSlider');
        const tamanhoAtual = document.getElementById('tamanhoFonteAtual');
        const previewFonte = document.getElementById('previewFonte');

        if (fonteDinamicaCheckbox) {
            fonteDinamicaCheckbox.addEventListener('change', function () {
                sliderContainer.style.display = this.checked ? 'block' : 'none';
            });
        }

        if (fonteSlider) {
            fonteSlider.addEventListener('input', function () {
                tamanhoAtual.textContent = this.value + 'pt';
                previewFonte.style.fontSize = this.value + 'pt';
                previewFonte.style.fontWeight = 'bold';
            });
            fonteSlider.dispatchEvent(new Event('input'));
        }
    },

    ajustarFonte(tamanho) {
        const slider = document.getElementById('fonteSlider');
        const tamanhoAtual = document.getElementById('tamanhoFonteAtual');
        const previewFonte = document.getElementById('previewFonte');
        const checkbox = document.getElementById('optFonteDinamica');
        const sliderContainer = document.getElementById('sliderContainer');

        if (slider) {
            slider.value = tamanho;
            tamanhoAtual.textContent = tamanho + 'pt';
            previewFonte.style.fontSize = tamanho + 'pt';
            if (checkbox && !checkbox.checked) {
                checkbox.checked = true;
                if (sliderContainer) sliderContainer.style.display = 'block';
            }
        }
    },

    async gerarImpressaoNormal() {
        console.log('🖨️ Impressão normal...');
        const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
        if (!prova) { this.showToast('❌ Dados não encontrados', 'error'); return; }

        const tipoImpressao = document.querySelector('input[name="tipoImpressao"]:checked')?.value;
        const selectAluno = document.getElementById('selectAlunoImpressao');
        const alunoId = selectAluno?.value;
        const alunoNome = selectAluno?.options[selectAluno.selectedIndex]?.text.split('(')[0].trim();

        this.fecharModalImpressao();

        if (tipoImpressao === 'todos') {
            const alunos = window.alunosDaTurma || [];
            if (alunos.length === 0) { this.showToast('⚠️ Nenhum aluno', 'info'); return; }
            await this.gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, {}, alunos);
            return;
        }

        if (!alunoId) {
            this.showToast('⚠️ Selecione um aluno', 'info');
            this.mostrarModalPerguntaAdaptacao();
            return;
        }

        let qrCodeAlunoUrl = null;
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
            });
            const data = await response.json();
            if (data.success && data.qrCode) {
                qrCodeAlunoUrl = data.qrCode;
                window.alunoSelecionadoNome = alunoNome;
            }
        } catch (error) {
            console.error('❌ Erro QR Code aluno:', error);
        }

        await this.gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, {}, qrCodeAlunoUrl, alunoNome);
    },

    async gerarImpressaoComOpcoes() {
        console.log('🎨 Impressão com adaptações...');
        const { prova, questoes, qrCodeDataUrl } = window.provaParaImpressao || {};
        if (!prova) { this.showToast('❌ Dados não encontrados', 'error'); return; }

        const fonteDinamica = document.getElementById('optFonteDinamica')?.checked || false;
        const tamanhoFonte = fonteDinamica ? (document.getElementById('fonteSlider')?.value || 12) : 12;

        const opcoes = {
            fonteAmpliada: fonteDinamica ? tamanhoFonte : false,
            fontePersonalizada: fonteDinamica ? tamanhoFonte : false,
            negrito: document.getElementById('optNegrito')?.checked || false,
            altoContraste: document.getElementById('optAltoContraste')?.checked || false,
            layoutSimplificado: document.getElementById('optLayoutSimplificado')?.checked || false,
            tamanhoFonte: parseInt(tamanhoFonte),
            caixaAlta: document.getElementById('optCaixaAlta')?.checked || false
        };

        const nenhuma = !opcoes.fonteAmpliada && !opcoes.negrito && !opcoes.altoContraste &&
                        !opcoes.layoutSimplificado && !opcoes.caixaAlta;

        if (nenhuma) {
            const confirmar = await this.confirmar(
                '📄 Nenhuma Adaptação',
                'Nenhuma opção foi selecionada. Imprimir normalmente?',
                'Sim, imprimir normal', 'Cancelar'
            );
            if (confirmar) {
                this.fecharModalOpcoesAdaptacao();
                await this.gerarImpressaoNormal();
            }
            return;
        }

        const tipoImpressao = document.querySelector('input[name="tipoImpressao"]:checked')?.value;
        const selectAluno = document.getElementById('selectAlunoImpressao');
        const alunoId = selectAluno?.value;
        const alunoNome = selectAluno?.options[selectAluno.selectedIndex]?.text.split('(')[0].trim();

        this.fecharModalOpcoesAdaptacao();
        this.fecharModalImpressao();

        if (tipoImpressao === 'todos') {
            const alunos = window.alunosDaTurma || [];
            if (alunos.length === 0) { this.showToast('⚠️ Nenhum aluno', 'info'); return; }
            await this.gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoes, alunos);
            return;
        }

        if (!alunoId) {
            this.showToast('⚠️ Selecione um aluno', 'info');
            this.mostrarModalPerguntaAdaptacao();
            return;
        }

        let qrCodeAlunoUrl = null;
        try {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
            });
            const data = await response.json();
            if (data.success && data.qrCode) {
                qrCodeAlunoUrl = data.qrCode;
                window.alunoSelecionadoNome = alunoNome;
            }
        } catch (error) {
            console.error('❌ Erro:', error);
        }

        await this.gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, opcoes, qrCodeAlunoUrl, alunoNome);
    },

    async gerarImpressaoTodosAlunos(prova, questoes, qrCodeDataUrl, opcoesAdaptacao, alunos) {
        this.showToast(`🖨️ Gerando para ${alunos.length} aluno(s)...`, 'info');

        try {
            const token = localStorage.getItem('auth_token');
            this.showToast(`📱 Buscando QR Codes...`, 'info');

            const alunosComQRCode = await Promise.all(alunos.map(async (aluno) => {
                const alunoId = aluno.id || aluno._id;
                const alunoNome = aluno.nome || aluno.alunoNome || 'Aluno';
                let qrCodeAlunoUrl = '';

                try {
                    const response = await fetch(`/api/aluno/qrcode/${alunoId}`, {
                        method: 'GET',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
                    });
                    const data = await response.json();
                    if (data.success && data.qrCode) qrCodeAlunoUrl = data.qrCode;
                } catch (e) { console.error(e); }

                return { ...aluno, qrCodeDataUrl: qrCodeAlunoUrl, id: alunoId, nome: alunoNome };
            }));

            let htmlCompleto = '';
            for (let i = 0; i < alunosComQRCode.length; i++) {
                const aluno = alunosComQRCode[i];
                window.alunoSelecionadoNome = aluno.nome;
                const htmlAluno = this.gerarHTMLProvaCompleta(
                    prova, questoes, qrCodeDataUrl, opcoesAdaptacao,
                    aluno.qrCodeDataUrl, aluno.nome
                );
                htmlCompleto += htmlAluno;
                if (i < alunosComQRCode.length - 1) {
                    htmlCompleto += `<div style="page-break-before:always;break-before:page;"></div>`;
                }
            }

            const printWindow = window.open('', '_blank');
            printWindow.document.write(htmlCompleto);
            printWindow.document.close();
            printWindow.onload = function () {
                setTimeout(() => {
                    printWindow.print();
                    printWindow.onafterprint = () => printWindow.close();
                }, 500);
            };

            this.showToast(`✅ Impressão preparada!`, 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    gerarHTMLProvaCompleta(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
        const provaTitulo = prova.titulo || 'Prova sem título';
        const logoIema = '/uploads/logo-iema.png';
        const dataAtual = new Date();
        const dataFormatada = dataAtual.toLocaleDateString('pt-BR');

        const totalQuestoes = questoes.length;
        const turmaNome = prova.turma?.nome || 'Turma não especificada';
        const disciplina = prova.turma?.disciplina || 'Disciplina não especificada';
        const professorNome = prova.professor?.nome || 'Professor';
        const periodo = prova.periodo ? `${prova.periodo}º Período` : '1º Período';

        const isAdaptada = prova.tipoProva === 'adaptada' || prova.adaptada === true;
        const letrasUsadas = isAdaptada ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D', 'E'];

        const limparPrefixoOpcao = (texto, letra) => {
            if (!texto) return 'Opção não disponível';
            let t = String(texto).trim();
            const L = letra.toUpperCase();
            const padroes = [
                new RegExp(`^\\(${L}\\)\\s*`, 'i'),
                new RegExp(`^${L}\\)\\s*`, 'i'),
                new RegExp(`^${L}\\.\\s*`, 'i'),
                new RegExp(`^${L}\\s*-\\s*`, 'i'),
                new RegExp(`^${L}:\\s*`, 'i'),
                new RegExp(`^${L}\\s+`, 'i')
            ];
            for (const p of padroes) {
                if (p.test(t)) { t = t.replace(p, '').trim(); break; }
            }
            return t || 'Opção não disponível';
        };

        let adaptacoesTexto = '';
        const temAdaptacoes = opcoesAdaptacao.fonteAmpliada || opcoesAdaptacao.negrito ||
                            opcoesAdaptacao.altoContraste || opcoesAdaptacao.layoutSimplificado;

        if (temAdaptacoes) {
            const adaptacoesSelecionadas = [];
            if (opcoesAdaptacao.fonteAmpliada) adaptacoesSelecionadas.push('Fonte Ampliada');
            if (opcoesAdaptacao.negrito) adaptacoesSelecionadas.push('Texto em Negrito');
            if (opcoesAdaptacao.altoContraste) adaptacoesSelecionadas.push('Alto Contraste');
            if (opcoesAdaptacao.layoutSimplificado) adaptacoesSelecionadas.push('Layout Simplificado');

            adaptacoesTexto = `
                <div style="background:#fef3c7;border-left:4px solid #f59e0b;padding:8px 12px;
                    margin:10px 0;border-radius:8px;">
                    <p style="margin:0;font-size:0.85rem;color:#92400e;">
                        <i class="fas fa-universal-access"></i> <strong>Prova Adaptada</strong> -
                        ${adaptacoesSelecionadas.join(', ')}
                    </p>
                </div>`;
        }

        let questoesHTML = '';
        questoes.forEach((questao, index) => {
            const opcoes = questao.opcoes || [];
            const opcoesFormatadas = opcoes.map((opcao, optIndex) => {
                const letra = letrasUsadas[optIndex];
                return { letra, texto: limparPrefixoOpcao(opcao, letra) };
            });

            questoesHTML += `
                <div class="questao-print">
                    <div class="questao-numero">
                        Questão ${index + 1} ${isAdaptada ? '(Adaptada - 3 alternativas)' : ''}
                    </div>
                    <div class="questao-texto">
                        <strong>${questao.pergunta || 'Pergunta não disponível'}</strong>
                    </div>
                    <div class="opcoes-print">
                        ${opcoesFormatadas.map(op => `
                            <div class="opcao-linha">
                                <span class="opcao-letra">${op.letra})</span>
                                <span class="opcao-texto">${op.texto}</span>
                            </div>`).join('')}
                    </div>
                    <div class="rascunho-area">
                        <small>Espaço para rascunho</small>
                        <div class="rascunho-linhas"></div>
                    </div>
                </div>`;
        });

        const gerarCartaoResposta = () => {
            const qrCodeArea = qrCodeDataUrl ? `
                <div style="text-align:center;margin-top:10px;padding:8px;background:#f9f9f9;
                    border:1px solid #ddd;border-radius:8px;display:inline-block;">
                    <img src="${qrCodeDataUrl}" style="width:85px;height:auto;border:1px solid #ccc;
                        border-radius:8px;" alt="QR Code">
                    <div style="font-size:9px;color:#666;text-align:center;margin-top:5px;">
                        <strong>📱 Correção Automática</strong>
                    </div>
                </div>` : '';

            const qrCodeAlunoArea = qrCodeAlunoUrl ? `
                <div style="text-align:center;margin-top:10px;padding:8px;background:#f9f9f9;
                    border:1px solid #ddd;border-radius:8px;display:inline-block;">
                    <img src="${qrCodeAlunoUrl}" style="width:85px;height:auto;border:1px solid #ccc;
                        border-radius:8px;" alt="QR Code do Aluno">
                    <div style="font-size:9px;color:#666;text-align:center;margin-top:5px;">
                        <strong>👤 ${alunoNome || 'Aluno'}</strong>
                    </div>
                </div>` : '';

            return `
                <div style="text-align:center;">
                    <h4 style="margin:0 0 5px;font-size:11pt;font-weight:bold;text-align:center;">
                        📝 CARTÃO-RESPOSTA
                    </h4>
                    <div style="font-size:8pt;color:#333;text-align:center;padding:8px;
                        background:#fef3c7;border-radius:6px;margin-bottom:8px;">
                        <p style="margin:0;"><strong>INSTRUÇÕES</strong></p>
                        <p style="margin:5px 0 0;">Use caneta azul ou preta. Será anulada a questão com rasura ou múltiplas marcações.</p>
                    </div>
                    <div style="position:relative;margin:8px auto;border:2px solid #000;padding:15px 12px;
                        background:#fff;display:inline-block;width:85%;max-width:650px;">
                        <div style="position:absolute;top:5px;left:5px;width:25px;height:25px;
                            background:#000;border:1px solid #000;"></div>
                        <div style="position:absolute;top:5px;right:5px;width:25px;height:25px;
                            background:#000;border:1px solid #000;"></div>
                        <div style="position:absolute;bottom:5px;left:5px;width:25px;height:25px;
                            background:#000;border:1px solid #000;"></div>
                        <div style="position:absolute;bottom:5px;right:5px;width:25px;height:25px;
                            background:#000;border:1px solid #000;"></div>
                        <table style="width:100%;border-collapse:collapse;border:1px solid #000;">
                            <thead>
                                <tr style="background:#e8e8e8;">
                                    <th style="border:1px solid #000;padding:6px 3px;text-align:center;
                                        font-size:8pt;width:35px;">Q</th>
                                    ${letrasUsadas.map(l => `
                                        <th style="border:1px solid #000;padding:6px 3px;text-align:center;
                                            font-size:8pt;width:35px;">${l}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                ${Array.from({ length: totalQuestoes }, (_, i) => `
                                    <tr>
                                        <td style="border:1px solid #000;padding:5px 3px;text-align:center;
                                            font-weight:bold;font-size:8pt;">${i + 1}</td>
                                        ${letrasUsadas.map(() => `
                                            <td style="border:1px solid #000;padding:5px 3px;text-align:center;">
                                                <div style="width:12px;height:12px;border:1.5px solid #000;
                                                    border-radius:50%;margin:0 auto;"></div>
                                            </td>`).join('')}
                                    </tr>`).join('')}
                            </tbody>
                        </table>
                    </div>
                    <div style="display:flex;justify-content:center;gap:40px;margin-top:15px;flex-wrap:wrap;">
                        ${qrCodeArea}${qrCodeAlunoArea}
                    </div>
                </div>`;
        };

        let cssAdaptacoes = '';
        if (opcoesAdaptacao.caixaAlta) {
            cssAdaptacoes += `body, .questao-texto, .opcao-linha, .instrucoes-cartao {
                text-transform:uppercase !important;}`;
        }
        if (opcoesAdaptacao.fontePersonalizada && opcoesAdaptacao.tamanhoFonte) {
            const t = opcoesAdaptacao.tamanhoFonte;
            cssAdaptacoes += `
                body { font-size:${t}pt !important; }
                .questao-texto { font-size:${t}pt !important; }
                .opcao-linha { font-size:${t - 2}pt !important; }
                .questao-numero { font-size:${t - 2}pt !important; }
                .print-header h1 { font-size:${t + 4}pt !important; }`;
        } else if (opcoesAdaptacao.fonteAmpliada) {
            cssAdaptacoes += `
                body { font-size:16pt !important; }
                .questao-texto { font-size:16pt !important; }
                .opcao-linha { font-size:14pt !important; }`;
        }
        if (opcoesAdaptacao.negrito) {
            cssAdaptacoes += `body, .questao-texto, .opcao-linha {font-weight:bold !important;}`;
        }
        if (opcoesAdaptacao.altoContraste) {
            cssAdaptacoes += `
                body { background:#000 !important; color:#fff !important; }
                .print-header, .campos-box, .instrucoes-box, .print-prova-info,
                .cartao-resposta, .questao-print, .rascunho-area {
                    background:#000 !important; color:#fff !important; border-color:#fff !important;
                }`;
        }
        if (opcoesAdaptacao.layoutSimplificado) {
            cssAdaptacoes += `.print-logo {display:none !important;}`;
        }

        return `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Prova - ${provaTitulo}</title>
                <style>
                    @media print {
                        body { margin:0; padding:0; }
                        .questao-print { page-break-inside: avoid; }
                        .cartao-resposta { page-break-inside: avoid; }
                        .questoes-container { page-break-before: always; }
                    }
                    body { font-family:'Times New Roman',serif; font-size:12pt; line-height:1.3;
                        margin:0; padding:0.4in; background:white; color:black; }
                    .print-header { text-align:center; margin-bottom:6px; padding-bottom:6px;
                        border-bottom:2px solid #000; }
                    .print-logo { max-width:999px; width:100%; height:auto; display:block;
                        margin:0 auto 3px; }
                    .print-header h1 { font-size:14pt; font-weight:bold; margin:0 0 5px; }
                    .student-row { display:flex; justify-content:space-between; margin:4px 0; gap:15px; }
                    .student-item { flex:1; display:flex; align-items:baseline; gap:6px; }
                    .label { font-weight:bold; min-width:65px; font-size:10pt; }
                    .underline { border-bottom:1px dotted #000; flex:1; height:16px; }
                    .campos-box { margin:6px 0; border:2px solid #000; padding:5px 12px;
                        display:flex; justify-content:space-between; gap:20px; }
                    .campo-item { flex:1; display:flex; align-items:baseline; gap:6px; }
                    .campo-label { font-weight:bold; min-width:35px; font-size:10pt; }
                    .campo-underline { border-bottom:1px dotted #000; flex:1; height:16px; }
                    .instrucoes-box { margin:6px 0; border:1px solid #ccc; padding:8px 12px;
                        background:#fefefe; border-radius:4px; }
                    .instrucoes-box h4 { margin:0 0 5px; font-size:10pt; font-weight:bold;
                        color:#4f46e5; text-align:center; }
                    .instrucoes-box ul { margin:0; padding-left:20px; }
                    .instrucoes-box li { margin-bottom:3px; font-size:8.5pt; line-height:1.3; }
                    .print-prova-info { margin:8px 0; padding:5px 8px; border:1px solid #ddd;
                        background:#fafafa; }
                    .print-prova-info h3 { margin:0 0 3px; font-size:11pt; text-align:center;
                        font-weight:bold; }
                    .info-linha { display:flex; justify-content:space-between; flex-wrap:wrap;
                        gap:8px; font-size:8pt; border-top:1px solid #eee;
                        padding-top:4px; margin-top:4px; }
                    .questao-print { margin-bottom:20px; }
                    .questao-numero { font-weight:bold; margin-bottom:6px;
                        border-bottom:1px solid #ccc; padding-bottom:3px; font-size:10pt; }
                    .questao-texto { margin-bottom:10px; margin-left:8px; line-height:1.4;
                        font-size:11pt; }
                    .opcao-linha { margin:6px 0 6px 18px; display:flex; font-size:10pt; }
                    .opcao-letra { min-width:22px; font-weight:500; }
                    .rascunho-area { margin-top:8px; border-top:1px dashed #ccc; padding-top:5px; }
                    .rascunho-area small { font-size:7pt; }
                    .rascunho-linhas { min-height:35px;
                        background:repeating-linear-gradient(transparent, transparent 16px,
                            #eee 16px, #eee 18px); }
                    .print-footer { margin-top:25px; text-align:center; font-size:7.5pt;
                        color:#666; border-top:1px solid #ccc; padding-top:8px; }
                    ${cssAdaptacoes}
                </style>
            </head>
            <body>
                <div class="print-header">
                    <img src="${logoIema}" class="print-logo" alt="IEMA"
                        onerror="this.style.display='none'">
                    <h1>IEMA PLENO: SÃO LUÍS - CENTRO</h1>
                    <div class="student-row">
                        <div class="student-item">
                            <span class="label">ESTUDANTE:</span><span class="underline"></span>
                        </div>
                    </div>
                    <div class="student-row">
                        <div class="student-item">
                            <span class="label">CURSO:</span><span class="underline"></span>
                        </div>
                        <div class="student-item">
                            <span class="label">TURMA:</span><span class="underline"></span>
                        </div>
                    </div>
                </div>

                <div class="campos-box">
                    <div class="campo-item"><span class="campo-label">Nota:</span><span class="campo-underline"></span></div>
                    <div class="campo-item"><span class="campo-label">Ass.:</span><span class="campo-underline"></span></div>
                    <div class="campo-item"><span class="campo-label">Data:</span><span class="campo-underline"></span></div>
                </div>

                <div class="instrucoes-box">
                    <h4>📋 INSTRUÇÕES GERAIS</h4>
                    <ul>
                        <li>Escreva seu nome legível e assine a lista de frequência.</li>
                        <li>Todas as anotações e cálculos devem ser feitos no caderno de prova.</li>
                        <li>Os celulares <strong>deverão ser desligados</strong> durante a prova.</li>
                        <li>Cada questão contém apenas uma alternativa correta.</li>
                        <li>Leia e siga as instruções do cartão-resposta abaixo.</li>
                    </ul>
                </div>

                ${adaptacoesTexto}

                <div class="print-prova-info">
                    <h3>${provaTitulo}</h3>
                    <div class="info-linha">
                        <span>Período: ${periodo}</span>
                        <span>Turma: ${turmaNome}</span>
                        <span>Disciplina: ${disciplina}</span>
                        <span>Professor: ${professorNome}</span>
                        <span>Questões: ${totalQuestoes}</span>
                    </div>
                </div>

                ${gerarCartaoResposta()}

                <div class="questoes-container">
                    ${questoesHTML}
                </div>

                <div class="print-footer">
                    <p>EducaPleno - ${dataFormatada}</p>
                    <p>📱 Escaneie o QR Code para correção automática</p>
                    <p style="font-size:6pt;">Aluno: ${alunoNome || '_________________'} |
                        Turma: ${turmaNome} | Código: ${prova.codigo || 'N/A'}</p>
                </div>
                <div style="page-break-after:always;"></div>
            </body>
            </html>`;
    },

    async gerarHTMLImpressao(prova, questoes, qrCodeDataUrl, opcoesAdaptacao = {}, qrCodeAlunoUrl = null, alunoNome = null) {
        try {
            const printHTML = this.gerarHTMLProvaCompleta(
                prova, questoes, qrCodeDataUrl, opcoesAdaptacao, qrCodeAlunoUrl, alunoNome
            );
            const printWindow = window.open('', '_blank');
            printWindow.document.write(printHTML);
            printWindow.document.close();
            printWindow.onload = () => {
                printWindow.print();
                printWindow.onafterprint = () => printWindow.close();
            };
            this.showToast('✅ Impressão preparada!', 'success');
        } catch (error) {
            console.error('❌ Erro:', error);
            this.showToast(`❌ ${error.message}`, 'error');
        }
    },

    fecharModalImpressao() {
        const modal = document.getElementById('modalPerguntaAdaptacao');
        if (modal) modal.remove();
    },

    fecharModalOpcoesAdaptacao() {
        const modal = document.getElementById('modalOpcoesAdaptacao');
        if (modal) modal.remove();
        const m = document.getElementById('modalPerguntaAdaptacao');
        if (m) m.style.display = 'flex';
    },

    closeAllModals() {
        const modal = document.getElementById('modal');
        if (modal) modal.style.display = 'none';
        const c = document.getElementById('confirmModal');
        if (c) c.style.display = 'none';
        this.fecharModalImpressao();
        this.fecharModalOpcoesAdaptacao();
    },
};
