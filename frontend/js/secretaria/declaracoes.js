// PDF dentro do aplicativo: gera o arquivo e baixa (mesmo caminho do backup)
window.baixarPdfApp = window.baixarPdfApp || function (html, nome) {
    const aviso = document.createElement('div');
    aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
    aviso.textContent = 'Preparando o download...';
    const quadro = document.createElement('iframe');
    quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0';
    document.body.append(quadro, aviso);
    const fim = (texto) => { aviso.textContent = texto; quadro.remove(); setTimeout(() => aviso.remove(), 6000); };
    const doc = quadro.contentDocument;
    doc.open();
    doc.write(html.replace(/<script[\s\S]*?<\/script>/gi, '').replace('</head>', '<style>.no-print,.btn-print{display:none!important}</style></head>'));
    doc.close();
    const lib = doc.createElement('script');
    lib.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    lib.onerror = () => fim('Erro: o gerador de PDF não carregou.');
    lib.onload = () => {
        quadro.contentWindow.html2pdf().set({
            margin: 6,
            image: { type: 'jpeg', quality: 0.92 },
            html2canvas: { scale: 1.5, useCORS: true, windowWidth: 794 },
            jsPDF: { unit: 'mm', format: 'a4' },
            pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' }
        }).from(doc.body).outputPdf('blob').then((blob) => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
            a.download = nome;
            document.body.appendChild(a);
            a.click();
            a.remove();
            fim('Download enviado: ' + nome);
        }).catch((erro) => fim('Erro ao gerar o PDF: ' + erro.message));
    };
    doc.head.appendChild(lib);
};

// Documentos da Secretaria: a janela abre já no clique (antes de consultar o servidor) e, no app, o PDF é baixado
window.prepararDocumento = window.prepararDocumento || function () {
    const noApp = !!window.AppInventor;
    const win = noApp ? null : window.open('', '_blank');
    if (win) win.document.body.innerHTML = '<p style="font-family:Arial;padding:20px">Preparando o documento...</p>';

    return {
        cancelar() { if (win && !win.closed) win.close(); },
        // devolve false quando não foi possível mostrar o documento
        mostrar(html, nome, { imprimir = false, depois } = {}) {
            if (noApp) {
                window.baixarPdfApp(html, nome + '_' + Date.now() + '.pdf');
                if (imprimir && depois) depois();
                return true;
            }
            if (!win || win.closed) return false;
            win.document.open();
            win.document.write(html);
            win.document.close();
            if (!imprimir) return true;
            // espera as imagens carregarem (no máximo 10 s) para imprimir
            let tentativas = 0;
            const espera = setInterval(() => {
                if (win.document.readyState !== 'complete' && ++tentativas < 50) return;
                clearInterval(espera);
                setTimeout(() => { if (win.closed) return; win.print(); if (depois) depois(); }, 500);
            }, 200);
            return true;
        }
    };
};

// frontend/js/secretaria/declaracoes.js (extraído de secretaria.js)

async function carregarOpcoesDeclaracao() {
    try {
        const response = await fetch('/api/secretaria/declaracoes/opcoes', { headers: { 'Authorization': `Bearer ${token}` } });
        const data = await response.json();
        if (data.success && data.opcoes) opcoesDeclaracao = data.opcoes;
    } catch (error) { /* silencioso */ }
}

async function carregarTurmasDeclaracao() {
    const select = safeGet('declFiltroTurma');
    if (!select) return;
    select.innerHTML = '<option value="">Selecione uma turma...</option>';
    turmasDisponiveis.forEach(turma => {
        select.innerHTML += `<option value="${escapeHTML(turma)}">${escapeHTML(turma)}</option>`;
    });
}

// ============================================
// 📜 DECLARAÇÕES — LÓGICA
// ============================================

