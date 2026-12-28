// frontend/js/professor/resultados.js (com suporte a discursivas)

// ============================================
// RESULTADOS GERAIS
// ============================================
let resultadosGerais = {
    turmas: [],
    alunos: [],
    disciplinas: []
};

window.mostrarTabResultados = function(tabId) {
    document.querySelectorAll('.tab-interna').forEach(tab => {
        tab.classList.remove('active');
    });
    
    event.currentTarget.classList.add('active');
    
    document.querySelectorAll('.conteudo-resultados').forEach(content => {
        content.style.display = 'none';
    });
    
    document.getElementById(`conteudo-${tabId}`).style.display = 'block';
};

// ============================================
// HELPERS DISCURSIVAS
// ============================================
function _resTemDiscursivas(resultado) {
    return !!(resultado && (
        resultado.temDiscursivas === true ||
        (resultado.discursivasTotal || 0) > 0
    ));
}

function _resDiscursivasPendentes(resultado) {
    if (!_resTemDiscursivas(resultado)) return 0;
    const total = resultado.discursivasTotal || 0;
    const corrigidas = resultado.discursivasCorrigidas || 0;
    return Math.max(0, total - corrigidas);
}

function _resAguardandoCorrecao(resultado) {
    return resultado && (
        resultado.status === 'aguardando_correcao' ||
        (_resTemDiscursivas(resultado) && _resDiscursivasPendentes(resultado) > 0)
    );
}

// Nota efetiva: usa nota (já calculada pelo backend) quando liberada,
// caso contrário usa notaAutomatica + notaDiscursivas se disponível.
function _resNotaEfetiva(resultado) {
    if (!resultado) return null;
    if (resultado.nota !== undefined && resultado.nota !== null) return Number(resultado.nota);
    const auto = Number(resultado.notaAutomatica || 0);
    const disc = Number(resultado.notaDiscursivas || 0);
    if (auto || disc) return Math.min(10, auto + disc);
    return null;
}

// ============================================
// CARREGAR RESULTADOS
// ============================================
async function carregarResultadosGerais() {
    try {
        const token = localStorage.getItem('auth_token');
        
        console.log('📊 Carregando resultados gerais...');
        
        const containerTurmas = document.getElementById('listaTurmasResultados');
        const containerAlunos = document.getElementById('listaAlunosResultados');
        const containerDisciplinas = document.getElementById('listaDisciplinasResultados');
        
        if (!containerTurmas || !containerAlunos || !containerDisciplinas) {
            console.warn('⚠️ Containers de resultados não encontrados no DOM');
            return;
        }
        
        const loadingHTML = (msg) => `
            <div style="text-align: center; padding: 40px;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: #4f46e5; margin-bottom: 15px;"></i>
                <p style="color: #6b7280;">${msg}</p>
            </div>
        `;
        
        containerTurmas.innerHTML = loadingHTML('Carregando resultados por turma...');
        containerAlunos.innerHTML = loadingHTML('Carregando resultados por aluno...');
        containerDisciplinas.innerHTML = loadingHTML('Carregando resultados por disciplina...');
        
        const response = await fetch('/api/professor/resultados', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) {
            throw new Error(`Erro ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log('📥 Dados recebidos:', data);
        
        if (data.success) {
            atualizarEstatisticasGerais(data.estatisticas || {});
            
            const resultados = data.resultados || [];
            
            window.resultadosGerais = {
                turmas: processarResultadosPorTurma(resultados),
                alunos: processarResultadosPorAluno(resultados),
                disciplinas: processarResultadosPorDisciplina(resultados)
            };
            
            console.log('✅ Dados armazenados globalmente:', window.resultadosGerais);
            
            atualizarListaTurmasResultados(window.resultadosGerais.turmas);
            atualizarListaAlunosResultados(window.resultadosGerais.alunos);
            atualizarListaDisciplinasResultados(window.resultadosGerais.disciplinas);
            
            preencherFiltros(window.resultadosGerais.turmas, window.resultadosGerais.disciplinas);
            configurarFiltrosResultados();
            
            console.log('✅ Resultados carregados com sucesso');
        } else {
            throw new Error(data.error || 'Erro ao carregar resultados');
        }
        
    } catch (error) {
        console.error('❌ Erro ao carregar resultados gerais:', error);
        
        const containers = ['listaTurmasResultados', 'listaAlunosResultados', 'listaDisciplinasResultados'];
        
        containers.forEach(containerId => {
            const container = document.getElementById(containerId);
            if (container) {
                container.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-exclamation-triangle" style="font-size: 3rem; margin-bottom: 15px; color: #ef4444;"></i>
                        <h3 style="color: #7f1d1d;">Erro ao carregar dados</h3>
                        <p style="color: #6b7280;">${error.message}</p>
                        <button onclick="carregarResultadosGerais()" style="
                            margin-top: 15px;
                            padding: 10px 20px;
                            background: #4f46e5;
                            color: white;
                            border: none;
                            border-radius: 6px;
                            cursor: pointer;
                            font-weight: 600;
                        ">
                            <i class="fas fa-redo"></i> Tentar novamente
                        </button>
                    </div>
                `;
            }
        });
    }
}

