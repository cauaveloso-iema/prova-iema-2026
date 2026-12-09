// frontend/js/aee/provas-impressao-modais.js (extraído de aee-module.js)
// Requer js/aee-module.js carregado antes.
// Mesma lógica de impressão do admin e do professor:
//  - seleção de um ou vários alunos (checkboxes)
//  - opção de impressão frente e verso
//  - opções de adaptação (fonte, caixa alta, negrito, alto contraste, layout)

Object.assign(window.AeeModule, {

    // ============================================================================
    // UTIL: escape de HTML (independe de outros helpers do módulo)
    // ============================================================================
    _escAee(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    // ============================================================================
    // 🔥 ANÁLISE DA PROVA — mesma regra da impressão (provas-impressao-html.js)
    // Prova ADAPTADA = TODAS as questões objetivas têm exatamente 3 alternativas
    // (discursivas não contam). As flags da prova só valem quando não há objetiva
    // para analisar. Assim o aviso do modal bate com o que será impresso, mesmo
    // depois de a prova ter sido editada.
    // ============================================================================
    _analisarProvaAEE(prova, questoes) {
        const letras = 10;
        const itens = (Array.isArray(questoes) ? questoes : []).map((q, i) => {
            q = q || {};
            const candidatos = [q.opcoes, q.options, q.alternativas, q.alternatives];
            let brutas = candidatos.find(c => (Array.isArray(c) && c.length > 0) || (typeof c === 'string' && c.trim())) || [];
            if (typeof brutas === 'string') brutas = brutas.split('\n');
            const opcoes = brutas.map(op => {
                if (op === null || op === undefined) return '';
                if (typeof op === 'object') return String(op.texto ?? op.text ?? op.descricao ?? op.conteudo ?? op.label ?? '').trim();
                return String(op).trim();
            }).slice(0, letras);
            while (opcoes.length > 0 && opcoes[opcoes.length - 1] === '') opcoes.pop();

            const tipoTxt = (q.tipo || q.tipoQuestao || '').toString().toLowerCase();
            const tipoDiscursivo = ['discursiva', 'dissertativa', 'aberta'].includes(tipoTxt);
            const tipoObjetivo = ['multipla_escolha', 'multipla escolha', 'objetiva', 'enem'].includes(tipoTxt);
            const discursiva = tipoDiscursivo || (opcoes.length === 0 && !tipoObjetivo);
            return { numero: i + 1, tipo: discursiva ? 'discursiva' : 'objetiva', opcoes: discursiva ? [] : opcoes };
        });
        const objetivas = itens.filter(i => i.tipo === 'objetiva');
        const comOpcoes = objetivas.filter(i => i.opcoes.length > 0);
        const isAdaptada = comOpcoes.length > 0
            ? comOpcoes.every(i => i.opcoes.length === 3)
            : (prova?.tipoProva === 'adaptada' || prova?.adaptada === true || prova?.tipo === 'adaptada');
        return { itens, objetivas, discursivas: itens.filter(i => i.tipo === 'discursiva'), isAdaptada };
    },

    // ============================================================================
    // 🔥 BAIXAR / IMPRIMIR PROVA - Idêntico ao admin (com fallback de QR Code)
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
            // Usa sempre as questões como estão salvas agora (inclui edições)
            const questoes = (Array.isArray(data.questoes) && data.questoes.length > 0)
                ? data.questoes
                : (Array.isArray(prova?.questoes) ? prova.questoes : []);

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

            // Mostra o modal inicial
            this._mostrarModalPerguntaAdaptacao();

        } catch (error) {
            console.error('❌ Erro ao preparar impressão:', error);
            this.mostrarToast(`❌ Erro: ${error.message}`, 'error');
        }
    },

    // ============================================================================
    // CARREGAR ALUNOS DA TURMA PARA IMPRESSÃO (com fallbacks)
    // ============================================================================
    async _carregarAlunosParaImpressao() {
        // Remove duplicatas por ID e normaliza o formato
        const normalizar = (lista) => {
            const unicos = new Map();
            for (const aluno of lista) {
                const alunoId = aluno._id || aluno.id || aluno.alunoId;
                if (alunoId && !unicos.has(alunoId.toString())) {
                    unicos.set(alunoId.toString(), {
                        id: alunoId,
                        nome: aluno.nome || aluno.alunoNome || 'Aluno',
                        email: aluno.email || aluno.alunoEmail || '',
                        matricula: aluno.matricula || ''
                    });
                }
            }
            return Array.from(unicos.values())
                .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        };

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
                        window.alunosDaTurma = normalizar(alunosRaw);
                        console.log(`✅ ${window.alunosDaTurma.length} alunos carregados via /api/turmas`);
                        return;
                    }
                }
            } catch (e) {
                console.warn('⚠️ Erro em /api/turmas:', e.message);
            }

            // 🔥 Fallback 2: alunos já populados na própria prova
            if (prova.turma && Array.isArray(prova.turma.alunos) && prova.turma.alunos.length > 0) {
                window.alunosDaTurma = normalizar(prova.turma.alunos);
                console.log(`✅ ${window.alunosDaTurma.length} alunos via prova.turma.alunos`);
                return;
            }

            // 🔥 Fallback 3: buscar via /api/aee/alunos filtrando por turma
            try {
                const turmaNome = prova.turma?.nome;
                if (turmaNome) {
                    const response = await fetch(`/api/aee/alunos?turma=${encodeURIComponent(turmaNome)}&limit=500`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (response.ok) {
                        const data = await response.json();
                        if (data.success && data.alunos && data.alunos.length > 0) {
                            window.alunosDaTurma = normalizar(data.alunos);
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
    // MODAL: PERGUNTAR SE DESEJA ADAPTAR (mesma lógica do admin/professor)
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

        const listaHTML = temAlunos
            ? alunos.map(aluno => `
                <label style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; cursor: pointer; border-radius: 6px; transition: background 0.15s;"
                       onmouseover="this.style.background='#f3f4f6'"
                       onmouseout="this.style.background='transparent'">
                    <input type="checkbox" class="aee-checkbox-aluno" value="${this._escAee(aluno.id)}"
                           data-nome="${this._escAee(aluno.nome)}"
                           onchange="AeeModule._atualizarContadorSelecionadosAEE()"
                           style="width: 18px; height: 18px; cursor: pointer; accent-color: #4f46e5;">
                    <span style="flex: 1; font-size: 0.9rem;">
                        <strong>${this._escAee(aluno.nome)}</strong>
                        ${aluno.matricula ? `<span style="color: #6b7280; font-size: 0.8rem;"> (${this._escAee(aluno.matricula)})</span>` : ''}
                    </span>
                </label>
            `).join('')
            : `<div style="padding: 10px; color: #dc2626; text-align: center; font-size: 0.9rem;">Nenhum aluno encontrado nesta turma</div>`;

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 560px; width: 90%; background: white; border-radius: 24px; padding: 0; box-shadow: 0 20px 40px rgba(0,0,0,0.2); max-height: 92vh; overflow-y: auto;">
                <div class="modal-header" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; align-items: center;">
                    <h3 style="margin: 0; display: flex; align-items: center; gap: 10px;">
                        <i class="fas fa-print"></i> Imprimir Prova
                    </h3>
                    <button onclick="AeeModule._fecharModaisImpressaoAEE()" style="color: white; background: rgba(255,255,255,0.2); border: none; width: 36px; height: 36px; border-radius: 50%; font-size: 22px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
                </div>

                <div style="padding: 25px;">
                    <p style="color: #4b5563; margin-bottom: 20px; text-align: center; font-size: 1rem;">
                        Deseja adaptar esta prova para acessibilidade?
                    </p>

                    <div style="margin-bottom: 20px; padding: 15px; background: #f8fafc; border-radius: 16px;">
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer; margin-bottom: 12px;">
                            <input type="radio" name="aeeTipoImpressao" value="individual" ${temAlunos ? 'checked' : 'disabled'} onchange="AeeModule._toggleOpcaoAlunosAEE()">
                            <span><strong>👤 Imprimir para aluno(s) específico(s)</strong></span>
                        </label>

                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="radio" name="aeeTipoImpressao" value="todos" ${temAlunos ? '' : 'checked disabled'} onchange="AeeModule._toggleOpcaoAlunosAEE()">
                            <span><strong>👥 Imprimir para todos os alunos da turma</strong></span>
                        </label>

                        <div id="aeeSelectAlunosContainer" style="margin-top: 15px; ${temAlunos ? 'display: block;' : 'display: none;'}">
                            <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #374151;">
                                <i class="fas fa-user-graduate"></i> Selecione o(s) aluno(s):
                            </label>
                            <input type="search" id="aeeBuscaAluno" placeholder="🔍 Buscar aluno pelo nome..." autocomplete="off" oninput="AeeModule._filtrarAlunosAEE(this.value)" onfocus="this.style.borderColor='#4f46e5'" onblur="this.style.borderColor='#d1d5db'" style="width: 100%; box-sizing: border-box; padding: 9px 12px; margin-bottom: 8px; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.9rem; outline: none;">
                            <div id="aeeListaAlunosCheckbox" style="max-height: 220px; overflow-y: auto; background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px;">
                                ${listaHTML}
                            </div>
                            <div style="margin-top: 8px; display: flex; gap: 8px; align-items: center;">
                                <button type="button" onclick="AeeModule._selecionarTodosAlunosAEE(true)" style="padding: 5px 10px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 0.8rem;">Selecionar todos</button>
                                <button type="button" onclick="AeeModule._selecionarTodosAlunosAEE(false)" style="padding: 5px 10px; background: #e5e7eb; border: none; border-radius: 6px; cursor: pointer; font-size: 0.8rem;">Desmarcar todos</button>
                                <span id="aeeContadorSelecionados" style="margin-left: auto; padding: 5px; font-size: 0.8rem; color: #6b7280;">0 selecionado(s)</span>
                            </div>
                        </div>

                        <div style="margin-top: 12px; padding: 10px; background: #e0f2fe; border-radius: 8px; font-size: 0.85rem; color: #0369a1;">
                            <i class="fas fa-info-circle"></i>
                            <span id="aeeInfoImpressao">${temAlunos
                                ? 'Marque um ou mais alunos. Será gerada uma prova para cada aluno selecionado, com seu QR Code individual.'
                                : 'Nenhum aluno encontrado nesta turma. A prova será impressa sem identificação de aluno.'}</span>
                        </div>

                        <!-- FRENTE E VERSO -->
                        <label style="display: flex; align-items: flex-start; gap: 10px; margin-top: 12px; padding: 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; cursor: pointer;">
                            <input type="checkbox" id="aeeOptFrenteVerso" checked style="width: 18px; height: 18px; margin-top: 2px; accent-color: #4f46e5;">
                            <span style="font-size: 0.85rem; color: #92400e;">
                                <strong>🖨️ Impressão frente e verso</strong><br>
                                <span style="font-size: 0.78rem;">Cada aluno sempre começa numa folha nova. O sistema conta as páginas da prova e, se o número for ímpar, insere uma página em branco para a prova do próximo aluno não sair no verso. Vale ao imprimir vários alunos.</span>
                            </span>
                        </label>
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
        this._atualizarContadorSelecionadosAEE();
    },

    // ============================================================================
    // ALTERNAR ENTRE ALUNO(S) ESPECÍFICO(S) E TODOS
    // ============================================================================
    _toggleOpcaoAlunosAEE() {
        const tipoImpressao = document.querySelector('input[name="aeeTipoImpressao"]:checked')?.value;
        const selectContainer = document.getElementById('aeeSelectAlunosContainer');
        const infoSpan = document.getElementById('aeeInfoImpressao');

        if (tipoImpressao === 'individual') {
            if (selectContainer) selectContainer.style.display = 'block';
            if (infoSpan) infoSpan.innerHTML = 'Marque um ou mais alunos. Será gerada uma prova para cada aluno selecionado, com seu QR Code individual.';
        } else {
            if (selectContainer) selectContainer.style.display = 'none';
            if (infoSpan) infoSpan.innerHTML = 'Será gerado um documento único com todos os alunos da turma. Cada aluno terá seu próprio QR Code e haverá quebra de página entre eles.';
        }
    },

    // ============================================================================
    // SELEÇÃO DE ALUNOS (CHECKBOXES)
    // ============================================================================
    _atualizarContadorSelecionadosAEE() {
        const marcados = document.querySelectorAll('.aee-checkbox-aluno:checked');
        const contador = document.getElementById('aeeContadorSelecionados');
        if (contador) {
            contador.textContent = `${marcados.length} selecionado(s)`;
            contador.style.color = marcados.length > 0 ? '#059669' : '#6b7280';
            contador.style.fontWeight = marcados.length > 0 ? 'bold' : 'normal';
        }
    },

    // Com a busca ativa, "Selecionar/Desmarcar todos" age só nos alunos visíveis
    _selecionarTodosAlunosAEE(marcar) {
        document.querySelectorAll('.aee-checkbox-aluno').forEach(cb => {
            const label = cb.closest('label');
            if (label && label.style.display === 'none') return;
            cb.checked = marcar;
        });
        this._atualizarContadorSelecionadosAEE();
    },

    // ============ BUSCA DE ALUNO POR NOME ============
    // Filtra a lista sem perder o que já foi marcado (marcados ocultos continuam selecionados).
    _filtrarAlunosAEE(termo) {
        const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const palavras = norm(termo).split(/\s+/).filter(Boolean);
        const lista = document.getElementById('aeeListaAlunosCheckbox');
        if (!lista) return;

        let visiveis = 0;
        lista.querySelectorAll('.aee-checkbox-aluno').forEach(cb => {
            const label = cb.closest('label');
            if (!label) return;
            const mostrar = palavras.every(p => norm(label.textContent).includes(p));
            label.style.display = mostrar ? 'flex' : 'none';
            if (mostrar) visiveis++;
        });

        let aviso = lista.querySelector('.aviso-sem-resultado-aluno');
        if (visiveis === 0 && palavras.length > 0) {
            if (!aviso) {
                aviso = document.createElement('div');
                aviso.className = 'aviso-sem-resultado-aluno';
                aviso.style.cssText = 'padding: 10px; color: #6b7280; text-align: center; font-size: 0.9rem;';
                lista.appendChild(aviso);
            }
            aviso.textContent = 'Nenhum aluno encontrado para "' + String(termo).trim() + '"';
        } else if (aviso) {
            aviso.remove();
        }
    },

    _getAlunosSelecionadosAEE() {
        return Array.from(document.querySelectorAll('.aee-checkbox-aluno:checked')).map(cb => ({
            id: cb.value,
            nome: cb.dataset.nome
        }));
    },

    // ============================================================================
    // FRENTE E VERSO
    // Lê o checkbox do modal e guarda o valor. Só atualiza se o checkbox existir
    // (o modal pode já ter sido fechado numa chamada posterior).
    // ============================================================================
    _lerOpcaoFrenteVersoAEE() {
        const el = document.getElementById('aeeOptFrenteVerso');
        if (el) window.__frenteVersoAEE = el.checked;
        return window.__frenteVersoAEE !== false; // padrão: ligado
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

        const { prova, questoes } = window.provaParaImpressao;
        const isAdaptada = this._analisarProvaAEE(prova, questoes).isAdaptada;

        modal.innerHTML = `
            <div class="modal-content" style="max-width: 580px; width: 90%; background: white; border-radius: 24px; padding: 0; max-height: 90vh; overflow-y: auto;">
                <div class="modal-header" style="background: linear-gradient(135deg, #10b981, #059669); color: white; padding: 20px 25px; border-radius: 24px 24px 0 0; display: flex; justify-content: space-between; position: sticky; top: 0; z-index: 10;">
                    <h3 style="margin: 0;"><i class="fas fa-universal-access"></i> Opções de Adaptação</h3>
                    <button onclick="AeeModule._fecharModalOpcoesAdaptacaoAEE()" style="background: none; border: none; color: white; font-size: 28px; cursor: pointer;">&times;</button>
                </div>
                <div style="padding: 25px;">
                    ${isAdaptada ? `<div style="background: #dbeafe; padding: 10px; margin-bottom: 15px; border-radius: 8px;"><i class="fas fa-info-circle"></i> Prova originalmente adaptada - 3 alternativas</div>` : ''}

                    <div style="display: flex; flex-direction: column; gap: 15px;">
                        <!-- FONTE DINÂMICA -->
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

                        <!-- CAIXA ALTA -->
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

                        <!-- NEGRITO -->
                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="aeeOptNegrito" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🔤 Texto em Negrito</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Aplicar negrito em todo o texto da prova</p>
                                </div>
                            </label>
                        </div>

                        <!-- ALTO CONTRASTE -->
                        <div style="background: #f8fafc; padding: 15px; border-radius: 16px; border: 2px solid #e5e7eb;">
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="checkbox" id="aeeOptAltoContraste" style="width: 20px; height: 20px;">
                                <div>
                                    <strong style="font-size: 1rem;">🎨 Alto Contraste</strong>
                                    <p style="margin: 5px 0 0; font-size: 0.85rem; color: #6b7280;">Fundo escuro com texto claro para melhor visualização</p>
                                </div>
                            </label>
                        </div>

                        <!-- LAYOUT SIMPLIFICADO -->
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
            if (tamanhoAtual) tamanhoAtual.textContent = tamanho + 'pt';
            if (previewFonte) previewFonte.style.fontSize = tamanho + 'pt';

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

    // Fecha só o modal de opções e reexibe o modal inicial (com os checkboxes)
    _fecharModalOpcoesAdaptacaoAEE() {
        const modal = document.getElementById('aeeModalOpcoesAdaptacao');
        if (modal) modal.remove();
        const modalPergunta = document.getElementById('aeeModalPerguntaAdaptacao');
        if (modalPergunta) modalPergunta.style.display = 'flex';
    },

});