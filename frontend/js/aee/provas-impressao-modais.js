// frontend/js/aee/provas-impressao-modais.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.

Object.assign(window.AeeModule, {

    // ============================================================================
    // 🔥 BAIXAR / IMPRIMIR PROVA - Idêntico ao admin-simples (com fallback de QR Code)
    // ============================================================================
    async baixarImprimirProva(provaId) {
        console.log('🖨️ Baixando/Imprimindo prova:', provaId);

        try {
            const token = this.getToken();

            // Fecha modais anteriores
            this._fecharModaisImpressaoAEE();
            const modalVisualizar = document.getElementById('aeeModalVisualizarProva');
            if (modalVisualizar) modalVisualizar.remove();

            const IS_LOCALHOST = window.location.hostname === 'localhost' ||
                                window.location.hostname === '127.0.0.1';
            const IS_RENDER = window.location.hostname.includes('render.com') ||
                            window.location.hostname.includes('sistema-avaliativo');

            let API_BASE_URL;
            if (IS_LOCALHOST) {
                API_BASE_URL = 'http://localhost:3000/api';
                console.log('🔧 Modo: DESENVOLVIMENTO LOCAL');
            } else if (IS_RENDER) {
                API_BASE_URL = window.location.origin + '/api';
                console.log('🚀 Modo: PRODUÇÃO (Render)');
            } else {
                API_BASE_URL = '/api';
                console.log('⚙️ Modo: FALLBACK');
            }

            this.mostrarToast('📄 Preparando prova para impressão...', 'info');

            // Busca dados completos da prova
            const response = await fetch(`${API_BASE_URL}/provas/${provaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) throw new Error('Erro ao carregar dados da prova');

            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Erro ao carregar prova');

            const prova = data.prova;
            const questoes = data.questoes || [];

            // 🔥 QR Code: tenta gerar, mas SILENCIOSAMENTE continua se falhar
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

                // 🔥 Verifica se a resposta é OK e se é JSON antes de tentar fazer parse
                if (qrResponse.ok) {
                    const contentType = qrResponse.headers.get('content-type');
                    if (contentType && contentType.includes('application/json')) {
                        const qrData = await qrResponse.json();
                        if (qrData.success && qrData.qrCode) {
                            qrCodeDataUrl = qrData.qrCode;
                            console.log('✅ QR Code gerado com sucesso');
                        }
                    }
                } else {
                    console.log(`ℹ️ Rota QR Code indisponível (${qrResponse.status}) - prova será impressa sem QR Code`);
                }
            } catch (qrError) {
                // 🔥 Silencioso - continua sem QR Code
                console.log('ℹ️ QR Code não disponível - imprimindo sem QR Code');
            }

            // Salva dados para uso posterior
            window.provaParaImpressao = { prova, questoes, qrCodeDataUrl, API_BASE_URL, token };

            // Carrega alunos da turma
            await this._carregarAlunosParaImpressao();

            // 🔥 Mostra o MESMO modal do admin-simples
            this._mostrarModalPerguntaAdaptacao();

        } catch (error) {
            console.error('❌ Erro ao preparar impressão:', error);
            this.mostrarToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // CARREGAR ALUNOS DA TURMA PARA IMPRESSÃO (com fallback)
    // ============================================================================
    async _carregarAlunosParaImpressao() {
        try {
            const { prova } = window.provaParaImpressao || {};
            if (!prova) {
                window.alunosDaTurma = [];
                return;
            }

            let turmaId = prova.turmaId || prova.turma?.id || prova.turma;
            if (!turmaId) {
                console.log('ℹ️ Sem turmaId - nenhum aluno será carregado');
                window.alunosDaTurma = [];
                return;
            }

            const token = this.getToken();

            // 🔥 Fallback 1: buscar via /api/turmas/:id
            try {
                const response = await fetch(`/api/turmas/${turmaId}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (response.ok) {
                    const data = await response.json();
                    let alunosRaw = [];

                    if (data.success && data.turma && data.turma.alunos) alunosRaw = data.turma.alunos;
                    else if (data.turma && data.turma.alunos) alunosRaw = data.turma.alunos;
                    else if (data.alunos) alunosRaw = data.alunos;

                    if (alunosRaw.length > 0) {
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
                        console.log(`✅ ${window.alunosDaTurma.length} alunos carregados via /api/turmas`);
                        return;
                    }
                }
            } catch (e) {
                console.warn('⚠️ Erro em /api/turmas:', e.message);
            }

            // 🔥 Fallback 2: buscar via /api/aee/alunos filtrando por turma
            try {
                const turmaNome = prova.turma?.nome;
                if (turmaNome) {
                    const response = await fetch(`/api/aee/alunos?turma=${encodeURIComponent(turmaNome)}&limit=500`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (response.ok) {
                        const data = await response.json();
                        if (data.success && data.alunos) {
                            window.alunosDaTurma = data.alunos.map(a => ({
                                id: a.id,
                                nome: a.nome,
                                email: a.email,
                                matricula: a.matricula
                            }));
                            console.log(`✅ ${window.alunosDaTurma.length} alunos (fallback AEE)`);
                            return;
                        }
                    }
                }
            } catch (e) {
                console.warn('⚠️ Fallback AEE falhou:', e.message);
            }

            // Sem alunos
            window.alunosDaTurma = [];
            console.log('ℹ️ Nenhum aluno carregado - impressão será só da prova');

        } catch (error) {
            console.error('❌ Erro ao carregar alunos:', error);
            window.alunosDaTurma = [];
        }
    },

    // ============================================================================
    // MODAL: PERGUNTAR SE DESEJA ADAPTAR (idêntico ao admin-simples)
    // ============================================================================
    _mostrarModalPerguntaAdaptacao() {
        if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
            this.mostrarToast('❌ Dados da prova não encontrados.', 'error');
            return;
        }

        this._fecharModaisImpressaoAEE();

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'aeeModalPerguntaAdaptacao';
        modal.style.cssText = `
            display: flex;
            position: fixed;
            top: 0; left: 0;
            width: 100%; height: 100%;
            background-color: rgba(0, 0, 0, 0.5);
            z-index: 10001;
            align-items: center;
            justify-content: center;
        `;

        const alunos = window.alunosDaTurma || [];
        const temAlunos = alunos.length > 0;

        let selectOptions = '<option value="">Selecione um aluno...</option>';
        if (temAlunos) {
            selectOptions += alunos.map(aluno => `
                <option value="${aluno.id}">
                    ${aluno.nome} ${aluno.matricula ? `(${aluno.matricula})` : ''}
                </option>
            `).join('');
        } else {
            selectOptions = '<option value="" disabled>Nenhum aluno encontrado</option>';
        }

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px; width: 90%; background: white; border-radius: 24px; padding: 0; box-shadow: 0 20px 40px rgba(0,0,0,0.2);">
                <div class="modal-header" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-print"></i> Imprimir Prova
                    </h3>
                    <button onclick="AeeModule._fecharModaisImpressaoAEE()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer;">&times;</button>
                </div>

                <div style="padding: 25px;">
                    <p style="color: #4b5563; margin-bottom: 20px; text-align: center; font-size: 1rem;">
                        Deseja adaptar esta prova para acessibilidade?
                    </p>

                    <div style="margin-bottom: 20px; padding: 15px; background: #f8fafc; border-radius: 16px;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer; margin-bottom: 12px;">
                            <input type="radio" name="aeeTipoImpressao" value="individual" ${temAlunos ? 'checked' : 'disabled'} onchange="AeeModule._toggleOpcaoAlunosAEE()">
                            <span><strong>👤 Imprimir para um aluno específico</strong></span>
                        </label>

                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="radio" name="aeeTipoImpressao" value="todos" ${temAlunos ? '' : 'checked disabled'} onchange="AeeModule._toggleOpcaoAlunosAEE()">
                            <span><strong>👥 Imprimir para todos os alunos da turma</strong></span>
                        </label>

                        <div id="aeeSelectAlunosContainer" style="margin-top: 15px; ${temAlunos ? 'display: block;' : 'display: none;'}">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500;">
                                <i class="fas fa-user-graduate"></i> Selecione o aluno:
                            </label>
                            <select id="aeeSelectAlunoImpressao" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #ddd;">
                                ${selectOptions}
                            </select>
                        </div>

                        <div style="margin-top: 12px; padding: 10px; background: #e0f2fe; border-radius: 8px; font-size: 0.85rem;">
                            <i class="fas fa-info-circle"></i>
                            <span id="aeeInfoImpressao">${temAlunos ? 'Selecione um aluno ou imprima para todos.' : 'Nenhum aluno encontrado nesta turma.'}</span>
                        </div>
                    </div>

                    <div style="display: flex; gap: 15px;">
                        <button onclick="AeeModule._gerarImpressaoNormalAEE()" style="flex: 1; padding: 14px; background: #6b7280; color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">
                            <i class="fas fa-times"></i> Não, imprimir normal
                        </button>
                        <button onclick="AeeModule._mostrarModalOpcoesAdaptacaoAEE()" style="flex: 1; padding: 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">
                            <i class="fas fa-universal-access"></i> Sim, adaptar
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
    },

    _toggleOpcaoAlunosAEE() {
        const tipoImpressao = document.querySelector('input[name="aeeTipoImpressao"]:checked')?.value;
        const selectContainer = document.getElementById('aeeSelectAlunosContainer');
        const infoSpan = document.getElementById('aeeInfoImpressao');

        if (tipoImpressao === 'individual') {
            if (selectContainer) selectContainer.style.display = 'block';
            if (infoSpan) infoSpan.innerHTML = 'Será gerada uma prova com QR Code específico para o aluno selecionado.';
        } else {
            if (selectContainer) selectContainer.style.display = 'none';
            if (infoSpan) infoSpan.innerHTML = 'Será gerado um documento único com todos os alunos da turma.';
        }
    },

    // ============================================================================
    // MODAL: OPÇÕES DE ADAPTAÇÃO
    // ============================================================================
    _mostrarModalOpcoesAdaptacaoAEE() {
        if (!window.provaParaImpressao || !window.provaParaImpressao.prova) {
            this.mostrarToast('❌ Dados da prova não encontrados.', 'error');
            return;
        }

        const modalPergunta = document.getElementById('aeeModalPerguntaAdaptacao');
        if (modalPergunta) modalPergunta.style.display = 'none';

        let modalAntigo = document.getElementById('aeeModalOpcoesAdaptacao');
        if (modalAntigo) modalAntigo.remove();

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'aeeModalOpcoesAdaptacao';
        modal.style.cssText = `
            display: flex;
            position: fixed;
            top: 0; left: 0;
            width: 100%; height: 100%;
            background-color: rgba(0, 0, 0, 0.5);
            z-index: 10002;
            align-items: center;
            justify-content: center;
        `;

        const { prova } = window.provaParaImpressao;
        const isAdaptada = prova?.tipoProva === 'adaptada' || prova?.adaptada === true || prova?.tipo === 'adaptada';

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 580px; width: 90%; background: white; border-radius: 24px; padding: 0; max-height: 90vh; overflow-y: auto;">
                <div class="modal-header" style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; position: sticky; top: 0; z-index: 10;">
                    <h3 style="margin: 0;"><i class="fas fa-universal-access"></i> Opções de Adaptação</h3>
                    <button onclick="AeeModule._fecharModalOpcoesAdaptacaoAEE()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer;">&times;</button>
                </div>
                <div style="padding: 25px;">
                    ${isAdaptada ? `<div style="background: #dbeafe; padding: 10px; margin-bottom: 15px; border-radius: 8px;"><i class="fas fa-info-circle"></i> Prova originalmente adaptada - 3 alternativas</div>` : ''}

                    <div style="display: flex; flex-direction: column; gap: 15px;">
                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer; margin-bottom: 10px;">
                                <input type="checkbox" id="aeeOptFonteDinamica" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🔍 Fonte Dinâmica</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Amplie o tamanho da fonte conforme sua necessidade</p>
                                </div>
                            </label>
                            <div id="aeeSliderContainer" style="display: none; margin-top: 15px; padding-top: 10px; border-top: 1px solid #e5e7eb;">
                                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                                    <span style="font-size: 12px;">Normal (12pt)</span>
                                    <span style="font-size: 12px; font-weight: bold;" id="aeeTamanhoFonteAtual">12pt</span>
                                    <span style="font-size: 12px;">Máximo (48pt)</span>
                                </div>
                                <input type="range" id="aeeFonteSlider" min="12" max="48" step="1" value="12" style="width: 100%; margin: 10px 0;">
                                <div style="display: flex; justify-content: space-between; gap: 10px; margin-top: 10px;">
                                    <button type="button" onclick="AeeModule._ajustarFonteAEE(12)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Normal</button>
                                    <button type="button" onclick="AeeModule._ajustarFonteAEE(18)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Médio</button>
                                    <button type="button" onclick="AeeModule._ajustarFonteAEE(24)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Grande</button>
                                    <button type="button" onclick="AeeModule._ajustarFonteAEE(36)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Muito Grande</button>
                                    <button type="button" onclick="AeeModule._ajustarFonteAEE(48)" style="flex: 1; padding: 6px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 12px;">Máximo</button>
                                </div>
                                <div style="margin-top: 10px; padding: 8px; background: #f1f5f9; border-radius: 8px; text-align: center; font-size: 12px; color: #475569;">
                                    <i class="fas fa-mouse-pointer"></i> <strong>Pré-visualização:</strong>
                                    <span id="aeePreviewFonte" style="font-size: 12px; display: inline-block; margin-left: 8px;">Texto exemplo</span>
                                </div>
                            </div>
                        </div>

                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="aeeOptCaixaAlta" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🔠 CAIXA ALTA (Maiúsculas)</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Converte todo o texto para letras maiúsculas</p>
                                </div>
                            </label>
                            <div style="margin-top: 10px; padding: 8px; background: #fff; border-radius: 8px; font-size: 12px; color: #64748b; border: 1px solid #e5e7eb;">
                                <i class="fas fa-eye"></i> Pré-visualização: <span id="aeePreviewCaixaAlta">Exemplo de texto em maiúsculas</span>
                            </div>
                        </div>

                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="aeeOptNegrito" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🔤 Texto em Negrito</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Aplicar negrito em todo o texto da prova</p>
                                </div>
                            </label>
                        </div>

                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="aeeOptAltoContraste" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🎨 Alto Contraste</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Fundo escuro com texto claro para melhor visualização</p>
                                </div>
                            </label>
                        </div>

                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="aeeOptLayoutSimplificado" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">📄 Layout Simplificado</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Remover elementos decorativos, manter apenas o essencial</p>
                                </div>
                            </label>
                        </div>
                    </div>

                    <div style="margin-top: 20px; padding: 12px; background: #fef3c7; border-radius: 12px;">
                        <p style="margin: 0; font-size: 0.85rem;"><i class="fas fa-lightbulb"></i> <strong>Dica:</strong> Você pode combinar várias opções conforme a necessidade do aluno.</p>
                    </div>

                    <div style="display: flex; gap: 12px; margin-top: 25px;">
                        <button type="button" onclick="AeeModule._gerarImpressaoComOpcoesAEE()" style="flex: 1; padding: 14px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">Imprimir com Adaptações</button>
                        <button type="button" onclick="AeeModule._fecharModalOpcoesAdaptacaoAEE()" style="flex: 1; padding: 14px; background: #6b7280; color: white; border: none; border-radius: 12px; font-weight: 600; cursor: pointer;">Cancelar</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Eventos
        const fonteDinamicaCheckbox = document.getElementById('aeeOptFonteDinamica');
        const sliderContainer = document.getElementById('aeeSliderContainer');
        const fonteSlider = document.getElementById('aeeFonteSlider');
        const tamanhoAtual = document.getElementById('aeeTamanhoFonteAtual');
        const previewFonte = document.getElementById('aeePreviewFonte');
        const caixaAltaCheckbox = document.getElementById('aeeOptCaixaAlta');
        const previewCaixaAlta = document.getElementById('aeePreviewCaixaAlta');

        if (caixaAltaCheckbox && previewCaixaAlta) {
            caixaAltaCheckbox.addEventListener('change', function() {
                if (this.checked) {
                    previewCaixaAlta.style.textTransform = 'uppercase';
                    previewCaixaAlta.style.fontWeight = 'bold';
                    previewCaixaAlta.style.color = '#10b981';
                    previewCaixaAlta.innerHTML = 'EXEMPLO DE TEXTO EM MAIÚSCULAS';
                } else {
                    previewCaixaAlta.style.textTransform = 'none';
                    previewCaixaAlta.style.fontWeight = 'normal';
                    previewCaixaAlta.style.color = '#64748b';
                    previewCaixaAlta.innerHTML = 'Exemplo de texto em maiúsculas';
                }
            });
        }

        if (fonteDinamicaCheckbox) {
            fonteDinamicaCheckbox.addEventListener('change', function() {
                sliderContainer.style.display = this.checked ? 'block' : 'none';
            });
        }

        if (fonteSlider) {
            fonteSlider.addEventListener('input', function() {
                const tamanho = this.value;
                tamanhoAtual.textContent = tamanho + 'pt';
                previewFonte.style.fontSize = tamanho + 'pt';
                previewFonte.style.fontWeight = 'bold';
            });
            fonteSlider.dispatchEvent(new Event('input'));
        }
    },

    _ajustarFonteAEE(tamanho) {
        const slider = document.getElementById('aeeFonteSlider');
        const tamanhoAtual = document.getElementById('aeeTamanhoFonteAtual');
        const previewFonte = document.getElementById('aeePreviewFonte');

        if (slider) {
            slider.value = tamanho;
            tamanhoAtual.textContent = tamanho + 'pt';
            previewFonte.style.fontSize = tamanho + 'pt';

            const checkbox = document.getElementById('aeeOptFonteDinamica');
            if (checkbox && !checkbox.checked) {
                checkbox.checked = true;
                const sliderContainer = document.getElementById('aeeSliderContainer');
                if (sliderContainer) sliderContainer.style.display = 'block';
            }
        }
    },

    // ============================================================================
    // FECHAR MODAIS DE IMPRESSÃO
    // ============================================================================
    _fecharModaisImpressaoAEE() {
        ['aeeModalPerguntaAdaptacao', 'aeeModalOpcoesAdaptacao'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });
    },

    _fecharModalOpcoesAdaptacaoAEE() {
        const modal = document.getElementById('aeeModalOpcoesAdaptacao');
        if (modal) modal.remove();
        const modalPergunta = document.getElementById('aeeModalPerguntaAdaptacao');
        if (modalPergunta) modalPergunta.style.display = 'flex';
    },

});