// ============================================
// AGRUPAMENTO POR TURMA
// ============================================
function processarResultadosPorTurma(resultados) {
    const turmasMap = new Map();
    
    resultados.forEach(resultado => {
        const turmaId = resultado.turmaId || 'sem-turma';
        const turmaNome = resultado.turmaNome || 'Turma sem nome';
        const turmaDisciplina = resultado.turmaDisciplina || 'Geral';
        const periodoProva = resultado.periodo || '1';
        
        if (!turmasMap.has(turmaId)) {
            turmasMap.set(turmaId, {
                id: turmaId,
                nome: turmaNome,
                disciplina: turmaDisciplina,
                periodo: periodoProva,
                alunos: new Set(),
                provas: new Set(),
                notas: [],
                acertos: 0,
                totalQuestoes: 0,
                provasComDiscursivas: new Set(),
                discursivasTotal: 0,
                discursivasCorrigidas: 0,
                totalAguardandoCorrecao: 0
            });
        }
        
        const turma = turmasMap.get(turmaId);
        
        if (resultado.alunoId) turma.alunos.add(resultado.alunoId);
        if (resultado.provaId) turma.provas.add(resultado.provaId);
        
        if (_resTemDiscursivas(resultado)) {
            if (resultado.provaId) turma.provasComDiscursivas.add(resultado.provaId);
            turma.discursivasTotal += resultado.discursivasTotal || 0;
            turma.discursivasCorrigidas += resultado.discursivasCorrigidas || 0;
        }
        
        if (_resAguardandoCorrecao(resultado)) {
            turma.totalAguardandoCorrecao++;
        }
        
        const nota = _resNotaEfetiva(resultado);
        if (nota !== null) {
            turma.notas.push(nota);
            turma.acertos += resultado.acertos || 0;
            turma.totalQuestoes += resultado.total || 0;
        }
    });
    
    return Array.from(turmasMap.values()).map(turma => ({
        ...turma,
        totalAlunos: turma.alunos.size,
        totalProvas: turma.provas.size,
        totalProvasComDiscursivas: turma.provasComDiscursivas.size,
        mediaNotas: turma.notas.length > 0
            ? parseFloat((turma.notas.reduce((a, b) => a + b, 0) / turma.notas.length).toFixed(1))
            : 0,
        taxaAcerto: turma.totalQuestoes > 0
            ? parseFloat(((turma.acertos / turma.totalQuestoes) * 100).toFixed(1))
            : 0
    }));
}

// ============================================
// BUSCAR NOTAS ALUNOS (endpoint dedicado)
// ============================================
async function buscarNotasAlunos(filtros) {
    try {
        console.log('🔍 Buscando notas dos alunos com filtros:', filtros);
        
        const token = localStorage.getItem('auth_token');
        let url = '/api/professor/resultados/notas-alunos';
        
        const params = new URLSearchParams();
        if (filtros.turma) params.append('turmaId', filtros.turma);
        if (filtros.disciplina) params.append('disciplina', filtros.disciplina);
        if (filtros.periodo) params.append('periodo', filtros.periodo);
        if (filtros.status) params.append('status', filtros.status);
        
        if (params.toString()) url += '?' + params.toString();
        
        console.log('📡 URL da requisição:', url);
        
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) throw new Error(`Erro ${response.status}: ${response.statusText}`);
        
        const data = await response.json();
        
        if (data.success) {
            console.log(`✅ ${data.resultados.length} resultados encontrados`);
            return data.resultados;
        } else {
            throw new Error(data.error || 'Erro ao buscar notas');
        }
    } catch (error) {
        console.error('❌ Erro ao buscar notas:', error);
        mostrarAlerta('mostrarAlertaGeralResultados', `❌ Erro ao carregar notas: ${error.message}`, 'error');
        return [];
    }
}