const MODELOS_DECLARACAO = {
    aluno: {
        titulo: 'DECLARAÇÃO',
        icone: 'fa-user-graduate',
        cor: '#10b981',
        buscaRole: 'aluno',
        buscaLabel: 'Buscar aluno no sistema',
        buscaSub: 'Digite o nome para auto-preencher',
        temBuscaTurma: true,
        campos: [
            { id: 'nome', label: 'Nome do Aluno', required: true, tipo: 'text', placeholder: 'Nome completo', autoFrom: 'nome' },
            { id: 'cpf', label: 'CPF do Aluno', required: true, tipo: 'text', placeholder: '000.000.000-00', autoFrom: 'cpf', format: 'cpf' },
            { id: 'anosCursados', label: 'Anos Cursados', required: true, tipo: 'checkbox-group', opcoesKey: 'anosCursados' },
            { id: 'curso', label: 'Curso Técnico', required: false, tipo: 'text', placeholder: 'Ex: Técnico em Informática', autoFrom: 'curso' },
            { id: 'anoConclusao', label: 'Ano de Conclusão', required: true, tipo: 'text', placeholder: 'Ex: 2024' },
            { id: 'cidade', label: 'Cidade', required: true, tipo: 'text', placeholder: 'São Luís', default: 'São Luís' },
            { id: 'dataEmissao', label: 'Data de Emissão', required: true, tipo: 'date', default: '' }
        ]
    },
    responsavel: {
        titulo: 'DECLARAÇÃO DE PAIS E RESPONSÁVEIS',
        icone: 'fa-user-friends',
        cor: '#3b82f6',
        buscaRole: null,
        buscaLabel: 'Buscar responsável no sistema',
        buscaSub: 'Digite o nome do responsável (se estiver cadastrado)',
        temBuscaTurma: false,
        temBuscaAlunoPorTurma: true,
        campos: [
            { id: 'nome', label: 'Nome do Responsável', required: true, tipo: 'text', placeholder: 'Nome completo', autoFrom: 'nome' },
            { id: 'cpf', label: 'CPF do Responsável', required: false, tipo: 'text', placeholder: '000.000.000-00', autoFrom: 'cpf', format: 'cpf' },
            { id: 'nomeAluno', label: 'Nome do Aluno', required: true, tipo: 'text', placeholder: 'Nome completo do aluno' },
            { id: 'cpfAluno', label: 'CPF do Aluno', required: false, tipo: 'text', placeholder: '000.000.000-00' },
            { id: 'turmaAluno', label: 'Turma do Aluno', required: false, tipo: 'text', placeholder: 'Ex: 3º Ano A' },
            { id: 'cursoAluno', label: 'Curso do Aluno', required: false, tipo: 'text', placeholder: 'Ex: Técnico em Informática' },
            { id: 'parentesco', label: 'Parentesco', required: true, tipo: 'select', opcoesKey: 'parentescos' },
            { id: 'motivoDeclaracao', label: 'Motivo da Declaração', required: true, tipo: 'select-com-outro', opcoesKey: 'motivosDeclaracao' },
            { id: 'textoAdicional', label: 'Texto Adicional (opcional)', required: false, tipo: 'textarea', placeholder: 'Informações extras que devem constar na declaração' },
            { id: 'cidade', label: 'Cidade', required: true, tipo: 'text', placeholder: 'São Luís', default: 'São Luís' },
            { id: 'dataEmissao', label: 'Data de Emissão', required: true, tipo: 'date', default: '' }
        ]
    },
    professor_bolsista: {
        titulo: 'DECLARAÇÃO',
        icone: 'fa-chalkboard-teacher',
        cor: '#f59e0b',
        buscaRole: 'professor',
        buscaLabel: 'Buscar servidor no sistema',
        buscaSub: 'Digite o nome do servidor para auto-preencher',
        temBuscaTurma: false,
        campos: [
            { id: 'nome', label: 'Nome do Servidor', required: true, tipo: 'text', placeholder: 'Nome completo', autoFrom: 'nome' },
            { id: 'matricula', label: 'Matrícula', required: false, tipo: 'text', placeholder: 'Ex: 00903828-00', autoFrom: 'matricula' },
            { id: 'cpf', label: 'CPF', required: true, tipo: 'text', placeholder: '000.000.000-00', autoFrom: 'cpf', format: 'cpf' },
            { id: 'rg', label: 'RG', required: false, tipo: 'text', placeholder: 'Ex: 128029940' },
            { id: 'cargo', label: 'Cargo', required: true, tipo: 'select-com-outro', opcoesKey: 'cargos' },
            { id: 'funcao', label: 'Função Exercida', required: true, tipo: 'select-com-outro', opcoesKey: 'funcoes' },
            { id: 'disciplina', label: 'Disciplina / Componente', required: false, tipo: 'text', placeholder: 'Ex: Matemática', autoFrom: 'departamento' },
            { id: 'titulacao', label: 'Titulação', required: false, tipo: 'text', placeholder: 'Ex: Especialista, Mestre', autoFrom: 'titulacao' },
            { id: 'cargaHoraria', label: 'Carga Horária', required: false, tipo: 'select-com-outro', opcoesKey: 'cargasHorarias' },
            { id: 'dataInicio', label: 'Data de Início das Atividades', required: true, tipo: 'date', default: '' },
            { id: 'cidade', label: 'Cidade', required: true, tipo: 'text', placeholder: 'São Luís', default: 'São Luís' },
            { id: 'dataEmissao', label: 'Data de Emissão', required: true, tipo: 'date', default: '' }
        ]
    }
};