// ============================================
// AGRUPAMENTO POR ALUNO
// ============================================
// Selo com as interrupções da prova (queda, desligamento ou troca de aparelho)
function seloInterrupcoes(lista) {
    if (!lista || !lista.length) return '';
    const nomes = { rosto_ausente: 'rosto ausente', mais_de_uma_pessoa: 'mais de uma pessoa', outra_pessoa: 'possível outra pessoa', desvio_olhar: 'desvio do olhar', camera_indisponivel: 'câmera indisponível', sem_camera: 'fez a prova sem câmera' };
    const linha = (i) => {
        const texto = i.camera
            ? (nomes[i.camera] || 'alerta da câmera') + (i.segundos ? ` por ${i.segundos}s` : '')
            : `${Math.ceil((i.segundos || 0) / 60)} min sem sinal${i.trocouAparelho ? ', <b>trocou de aparelho</b>' : ''}`;
        return `<div>${new Date(i.em).toLocaleString('pt-BR')}: ${texto}${i.prova ? ' (' + String(i.prova).replace(/</g, '&lt;') + ')' : ''}</div>`;
    };
    const bloco = (itens, titulo) => itens.length
        ? `<details style="font-size:0.75rem;font-weight:normal;color:#92400e"><summary>${titulo}</summary>${itens.map(linha).join('')}</details>` : '';
    const quedas = lista.filter(i => !i.camera);
    const camera = lista.filter(i => i.camera);
    // Destaque para o professor conferir (não altera nota nem cancela). Calculado por prova.
    const porProva = {};
    camera.filter(i => i.camera === 'desvio_olhar').forEach(i => {
        const t = porProva[i.prova || ''] ||= { vezes: 0, segundos: 0 };
        t.vezes++;
        t.segundos += i.segundos || 0;
    });
    const revisar = Object.values(porProva).some(t => t.vezes > 10 || t.segundos > 60)
        ? '<div style="font-size:0.75rem;font-weight:bold;color:#b91c1c">🔎 Revisar: muitos desvios do olhar</div>' : '';
    return revisar + bloco(quedas, `⚠️ ${quedas.length} interrupção(ões)`) + bloco(camera, `📷 ${camera.filter(i => i.camera === 'desvio_olhar').length} desvio(s) do olhar, ${camera.filter(i => i.camera !== 'desvio_olhar').length} outro(s) alerta(s)`);
}

function processarResultadosPorAluno(resultados) {
    const alunosMap = new Map();
    
    resultados.forEach(resultado => {
        const alunoId = resultado.alunoId || resultado.userId;
        if (!alunoId) return;

        const periodoProva = resultado.periodo || '1';
        
        if (!alunosMap.has(alunoId)) {
            alunosMap.set(alunoId, {
                id: alunoId,
                nome: resultado.alunoNome || 'Aluno',
                matricula: resultado.alunoMatricula || '',
                email: resultado.alunoEmail || '',
                periodo: periodoProva,
                turmas: new Set(),
                provas: new Set(),
                notas: [],
                acertos: 0,
                totalQuestoes: 0,
                provasComDiscursivas: new Set(),
                discursivasTotal: 0,
                discursivasCorrigidas: 0,
                totalAguardandoCorrecao: 0,
                interrupcoes: []
            });
        }
        
        const aluno = alunosMap.get(alunoId);
        (resultado.interrupcoes || []).forEach(i => aluno.interrupcoes.push({ ...i, prova: resultado.provaTitulo }));
        
        if (resultado.turmaNome) aluno.turmas.add(resultado.turmaNome);
        if (resultado.provaId) aluno.provas.add(resultado.provaId);
        
        if (_resTemDiscursivas(resultado)) {
            if (resultado.provaId) aluno.provasComDiscursivas.add(resultado.provaId);
            aluno.discursivasTotal += resultado.discursivasTotal || 0;
            aluno.discursivasCorrigidas += resultado.discursivasCorrigidas || 0;
        }
        
        if (_resAguardandoCorrecao(resultado)) {
            aluno.totalAguardandoCorrecao++;
        }
        
        const nota = _resNotaEfetiva(resultado);
        if (nota !== null) {
            aluno.notas.push(nota);
            aluno.acertos += resultado.acertos || 0;
            aluno.totalQuestoes += resultado.total || 0;
        }
    });
    
    return Array.from(alunosMap.values()).map(aluno => ({
        ...aluno,
        totalTurmas: aluno.turmas.size,
        totalProvas: aluno.provas.size,
        totalProvasComDiscursivas: aluno.provasComDiscursivas.size,
        mediaNotas: aluno.notas.length > 0
            ? parseFloat((aluno.notas.reduce((a, b) => a + b, 0) / aluno.notas.length).toFixed(1))
            : 0,
        taxaAcerto: aluno.totalQuestoes > 0
            ? parseFloat(((aluno.acertos / aluno.totalQuestoes) * 100).toFixed(1))
            : 0
    })).sort((a, b) => b.mediaNotas - a.mediaNotas);
}

// ============================================
// AGRUPAMENTO POR DISCIPLINA
// ============================================
function processarResultadosPorDisciplina(resultados) {
    const disciplinasMap = new Map();
    
    resultados.forEach(resultado => {
        const disciplina = resultado.disciplina || resultado.turmaDisciplina || 'Geral';
        const periodoProva = resultado.periodo || '1';
        
        if (!disciplinasMap.has(disciplina)) {
            disciplinasMap.set(disciplina, {
                nome: disciplina,
                periodo: periodoProva,
                turmas: new Set(),
                alunos: new Set(),
                provas: new Set(),
                notas: [],
                acertos: 0,
                totalQuestoes: 0,
                provasComDiscursivas: new Set(),
                discursivasTotal: 0,
                discursivasCorrigidas: 0,
                totalAguardandoCorrecao: 0
            });
        }
        
        const disc = disciplinasMap.get(disciplina);
        
        if (resultado.turmaNome) disc.turmas.add(resultado.turmaNome);
        if (resultado.alunoId) disc.alunos.add(resultado.alunoId);
        if (resultado.provaId) disc.provas.add(resultado.provaId);
        
        if (_resTemDiscursivas(resultado)) {
            if (resultado.provaId) disc.provasComDiscursivas.add(resultado.provaId);
            disc.discursivasTotal += resultado.discursivasTotal || 0;
            disc.discursivasCorrigidas += resultado.discursivasCorrigidas || 0;
        }
        
        if (_resAguardandoCorrecao(resultado)) {
            disc.totalAguardandoCorrecao++;
        }
        
        const nota = _resNotaEfetiva(resultado);
        if (nota !== null) {
            disc.notas.push(nota);
            disc.acertos += resultado.acertos || 0;
            disc.totalQuestoes += resultado.total || 0;
        }
    });
    
    return Array.from(disciplinasMap.values()).map(disc => ({
        ...disc,
        totalTurmas: disc.turmas.size,
        totalAlunos: disc.alunos.size,
        totalProvas: disc.provas.size,
        totalProvasComDiscursivas: disc.provasComDiscursivas.size,
        mediaNotas: disc.notas.length > 0
            ? parseFloat((disc.notas.reduce((a, b) => a + b, 0) / disc.notas.length).toFixed(1))
            : 0,
        taxaAcerto: disc.totalQuestoes > 0
            ? parseFloat(((disc.acertos / disc.totalQuestoes) * 100).toFixed(1))
            : 0
    })).sort((a, b) => b.mediaNotas - a.mediaNotas);
}

// ============================================
// ESTATÍSTICAS GERAIS
// ============================================
function atualizarEstatisticasGerais(estatisticas) {
    const totalAlunos = document.getElementById('statTotalAlunos');
    const totalProvas = document.getElementById('statTotalProvas');
    const mediaGeral = document.getElementById('statMediaGeral');
    const taxaConclusao = document.getElementById('statTaxaConclusao');
    
    if (totalAlunos) totalAlunos.textContent = estatisticas.totalAlunos || 0;
    if (totalProvas) totalProvas.textContent = estatisticas.totalProvas || 0;
    if (mediaGeral) mediaGeral.textContent = estatisticas.mediaGeral || '0.0';
    if (taxaConclusao) taxaConclusao.textContent = (estatisticas.taxaConclusao || '0') + '%';
    
    // 🆕 Estatísticas extras de discursivas (se os elementos existirem)
    const statDiscursivas = document.getElementById('statTotalDiscursivasPendentes');
    if (statDiscursivas) {
        statDiscursivas.textContent = estatisticas.totalAguardandoCorrecao || 0;
    }
    
    const statProvasComDisc = document.getElementById('statTotalComDiscursivas');
    if (statProvasComDisc) {
        statProvasComDisc.textContent = estatisticas.totalComDiscursivas || 0;
    }
}

// ============================================
// FILTROS
// ============================================
function preencherFiltros(turmas, disciplinas) {
    const filtroTurma = document.getElementById('filtroTurma');
    const filtroDisciplina = document.getElementById('filtroDisciplina');
    
    if (filtroTurma) {
        filtroTurma.innerHTML = '<option value="">Todas as turmas</option>';
        turmas.forEach(turma => {
            const option = document.createElement('option');
            option.value = turma.nome;
            option.textContent = turma.nome;
            filtroTurma.appendChild(option);
        });
    }
    
    if (filtroDisciplina) {
        filtroDisciplina.innerHTML = '<option value="">Todas as disciplinas</option>';
        disciplinas.forEach(disc => {
            const option = document.createElement('option');
            option.value = disc.nome;
            option.textContent = disc.nome;
            filtroDisciplina.appendChild(option);
        });
    }
}