function selecionarTipoDeclaracao(tipo) {
    if (!MODELOS_DECLARACAO[tipo]) return;
    tipoDeclaracaoAtual = tipo;

    document.querySelectorAll('.decl-tipo-card').forEach(card => {
        card.classList.toggle('active', card.getAttribute('data-tipo') === tipo);
    });

    usuarioSelecionadoDeclaracao = null;
    usuarioSelecionadoAlunoResp = null;
    alunosDeclaracaoPorTurma = [];

    const inputResp = safeGet('declBuscaUsuario');
    if (inputResp) inputResp.value = '';
    const listaResp = safeGet('declAutocompleteList');
    if (listaResp) listaResp.style.display = 'none';

    const selectTurma = safeGet('declFiltroTurma');
    if (selectTurma) selectTurma.value = '';
    const inputNomeTurma = safeGet('declFiltroNomeTurma');
    if (inputNomeTurma) inputNomeTurma.value = '';
    const listaAlunosTurma = safeGet('declListaAlunosTurma');
    if (listaAlunosTurma) listaAlunosTurma.innerHTML = '';

    const modelo = MODELOS_DECLARACAO[tipo];
    const titulo = safeGet('declBuscaTitulo');
    const sub = safeGet('declBuscaSubtitulo');
    if (titulo) titulo.textContent = modelo.buscaLabel;
    if (sub) sub.textContent = modelo.buscaSub;

    const cardTurma = safeGet('declBuscaTurmaCard');
    const mostraTurma = modelo.temBuscaTurma || modelo.temBuscaAlunoPorTurma;
    if (cardTurma) cardTurma.style.display = mostraTurma ? 'block' : 'none';

    const tituloTurma = safeGet('declBuscaTurmaTitulo');
    const subTurma = safeGet('declBuscaTurmaSubtitulo');
    if (tituloTurma && subTurma) {
        if (tipo === 'responsavel') {
            tituloTurma.textContent = 'Buscar Aluno por Turma';
            subTurma.textContent = 'Selecione a turma e clique no aluno para preencher';
        } else {
            tituloTurma.textContent = 'Buscar por Turma';
            subTurma.textContent = 'Selecione uma turma e clique no aluno';
        }
    }

    renderizarFormularioDeclaracao();
}

function renderizarFormularioDeclaracao() {
    const modelo = MODELOS_DECLARACAO[tipoDeclaracaoAtual];
    const container = safeGet('declFormContainer');
    if (!container) return;

    const u = usuarioSelecionadoDeclaracao;
    const alunoResp = usuarioSelecionadoAlunoResp;

    const html = `
        <div class="decl-form-header">
            <div class="decl-form-icon" style="background:${modelo.cor};">
                <i class="fas ${modelo.icone}"></i>
            </div>
            <div>
                <h5>${escapeHTML(modelo.titulo)}</h5>
                <small>Preencha os campos abaixo. Campos marcados com * são obrigatórios.</small>
            </div>
        </div>

        <div class="row g-3">
            ${modelo.campos.map(campo => {
                let valorPreenchido = '';

                if (campo.autoFrom && u && u[campo.autoFrom]) {
                    valorPreenchido = u[campo.autoFrom];
                    if (campo.format === 'cpf') valorPreenchido = formatarCPF(valorPreenchido);
                }

                if (tipoDeclaracaoAtual === 'responsavel' && alunoResp) {
                    if (campo.id === 'nomeAluno') valorPreenchido = alunoResp.nome || '';
                    else if (campo.id === 'cpfAluno' && alunoResp.cpf) valorPreenchido = formatarCPF(alunoResp.cpf);
                    else if (campo.id === 'turmaAluno') valorPreenchido = alunoResp.turma || '';
                    else if (campo.id === 'cursoAluno') valorPreenchido = alunoResp.curso || '';
                }

                if (!valorPreenchido && campo.default) valorPreenchido = campo.default;
                if (campo.tipo === 'date' && !valorPreenchido) valorPreenchido = getDataLocalISO();

                let inputHtml = '';

                if (campo.tipo === 'textarea') {
                    inputHtml = `<textarea class="form-control secretaria-input" id="decl_${campo.id}" rows="3" placeholder="${escapeHTML(campo.placeholder || '')}">${escapeHTML(valorPreenchido)}</textarea>`;
                } else if (campo.tipo === 'select') {
                    const opcoes = campo.opcoesKey ? (opcoesDeclaracao[campo.opcoesKey] || []) : (campo.opcoes || []);
                    inputHtml = `<select class="form-select secretaria-select" id="decl_${campo.id}">
                        <option value="">Selecione...</option>
                        ${opcoes.map(op => `<option value="${escapeHTML(op)}" ${valorPreenchido === op ? 'selected' : ''}>${escapeHTML(op)}</option>`).join('')}
                    </select>`;
                } else if (campo.tipo === 'select-com-outro') {
                    const opcoes = opcoesDeclaracao[campo.opcoesKey] || [];
                    inputHtml = `
                        <select class="form-select secretaria-select" id="decl_${campo.id}"
                                onchange="onSelectComOutro('${campo.id}', this.value)">
                            <option value="">Selecione...</option>
                            ${opcoes.map(op => `<option value="${escapeHTML(op)}" ${valorPreenchido === op ? 'selected' : ''}>${escapeHTML(op)}</option>`).join('')}
                        </select>
                        <input type="text" class="form-control secretaria-input mt-2" id="decl_${campo.id}_outro"
                            placeholder="Descreva o ${campo.label.toLowerCase()}..."
                            style="display:none;" value="${escapeHTML(u && u[campo.id + 'Outros'] ? u[campo.id + 'Outros'] : '')}">`;
                } else if (campo.tipo === 'checkbox-group') {
                    const opcoes = opcoesDeclaracao[campo.opcoesKey] || ['1º Ano', '2º Ano', '3º Ano'];
                    inputHtml = `<div class="checkbox-group-anos">
                        ${opcoes.map(op => `
                            <label class="check-ano-item">
                                <input type="checkbox" value="${escapeHTML(op)}" class="check-ano-input" data-campo="${campo.id}">
                                <span>${escapeHTML(op)}</span>
                            </label>
                        `).join('')}
                    </div>
                    <input type="hidden" id="decl_${campo.id}" value="">`;
                } else if (campo.tipo === 'date') {
                    inputHtml = `<input type="date" class="form-control secretaria-input" id="decl_${campo.id}" value="${escapeHTML(valorPreenchido)}">`;
                } else {
                    inputHtml = `<input type="${campo.tipo}" class="form-control secretaria-input" id="decl_${campo.id}"
                        placeholder="${escapeHTML(campo.placeholder || '')}" value="${escapeHTML(valorPreenchido)}">`;
                }

                const colClass = (campo.tipo === 'textarea' || campo.tipo === 'checkbox-group') ? 'col-12' : 'col-md-6';

                return `
                    <div class="${colClass}">
                        <label class="form-label">
                            ${escapeHTML(campo.label)}
                            ${campo.required ? '<span class="text-danger">*</span>' : ''}
                        </label>
                        ${inputHtml}
                    </div>`;
            }).join('')}
        </div>
    `;

    container.innerHTML = html;

    container.querySelectorAll('.check-ano-input').forEach(chk => {
        chk.addEventListener('change', atualizarAnosCursados);
    });
}