window.filtrarResultados = function() {
    console.log('🔍 Aplicando filtros nos resultados...');
    
    const filtroTurma = document.getElementById('filtroTurma')?.value || '';
    const filtroDisciplina = document.getElementById('filtroDisciplina')?.value || '';
    const filtroPeriodo = document.getElementById('filtroPeriodoResultados')?.value || '';
    const filtroStatus = document.getElementById('filtroStatusResultados')?.value || '';
    
    console.log('📊 Filtros selecionados:', {
        turma: filtroTurma || 'Todas',
        disciplina: filtroDisciplina || 'Todas',
        periodo: filtroPeriodo || 'Todos',
        status: filtroStatus || 'Todos'
    });
    
    if (!window.resultadosGerais || !window.resultadosGerais.turmas) {
        console.log('⚠️ Dados não encontrados, recarregando...');
        carregarResultadosGerais();
        return;
    }
    
    let turmasFiltradas = window.resultadosGerais.turmas;
    let alunosFiltrados = window.resultadosGerais.alunos;
    let disciplinasFiltradas = window.resultadosGerais.disciplinas;
    
    if (filtroTurma) {
        turmasFiltradas = turmasFiltradas.filter(t => t.nome === filtroTurma);
        alunosFiltrados = alunosFiltrados.filter(a =>
            a.turmas && Array.from(a.turmas).includes(filtroTurma)
        );
        disciplinasFiltradas = disciplinasFiltradas.filter(d =>
            d.turmas && Array.from(d.turmas).includes(filtroTurma)
        );
    }
    
    if (filtroDisciplina && filtroDisciplina !== 'Todas' && filtroDisciplina !== '') {
        turmasFiltradas = turmasFiltradas.filter(t => t.disciplina === filtroDisciplina);
        
        if (turmasFiltradas.length > 0) {
            const turmasNomes = new Set(turmasFiltradas.map(t => t.nome));
            alunosFiltrados = alunosFiltrados.filter(a =>
                a.turmas && Array.from(a.turmas).some(turma => turmasNomes.has(turma))
            );
        } else {
            alunosFiltrados = [];
        }
        
        disciplinasFiltradas = disciplinasFiltradas.filter(d => d.nome === filtroDisciplina);
    }
    
    if (filtroPeriodo) {
        turmasFiltradas = turmasFiltradas.filter(t =>
            t.periodo === filtroPeriodo || t.periodo?.toString() === filtroPeriodo
        );
        alunosFiltrados = alunosFiltrados.filter(a =>
            a.periodo === filtroPeriodo || a.periodo?.toString() === filtroPeriodo
        );
        disciplinasFiltradas = disciplinasFiltradas.filter(d =>
            d.periodo === filtroPeriodo || d.periodo?.toString() === filtroPeriodo
        );
    }
    
    // 🆕 Filtro por status (com/sem pendência de correção)
    if (filtroStatus) {
        if (filtroStatus === 'aguardando_correcao') {
            alunosFiltrados = alunosFiltrados.filter(a => (a.totalAguardandoCorrecao || 0) > 0);
            turmasFiltradas = turmasFiltradas.filter(t => (t.totalAguardandoCorrecao || 0) > 0);
            disciplinasFiltradas = disciplinasFiltradas.filter(d => (d.totalAguardandoCorrecao || 0) > 0);
        } else if (filtroStatus === 'com_discursivas') {
            alunosFiltrados = alunosFiltrados.filter(a => (a.totalProvasComDiscursivas || 0) > 0);
            turmasFiltradas = turmasFiltradas.filter(t => (t.totalProvasComDiscursivas || 0) > 0);
            disciplinasFiltradas = disciplinasFiltradas.filter(d => (d.totalProvasComDiscursivas || 0) > 0);
        } else if (filtroStatus === 'ok') {
            alunosFiltrados = alunosFiltrados.filter(a => (a.totalAguardandoCorrecao || 0) === 0);
            turmasFiltradas = turmasFiltradas.filter(t => (t.totalAguardandoCorrecao || 0) === 0);
            disciplinasFiltradas = disciplinasFiltradas.filter(d => (d.totalAguardandoCorrecao || 0) === 0);
        }
    }
    
    console.log(`✅ Mostrando ${turmasFiltradas.length} turmas, ${alunosFiltrados.length} alunos, ${disciplinasFiltradas.length} disciplinas`);
    
    if (typeof atualizarListaTurmasResultados === 'function') atualizarListaTurmasResultados(turmasFiltradas);
    if (typeof atualizarListaAlunosResultados === 'function') atualizarListaAlunosResultados(alunosFiltrados);
    if (typeof atualizarListaDisciplinasResultados === 'function') atualizarListaDisciplinasResultados(disciplinasFiltradas);
};

window.filtrarAlunos = function() {
    const busca = document.getElementById('buscaAluno')?.value.toLowerCase() || '';
    console.log('🔍 Buscando alunos:', busca);
    
    if (!window.resultadosGerais || !window.resultadosGerais.alunos) return;
    
    if (!busca) {
        window.filtrarResultados();
        return;
    }
    
    const filtroTurma = document.getElementById('filtroTurma')?.value || '';
    let alunosBase = window.resultadosGerais.alunos;
    
    if (filtroTurma) {
        alunosBase = alunosBase.filter(a =>
            a.turmas && Array.from(a.turmas).includes(filtroTurma)
        );
    }
    
    const alunosFiltrados = alunosBase.filter(a =>
        a.nome.toLowerCase().includes(busca) ||
        (a.matricula && a.matricula.toLowerCase().includes(busca))
    );
    
    if (typeof atualizarListaAlunosResultados === 'function') atualizarListaAlunosResultados(alunosFiltrados);
};

function configurarFiltrosResultados() {
    console.log('🔧 Configurando event listeners dos filtros...');
    
    const filtroTurma = document.getElementById('filtroTurma');
    const filtroDisciplina = document.getElementById('filtroDisciplina');
    const filtroPeriodo = document.getElementById('filtroPeriodo');
    const buscaAluno = document.getElementById('buscaAluno');
    const filtroStatus = document.getElementById('filtroStatusResultados'); // 🆕
    
    if (filtroTurma) {
        filtroTurma.removeEventListener('change', window.filtrarResultados);
        filtroTurma.addEventListener('change', window.filtrarResultados);
    }
    if (filtroDisciplina) {
        filtroDisciplina.removeEventListener('change', window.filtrarResultados);
        filtroDisciplina.addEventListener('change', window.filtrarResultados);
    }
    if (filtroPeriodo) {
        filtroPeriodo.removeEventListener('change', window.filtrarResultados);
        filtroPeriodo.addEventListener('change', window.filtrarResultados);
    }
    if (buscaAluno) {
        buscaAluno.removeEventListener('keyup', window.filtrarAlunos);
        buscaAluno.addEventListener('keyup', window.filtrarAlunos);
    }
    if (filtroStatus) { // 🆕
        filtroStatus.removeEventListener('change', window.filtrarResultados);
        filtroStatus.addEventListener('change', window.filtrarResultados);
    }
    
    console.log('✅ Listeners configurados');
}