function atualizarAnosCursados() {
    const selecionados = Array.from(document.querySelectorAll('.check-ano-input:checked'))
        .map(c => c.value)
        .sort((a, b) => a.localeCompare(b));
    const hidden = safeGet('decl_anosCursados');
    if (hidden) hidden.value = selecionados.join(', ');
}

function onSelectComOutro(campoId, valor) {
    const inputOutro = safeGet(`decl_${campoId}_outro`);
    if (!inputOutro) return;
    if (valor === 'Outro') {
        inputOutro.style.display = 'block';
        inputOutro.focus();
    } else {
        inputOutro.style.display = 'none';
        inputOutro.value = '';
    }
}

async function buscarUsuarioDeclaracao(termo) {
    const listEl = safeGet('declAutocompleteList');
    if (!listEl) return;

    try {
        const modelo = MODELOS_DECLARACAO[tipoDeclaracaoAtual];
        const params = new URLSearchParams({ termo });
        if (modelo.buscaRole) params.append('role', modelo.buscaRole);

        const response = await fetch(`/api/secretaria/declaracoes/buscar-usuario?${params.toString()}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        // a resposta de um texto antigo não substitui a do mais novo
        if (termo !== safeGet('declBuscaUsuario')?.value.trim() && safeGet('declBuscaUsuario')) return;

        if (!data.success || !Array.isArray(data.usuarios) || data.usuarios.length === 0) {
            listEl.innerHTML = '<div style="padding:15px;text-align:center;color:#6b7280;">Nenhum usuário encontrado</div>';
            listEl.style.display = 'block';
            return;
        }

        listEl.innerHTML = data.usuarios.map((u, i) => {
            const partes = [];
            if (u.matricula) partes.push(`Mat: ${u.matricula}`);
            if (u.turma) partes.push(u.turma);
            if (u.curso) partes.push(u.curso);
            if (u.departamento) partes.push(u.departamento);
            return `<div class="autocomplete-item" data-index="${i}" style="padding:10px 14px;border-bottom:1px solid #f3f4f6;cursor:pointer;">
                <div style="font-weight:600;font-size:0.9rem;color:#1f2937;">${destacarTermo(u.nome, termo)}</div>
                <div style="font-size:0.78rem;color:#6b7280;margin-top:2px;">
                    ${escapeHTML(partes.join(' • ') || 'Sem informações')}
                </div></div>`;
        }).join('');

        listEl.querySelectorAll('.autocomplete-item').forEach((item) => {
            item.addEventListener('click', () => {
                const idx = parseInt(item.getAttribute('data-index'));
                selecionarUsuarioDeclaracao(data.usuarios[idx]);
                listEl.style.display = 'none';
            });
        });
        listEl.style.display = 'block';
    } catch (error) {
        listEl.innerHTML = '<div style="padding:15px;text-align:center;color:#ef4444;">Erro ao buscar</div>';
        listEl.style.display = 'block';
    }
}

async function carregarAlunosDeclaracaoPorTurma() {
    const turma = safeGet('declFiltroTurma')?.value;
    const container = safeGet('declListaAlunosTurma');
    if (!container) return;

    if (!turma) { container.innerHTML = ''; return; }

    container.innerHTML = `<div class="text-center py-3"><div class="loading-spinner"></div><p>Carregando alunos...</p></div>`;

    try {
        const response = await fetch(`/api/secretaria/declaracoes/alunos-por-turma?turma=${encodeURIComponent(turma)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        if (safeGet('declFiltroTurma')?.value !== turma) return;

        if (data.success && Array.isArray(data.alunos)) {
            alunosDeclaracaoPorTurma = data.alunos;
            filtrarAlunosDeclaracaoTurma();
        } else {
            container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-user-slash"></i><p>Nenhum aluno encontrado</p></div>`;
        }
    } catch (error) {
        container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-exclamation-triangle"></i><p>Erro ao carregar</p></div>`;
    }
}

function filtrarAlunosDeclaracaoTurma() {
    const busca = (safeGet('declFiltroNomeTurma')?.value || '').toLowerCase();
    const container = safeGet('declListaAlunosTurma');
    if (!container) return;

    let filtrados = alunosDeclaracaoPorTurma;
    if (busca) filtrados = filtrados.filter(a => (a.nome || '').toLowerCase().includes(busca));
    filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));

    if (filtrados.length === 0) {
        container.innerHTML = `<div class="empty-state-mini"><i class="fas fa-user-slash"></i><p>Nenhum aluno encontrado</p></div>`;
        return;
    }

    let html = '<div class="lista-alunos-grid">';
    filtrados.forEach(aluno => {
        html += `<div class="aluno-item" data-aluno-id="${aluno.id}">
            <div class="aluno-item-avatar"><img src="${aluno.fotoPerfil || gerarAvatarSVG(aluno.nome)}" alt=""></div>
            <div class="aluno-item-info">
                <strong>${escapeHTML(aluno.nome)}</strong>
                <small>${escapeHTML(aluno.matricula || 'Sem matrícula')}${aluno.cpf ? ' • CPF: ' + formatarCPF(aluno.cpf) : ''}</small>
            </div>
            <i class="fas fa-chevron-right aluno-item-arrow"></i>
        </div>`;
    });
    html += '</div>';
    container.innerHTML = html;

    container.querySelectorAll('.aluno-item').forEach(item => {
        item.addEventListener('click', () => {
            const id = item.getAttribute('data-aluno-id');
            const aluno = filtrados.find(a => a.id === id);
            if (aluno) selecionarUsuarioDeclaracao(aluno);
        });
    });
}

function selecionarUsuarioDeclaracao(usuario) {
    if (tipoDeclaracaoAtual === 'responsavel') {
        usuarioSelecionadoAlunoResp = usuario;
        const inputResp = safeGet('declBuscaUsuario');
        if (inputResp && inputResp.value === usuario.nome) inputResp.value = '';
    } else {
        usuarioSelecionadoDeclaracao = usuario;
        const input = safeGet('declBuscaUsuario');
        if (input) input.value = usuario.nome;
    }
    renderizarFormularioDeclaracao();
    notificar(`✅ Dados de ${usuario.nome} carregados`, 'success', 2000);
}

function selecionarAlunoResponsavel(aluno) {
    usuarioSelecionadoAlunoResp = aluno;
    renderizarFormularioDeclaracao();
    notificar(`✅ Aluno ${aluno.nome} vinculado`, 'success', 2000);
}

function limparFormularioDeclaracao() {
    usuarioSelecionadoDeclaracao = null;
    usuarioSelecionadoAlunoResp = null;
    alunosDeclaracaoPorTurma = [];

    const inputResp = safeGet('declBuscaUsuario');
    if (inputResp) inputResp.value = '';
    const listaResp = safeGet('declAutocompleteList');
    if (listaResp) listaResp.style.display = 'none';

    const selectTurma = safeGet('declFiltroTurma');
    if (selectTurma) selectTurma.value = '';
    const inputNomeTurma = safeGet('declFiltroNomeTurma');
    if (inputNomeTurma) inputNomeTurma.value = '';
    const listaAlunosTurma = safeGet('declListaAlunosTurma');
    if (listaAlunosTurma) listaAlunosTurma.innerHTML = '';

    renderizarFormularioDeclaracao();
    notificar('Formulário limpo', 'info', 1500);
}