// ============================================
// LISTAS (cards)
// ============================================
function atualizarListaTurmasResultados(turmas) {
    const container = document.getElementById('listaTurmasResultados');
    if (!container) return;
    
    if (!turmas || turmas.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-school" style="font-size: 3rem; margin-bottom: 15px;"></i>
                <h3>Nenhum resultado encontrado</h3>
                <p>Não há dados de desempenho para turmas.</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = turmas.map(turma => {
        const temDisc = (turma.totalProvasComDiscursivas || 0) > 0;
        const pendentes = turma.totalAguardandoCorrecao || 0;
        
        return `
        <div class="desempenho-card" style="background: white; border-radius: 12px; padding: 20px; margin-bottom: 15px; box-shadow: 0 3px 10px rgba(0,0,0,0.08); border-left: 4px solid #4f46e5;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px;">
                <div>
                    <h4 style="margin: 0; color: #1f2937;">${turma.nome}</h4>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.9rem;">${turma.disciplina}</p>
                    ${temDisc ? `
                        <span style="display: inline-block; margin-top: 6px; font-size: 0.75rem; background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 10px; font-weight: 600;">
                            <i class="fas fa-pen-fancy"></i> ${turma.totalProvasComDiscursivas} prova(s) com discursivas
                        </span>
                    ` : ''}
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 1.5rem; font-weight: bold; color: #4f46e5;">${turma.mediaNotas}</div>
                    <small style="color: #6b7280;">Média</small>
                </div>
            </div>
            
            ${pendentes > 0 ? `
                <div style="margin-bottom: 12px; padding: 8px 12px; background: #fef3c7; border-left: 3px solid #f59e0b; border-radius: 6px; font-size: 0.85rem; color: #92400e;">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>${pendentes}</strong> aluno(s) com correção pendente
                </div>
            ` : ''}
            
            <div style="margin: 15px 0;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                    <span style="font-size: 0.9rem; color: #6b7280;">Taxa de acerto</span>
                    <span style="font-weight: 600; color: #4f46e5;">${turma.taxaAcerto}%</span>
                </div>
                <div style="height: 10px; background: #e5e7eb; border-radius: 5px; overflow: hidden;">
                    <div style="height: 100%; background: linear-gradient(90deg, #4f46e5, #7c3aed); width: ${turma.taxaAcerto}%"></div>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 0.9rem; color: #6b7280;">
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: #4f46e5;">${turma.totalAlunos}</div>
                    <div>Alunos</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: #10b981;">${turma.totalProvas}</div>
                    <div>Provas</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: ${turma.mediaNotas >= 7 ? '#10b981' : turma.mediaNotas >= 5 ? '#f59e0b' : '#ef4444'}">
                        ${turma.mediaNotas >= 7 ? 'Bom' : turma.mediaNotas >= 5 ? 'Médio' : 'Baixo'}
                    </div>
                    <div>Desempenho</div>
                </div>
            </div>
        </div>
    `}).join('');
}

function atualizarListaAlunosResultados(alunos) {
    const container = document.getElementById('listaAlunosResultados');
    if (!container) return;
    
    if (!alunos || alunos.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-user-graduate" style="font-size: 3rem; margin-bottom: 15px;"></i>
                <h3>Nenhum aluno encontrado</h3>
                <p>Não há dados de desempenho para alunos.</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = alunos.map(aluno => {
        const temDisc = (aluno.totalProvasComDiscursivas || 0) > 0;
        const pendentes = aluno.totalAguardandoCorrecao || 0;
        
        return `
        <div class="desempenho-card" style="background: white; border-radius: 12px; padding: 20px; margin-bottom: 15px; box-shadow: 0 3px 10px rgba(0,0,0,0.08); border-left: 4px solid ${pendentes > 0 ? '#f59e0b' : '#4f46e5'};">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px;">
                <div style="flex: 1;">
                    <h4 style="margin: 0; color: #1f2937; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        ${aluno.nome}
                        ${temDisc ? `
                            <span style="font-size: 0.7rem; background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 10px; font-weight: 600;">
                                <i class="fas fa-pen-fancy"></i> ${aluno.discursivasCorrigidas || 0}/${aluno.discursivasTotal || 0}
                            </span>
                        ` : ''}
                        ${pendentes > 0 ? `
                            <span style="font-size: 0.7rem; background: #fee2e2; color: #dc2626; padding: 2px 8px; border-radius: 10px; font-weight: 600;">
                                ⏳ ${pendentes} pendente(s)
                            </span>
                        ` : ''}
                    </h4>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.9rem;">
                        ${aluno.matricula || ''} ${aluno.email ? '• ' + aluno.email : ''}
                    </p>
                    ${seloInterrupcoes(aluno.interrupcoes)}
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 1.5rem; font-weight: bold; color: #4f46e5;">${aluno.mediaNotas}</div>
                    <small style="color: #6b7280;">Média</small>
                </div>
            </div>
            
            <div style="margin: 15px 0;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                    <span style="font-size: 0.9rem; color: #6b7280;">Taxa de acerto</span>
                    <span style="font-weight: 600; color: #4f46e5;">${aluno.taxaAcerto}%</span>
                </div>
                <div style="height: 10px; background: #e5e7eb; border-radius: 5px; overflow: hidden;">
                    <div style="height: 100%; background: linear-gradient(90deg, #4f46e5, #7c3aed); width: ${aluno.taxaAcerto}%"></div>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 0.9rem; color: #6b7280;">
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: #4f46e5;">${aluno.totalTurmas}</div>
                    <div>Turmas</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: #10b981;">${aluno.totalProvas}</div>
                    <div>Provas</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: ${aluno.mediaNotas >= 7 ? '#10b981' : aluno.mediaNotas >= 5 ? '#f59e0b' : '#ef4444'}">
                        ${aluno.mediaNotas >= 7 ? 'Bom' : aluno.mediaNotas >= 5 ? 'Médio' : 'Baixo'}
                    </div>
                    <div>Desempenho</div>
                </div>
            </div>
        </div>
    `}).join('');
}

function atualizarListaDisciplinasResultados(disciplinas) {
    const container = document.getElementById('listaDisciplinasResultados');
    if (!container) return;
    
    if (!disciplinas || disciplinas.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-book" style="font-size: 3rem; margin-bottom: 15px;"></i>
                <h3>Nenhuma disciplina encontrada</h3>
                <p>Não há dados de desempenho para disciplinas.</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = disciplinas.map(disciplina => {
        const temDisc = (disciplina.totalProvasComDiscursivas || 0) > 0;
        const pendentes = disciplina.totalAguardandoCorrecao || 0;
        
        return `
        <div class="desempenho-card" style="background: white; border-radius: 12px; padding: 20px; margin-bottom: 15px; box-shadow: 0 3px 10px rgba(0,0,0,0.08); border-left: 4px solid #4f46e5;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px;">
                <div>
                    <h4 style="margin: 0; color: #1f2937;">${disciplina.nome}</h4>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.9rem;">
                        ${disciplina.totalTurmas} turma(s) • ${disciplina.totalAlunos} aluno(s)
                    </p>
                    ${temDisc ? `
                        <span style="display: inline-block; margin-top: 6px; font-size: 0.75rem; background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 10px; font-weight: 600;">
                            <i class="fas fa-pen-fancy"></i> ${disciplina.totalProvasComDiscursivas} prova(s) com discursivas
                        </span>
                    ` : ''}
                </div>
                <div style="text-align: right;">
                    <div style="font-size: 1.5rem; font-weight: bold; color: #4f46e5;">${disciplina.mediaNotas}</div>
                    <small style="color: #6b7280;">Média</small>
                </div>
            </div>
            
            ${pendentes > 0 ? `
                <div style="margin-bottom: 12px; padding: 8px 12px; background: #fef3c7; border-left: 3px solid #f59e0b; border-radius: 6px; font-size: 0.85rem; color: #92400e;">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>${pendentes}</strong> aluno(s) com correção pendente
                </div>
            ` : ''}
            
            <div style="margin: 15px 0;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                    <span style="font-size: 0.9rem; color: #6b7280;">Taxa de acerto</span>
                    <span style="font-weight: 600; color: #4f46e5;">${disciplina.taxaAcerto}%</span>
                </div>
                <div style="height: 10px; background: #e5e7eb; border-radius: 5px; overflow: hidden;">
                    <div style="height: 100%; background: linear-gradient(90deg, #4f46e5, #7c3aed); width: ${disciplina.taxaAcerto}%"></div>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 0.9rem; color: #6b7280;">
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: #4f46e5;">${disciplina.totalProvas}</div>
                    <div>Provas</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: #10b981;">${disciplina.taxaAcerto}%</div>
                    <div>Acertos</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-weight: 600; color: ${disciplina.mediaNotas >= 7 ? '#10b981' : disciplina.mediaNotas >= 5 ? '#f59e0b' : '#ef4444'}">
                        ${disciplina.mediaNotas >= 7 ? 'Bom' : disciplina.mediaNotas >= 5 ? 'Médio' : 'Baixo'}
                    </div>
                    <div>Desempenho</div>
                </div>
            </div>
        </div>
    `}).join('');
}

// ============================================
// FILTROS LOCAIS (helpers mantidos)
// ============================================
function filtrarTurmas() {
    const filtroTurma = document.getElementById('filtroTurma').value;
    const filtroDisciplina = document.getElementById('filtroDisciplina').value;
    return resultadosGerais.turmas.filter(turma => {
        if (filtroTurma && turma.nome !== filtroTurma) return false;
        if (filtroDisciplina && turma.disciplina !== filtroDisciplina) return false;
        return true;
    });
}

function filtrarAlunosLista() {
    const busca = document.getElementById('buscaAluno')?.value.toLowerCase() || '';
    const filtroTurma = document.getElementById('filtroTurma').value;
    return resultadosGerais.alunos.filter(aluno => {
        if (busca) {
            const nomeMatch = aluno.nome.toLowerCase().includes(busca);
            const matriculaMatch = aluno.matricula?.toLowerCase().includes(busca) || false;
            if (!nomeMatch && !matriculaMatch) return false;
        }
        if (filtroTurma && !aluno.turmas.includes(filtroTurma)) return false;
        return true;
    });
}

function filtrarDisciplinas() {
    const filtroTurma = document.getElementById('filtroTurma').value;
    const filtroDisciplina = document.getElementById('filtroDisciplina').value;
    return resultadosGerais.disciplinas.filter(disciplina => {
        if (filtroDisciplina && disciplina.nome !== filtroDisciplina) return false;
        if (filtroTurma && !disciplina.turmas.includes(filtroTurma)) return false;
        return true;
    });
}

window.verDetalhesTurma = function(turmaId) {
    window.location.href = `detalhes-turma.html?id=${turmaId}`;
};

window.verDetalhesAlunoResultado = function(alunoId) {
    window.location.href = `detalhes-aluno.html?id=${alunoId}`;
};

window.verDetalhesDisciplina = function(disciplinaNome) {
    mostrarAlertaGeral(`Detalhes da disciplina "${disciplinaNome}" - Funcionalidade em desenvolvimento`);
};

// ============================================
// INIT
// ============================================
document.addEventListener('DOMContentLoaded', function() {
    const filtroPeriodoResultados = document.getElementById('filtroPeriodoResultados');
    if (filtroPeriodoResultados) {
        filtroPeriodoResultados.addEventListener('change', filtrarResultados);
    }
    
    const tabResultadosGerais = document.querySelector('[onclick="mostrarTab(\'resultados-gerais\')"]');
    if (tabResultadosGerais) {
        tabResultadosGerais.addEventListener('click', function() {
            setTimeout(() => { carregarResultadosGerais(); }, 100);
        });
    }
});

// ============================================
// BLOQUEIO DOS BOTÕES (evita cliques e requisições repetidas)
// ============================================
(function () {
    const emAndamento = {};

    // chamada repetida não faz nova requisição: recebe a mesma promessa da que está em andamento
    function travar(nome, original, { esperaMinima = 0, chave = () => nome, exportar = () => [], temDados } = {}) {
        return function (...args) {
            const id = chave(...args);
            if (emAndamento[id]) return emAndamento[id];

            const botao = window.event?.target?.closest?.('button');
            const ids = exportar(...args);
            const usarBotao = botao && (ids.includes(botao.id) || (botao.getAttribute('onclick') || '').includes(nome + '('));
            const conteudo = usarBotao ? botao.innerHTML : '';
            if (usarBotao) {
                botao.disabled = true;
                botao.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Aguarde...';
            }

            // durante a busca, CSV e PDF ficam desativados
            const botoesExportar = temDados ? ids.map(i => document.getElementById(i)).filter(Boolean) : [];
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
                    botoesExportar.forEach(b => { b.disabled = !temDados(...args); });
                });
            emAndamento[id] = promessa;
            return promessa;
        };
    }

    // os dados são compartilhados: quem chamar durante a carga recebe o mesmo resultado
    carregarResultadosGerais = travar('carregarResultadosGerais', carregarResultadosGerais);
    buscarNotasAlunos = travar('buscarNotasAlunos', buscarNotasAlunos,
        { chave: (filtros) => 'notas-' + JSON.stringify(filtros) });
})();