function coletarDadosDeclaracao() {
    const modelo = MODELOS_DECLARACAO[tipoDeclaracaoAtual];
    const dados = {};

    modelo.campos.forEach(campo => {
        const el = safeGet(`decl_${campo.id}`);
        if (!el) return;

        if (campo.tipo === 'select-com-outro') {
            const valorSelect = el.value.trim();
            if (valorSelect === 'Outro') {
                const inputOutro = safeGet(`decl_${campo.id}_outro`);
                dados[campo.id] = 'Outro';
                dados[campo.id + 'Outros'] = inputOutro ? inputOutro.value.trim() : '';
            } else {
                dados[campo.id] = valorSelect;
                dados[campo.id + 'Outros'] = '';
            }
        } else {
            dados[campo.id] = el.value.trim();
        }
    });

    if (!dados.dataEmissao) dados.dataEmissao = getDataLocalISO();
    if (!dados.cidade) dados.cidade = 'São Luís';

    return dados;
}

function validarDeclaracao(dados) {
    const modelo = MODELOS_DECLARACAO[tipoDeclaracaoAtual];
    const faltando = [];
    modelo.campos.forEach(campo => {
        if (campo.required && (!dados[campo.id] || !dados[campo.id].trim())) {
            faltando.push(campo.label);
        }
        if (campo.tipo === 'select-com-outro' && dados[campo.id] === 'Outro' && (!dados[campo.id + 'Outros'] || !dados[campo.id + 'Outros'].trim())) {
            faltando.push(campo.label + ' (descreva em Outro)');
        }
    });
    if (faltando.length > 0) {
        notificar(`Preencha: ${faltando.join(', ')}`, 'warning', 4000);
        return false;
    }
    return true;
}

async function emitirDeclaracao(modo) {
    const dados = coletarDadosDeclaracao();
    if (!validarDeclaracao(dados)) return;
    const documento = window.prepararDocumento();

    if (modo === 'preview') {
        const html = gerarHTMLDeclaracao(tipoDeclaracaoAtual, dados);
        if (!documento.mostrar(html, 'declaracao', { imprimir: true })) notificar('⚠️ O navegador bloqueou a janela. Libere os pop-ups deste site e tente de novo.', 'warning', 6000);
        return;
    }

    let salva = false;
    try {
        const response = await fetch('/api/secretaria/declaracoes', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tipo: tipoDeclaracaoAtual,
                usuarioId: usuarioSelecionadoDeclaracao?.id || usuarioSelecionadoAlunoResp?.id || null,
                dados
            })
        });
        const data = await response.json();
        if (!data.success) { documento.cancelar(); notificar('Erro ao salvar: ' + (data.error || ''), 'error'); return; }

        salva = true;
        notificar('✅ Declaração salva!', 'success');
        const html = gerarHTMLDeclaracao(tipoDeclaracaoAtual, dados);
        const mostrou = documento.mostrar(html, 'declaracao', { imprimir: true, depois: () => marcarDeclaracaoComoImpressa(data.declaracao.id) });
        if (!mostrou) notificar('⚠️ Declaração salva, mas a janela não abriu. Reimprima pelo histórico, sem emitir de novo.', 'warning', 8000);
    } catch (error) {
        documento.cancelar();
        notificar(salva ? '⚠️ Declaração salva. Reimprima pelo histórico, sem emitir de novo.' : 'Erro ao emitir declaração', salva ? 'warning' : 'error');
    }
}

async function marcarDeclaracaoComoImpressa(id) {
    if (!id) return;
    try {
        await fetch(`/api/secretaria/declaracoes/${id}/impresso`, {
            method: 'PUT', headers: { 'Authorization': `Bearer ${token}` }
        });
    } catch (error) { /* silencioso */ }
}

function gerarHTMLDeclaracao(tipo, dados) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_secretaria.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    const modelo = MODELOS_DECLARACAO[tipo];

    const dataEmissaoExtenso = formatarDataEmissaoExtenso(dados.dataEmissao)
        || new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

    let corpoDeclaracao = '';

    if (tipo === 'aluno') {
        let cursoLimpo = '';
        if (dados.curso && dados.curso.trim()) {
            const cursoRaw = dados.curso.trim();
            const prefixoRegex = /^t[ée]cnico\s+(em\s+)?/i;
            cursoLimpo = cursoRaw.replace(prefixoRegex, '').trim();
            cursoLimpo = cursoLimpo
                .toLowerCase()
                .split(/\s+/)
                .map(p => p.charAt(0).toUpperCase() + p.slice(1))
                .join(' ');
        }

        const cursoTexto = cursoLimpo
            ? `, no Curso Técnico em ${escapeHTML(cursoLimpo)}`
            : '';

        corpoDeclaracao = `
            <p class="texto-declaracao">
                DECLARAMOS PARA OS DEVIDOS FINS, que o (a) aluno (a)
                <strong>${escapeHTML(dados.nome)}</strong>
                ${dados.cpf ? `portador (a) do CPF: <strong>${escapeHTML(dados.cpf)}</strong>` : ''}
                CONCLUIU neste Instituto Estadual de Educação, Ciência e Tecnologia do Maranhão -
                IEMA Pleno São Luís Centro, INEP: 21275548,
                <strong>${escapeHTML(dados.anosCursados)}</strong>${cursoTexto}, integrado de tempo integral,
                obtendo aprovação no ano letivo de <strong>${escapeHTML(dados.anoConclusao)}</strong>.
            </p>`;
    } else if (tipo === 'responsavel') {
        const motivoFinal = (dados.motivoDeclaracao === 'Outro' && dados.motivoDeclaracaoOutros)
            ? dados.motivoDeclaracaoOutros
            : dados.motivoDeclaracao;
        corpoDeclaracao = `
            <p class="texto-declaracao">
                DECLARAMOS PARA OS DEVIDOS FINS, que o (a) responsável
                <strong>${escapeHTML(dados.nome)}</strong>
                ${dados.cpf ? `, CPF: <strong>${escapeHTML(dados.cpf)}</strong>,` : ''}
                ${dados.parentesco ? ` na qualidade de <strong>${escapeHTML(dados.parentesco)}</strong>` : ''}
                do (a) aluno (a) <strong>${escapeHTML(dados.nomeAluno)}</strong>
                ${dados.cpfAluno ? `, CPF: <strong>${escapeHTML(dados.cpfAluno)}</strong>,` : ''}
                ${dados.turmaAluno ? ` matriculado (a) na turma <strong>${escapeHTML(dados.turmaAluno)}</strong>` : ''}
                ${dados.cursoAluno ? ` do curso <strong>${escapeHTML(dados.cursoAluno)}</strong>` : ''}
                encontra-se regularmente matriculado (a) e frequentando esta Unidade de Ensino
                Médio e Técnico de tempo integral.
                ${motivoFinal ? `<br><br><strong>Motivo da declaração:</strong> ${escapeHTML(motivoFinal)}.` : ''}
                ${dados.textoAdicional ? `<br><br>${escapeHTML(dados.textoAdicional).replace(/\n/g, '<br>')}` : ''}
            </p>`;
    } else if (tipo === 'professor_bolsista') {
        const cargoFinal = (dados.cargo === 'Outro' && dados.cargoOutros) ? dados.cargoOutros : dados.cargo;
        const funcaoFinal = (dados.funcao === 'Outro' && dados.funcaoOutros) ? dados.funcaoOutros : dados.funcao;
        const cargaFinal = (dados.cargaHoraria === 'Outro' && dados.cargaHorariaOutros) ? dados.cargaHorariaOutros : dados.cargaHoraria;
        const dataInicioExtenso = formatarDataEmissaoExtenso(dados.dataInicio);

        corpoDeclaracao = `
            <p class="texto-declaracao">
                Declaramos para os devidos fins que o servidor
                <strong>${escapeHTML(dados.nome)}</strong>,
                ${dados.matricula ? `Matrícula: <strong>${escapeHTML(dados.matricula)}</strong>,` : ''}
                ${cargoFinal ? `ocupante do cargo de <strong>${escapeHTML(cargoFinal)}</strong>,` : ''}
                ${dados.cpf ? `inscrito no CPF Nº: <strong>${escapeHTML(dados.cpf)}</strong>` : ''}
                ${dados.rg ? ` e RG: Nº <strong>${escapeHTML(dados.rg)}</strong>` : ''}
                ${funcaoFinal ? `, ${escapeHTML(funcaoFinal)}` : ''}
                ${dados.disciplina ? ` da disciplina de <strong>${escapeHTML(dados.disciplina)}</strong>` : ''}
                ${cargaFinal ? `, com carga horária de <strong>${escapeHTML(cargaFinal)}</strong>` : ''}
                , lotado nesta Unidade de Ensino Médio e Técnico de tempo integral
                IEMA PLENO SÃO LUÍS CENTRO, estando em pleno exercício de suas atividades funcionais,
                tendo iniciado as suas atividades
                <strong>${escapeHTML(dataInicioExtenso || 'em data a informar')}</strong> até os dias atuais.
            </p>`;
    }

    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>${escapeHTML(modelo.titulo)} - ${escapeHTML(dados.nome)}</title>
        <style>
            @page { size: A4 portrait; margin: 12mm 14mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; line-height: 1.5; color: #000; }

            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 6px; margin-bottom: 12px; }
            .header img { max-width: 100%; max-height: 16mm; object-fit: contain; display: block; margin: 0 auto 3px; }
            .header h1 { font-size: 11pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8.5pt; margin: 1px 0 0; }

            .titulo { text-align: center; font-size: 13pt; font-weight: bold; background: #d1fae5; padding: 6px 10px; border: 1.5px solid #000; margin: 12px 0 20px; text-transform: uppercase; }

            .texto-declaracao { font-size: 11.5pt; line-height: 1.8; text-align: justify; text-indent: 40px; margin: 20px 0 30px; }
            .texto-declaracao strong { text-transform: uppercase; font-weight: bold; }

            .local-data { text-align: right; margin-top: 30px; margin-bottom: 30px; font-size: 11pt; }

            .assinaturas {
                display: flex;
                justify-content: center;
                margin-top: 40px;
            }
            .assinatura {
                flex: 0 0 75%;
                text-align: center;
            }
            .carimbo-assinatura {
                display: block;
                margin: 0 auto;
                max-height: 22mm;
                max-width: 60mm;
                object-fit: contain;
            }
            .linha-assinatura {
                width: 100%;
                border-top: 1.5px solid #000;
                margin-top: 4px;
            }
            .assinatura-linha {
                margin-top: 8px;
                font-size: 11pt;
                font-weight: bold;
                text-transform: uppercase;
                letter-spacing: 0.5px;
            }
            .assinatura-sub {
                font-size: 9pt;
                color: #444;
                margin-top: 2px;
            }

            .footer { text-align: center; margin-top: 30px; padding-top: 4px; border-top: 1px solid #ccc; font-size: 7.5pt; color: #666; }
            .footer p { margin: 1px 0; }

            .btn-print {
                display: block; margin: 15px auto; padding: 10px 24px;
                background: #10b981; color: white; border: none; border-radius: 6px;
                font-weight: bold; cursor: pointer; font-family: Arial; font-size: 13px;
            }
            .btn-print:hover { background: #059669; }
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>

        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>Instituto Estadual de Educação, Ciência e Tecnologia do Maranhão</h1>
            <p>IEMA Pleno São Luís Centro — INEP: 21275548</p>
        </div>

        <div class="titulo">${escapeHTML(modelo.titulo)}</div>

        ${corpoDeclaracao}

        <div class="local-data">
            ${escapeHTML(dados.cidade || 'São Luís')} – MA, ${escapeHTML(dataEmissaoExtenso)}.
        </div>

        <div class="assinaturas">
            <div class="assinatura">
                <img class="carimbo-assinatura" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                <div class="linha-assinatura"></div>
                <div class="assinatura-linha">SECRETARIA</div>
                <div class="assinatura-sub">IEMA Pleno São Luís Centro</div>
            </div>
        </div>

        <div class="footer">
            <p>Documento emitido em <strong>${dataGeracao}</strong> — EducaPleno — Secretaria</p>
        </div>
    </body>
    </html>`;
}

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const emAndamento = {};
    const ultimoPedido = {};

    // chamada repetida não faz nova requisição: recebe a mesma promessa da que está em andamento
    function travar(nome, original, { esperaMinima = 0, chave = () => nome, exportar = [], temDados } = {}) {
        return function (...args) {
            const id = chave(...args);
            if (emAndamento[id]) return emAndamento[id];

            const botao = window.event?.target?.closest?.('button');
            const usarBotao = botao && (botao.getAttribute('onclick') || '').includes(nome + '(');
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                // botões só com ícone continuam do mesmo tamanho
                botao.innerHTML = botao.textContent.trim()
                    ? '<i class="fas fa-spinner fa-spin"></i> Aguarde...'
                    : '<i class="fas fa-spinner fa-spin"></i>';
            }

            // durante a busca, CSV e PDF ficam desativados
            const botoesExportar = exportar.map(i => document.getElementById(i)).filter(Boolean);
            botoesExportar.forEach(b => { b.disabled = true; });

            let resultado;
            try {
                // chama a ação na hora, para o navegador não bloquear a janela de impressão
                resultado = original.apply(this, args);
            } catch (erro) {
                resultado = Promise.reject(erro);
            }

            const promessa = Promise.all([resultado, new Promise(resolve => setTimeout(resolve, esperaMinima))])
                .then(([valor]) => valor)
                .finally(() => {
                    delete emAndamento[id];
                    if (usarBotao) {
                        botao.innerHTML = conteudo;
                        botao.disabled = false;
                    }
                    botoesExportar.forEach(b => { b.disabled = !temDados(); });
                });
            emAndamento[id] = promessa;
            return promessa;
        };
    }

    emitirDeclaracao = travar('emitirDeclaracao', emitirDeclaracao, { esperaMinima: 3000 });
    carregarOpcoesDeclaracao = travar('carregarOpcoesDeclaracao', carregarOpcoesDeclaracao);
    // buscas: mudar o texto ou a turma continua buscando
    buscarUsuarioDeclaracao = travar('buscarUsuarioDeclaracao', buscarUsuarioDeclaracao,
        { chave: (termo) => (ultimoPedido.usuario = JSON.stringify(['usuario', tipoDeclaracaoAtual, termo])) });
    carregarAlunosDeclaracaoPorTurma = travar('carregarAlunosDeclaracaoPorTurma', carregarAlunosDeclaracaoPorTurma,
        { chave: () => `turma-${safeGet('declFiltroTurma')?.value}` });
})();