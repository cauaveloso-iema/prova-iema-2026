// frontend/js/aluno/provas-filtros.js (extraído de aluno.js)

// ============================================================================
// 📚 CARREGAR EIXOS DO ALUNO (BNCC fixos + eixo do curso)
// ============================================================================
async function carregarEixoEDisciplinasAluno() {
    if (_eixoCarregado) {
        return { eixo: eixoAlunoGlobal, eixosComuns: eixosComunsGlobal };
    }

    try {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            return { eixo: null, eixosComuns: [] };
        }

        console.log('📚 Buscando eixos do aluno...');

        const response = await fetch(`${API_BASE_URL}/aluno/meu-eixo-turmas`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const data = await response.json();

        if (data.success) {
            eixoAlunoGlobal = data.eixo || null;
            eixosComunsGlobal = data.eixosComuns || [];
            _eixoCarregado = true;

            console.log('✅ Eixos comuns (BNCC):', eixosComunsGlobal.map(e => e.nome));
            console.log('✅ Eixo do curso:', eixoAlunoGlobal?.nome || 'Nenhum');

            return { eixo: eixoAlunoGlobal, eixosComuns: eixosComunsGlobal };
        }

        _eixoCarregado = true;
        return { eixo: null, eixosComuns: [] };

    } catch (error) {
        console.error('❌ Erro ao carregar eixos do aluno:', error);
        _eixoCarregado = true;
        return { eixo: null, eixosComuns: [] };
    }
}

// ============================================================================
// 🎨 CONSTRUIR OPÇÕES DO FILTRO (BNCC + EIXO DO CURSO)
// Reutilizável para os 2 selects (provas concluídas e turmas)
// ============================================================================
function construirOpcoesFiltroEixos(select, eixoCurso, eixosComuns) {
    // 1. Opção "Todos"
    const optionTodos = document.createElement('option');
    optionTodos.value = 'todos';
    optionTodos.textContent = '📚 Todas as disciplinas';
    select.appendChild(optionTodos);

    // 2. Eixos COMUNS (BNCC) — SEMPRE PRESENTES
    if (eixosComuns && eixosComuns.length > 0) {
        eixosComuns.forEach(eixoComum => {
            const option = document.createElement('option');
            option.value = eixoComum.nome;
            option.textContent = eixoComum.label || eixoComum.nome;
            option.style.fontWeight = '500';
            select.appendChild(option);
        });
    }

    // 3. Separador visual (só se tiver eixo do curso)
    if (eixoCurso) {
        const separator = document.createElement('option');
        separator.disabled = true;
        separator.textContent = '━━━━━━━━━━━━━━━━━━';
        separator.style.color = '#9ca3af';
        select.appendChild(separator);

        // 4. Eixo do CURSO (destacado)
        const optionCurso = document.createElement('option');
        optionCurso.value = eixoCurso.nome;
        optionCurso.textContent = eixoCurso.label || eixoCurso.nome;
        optionCurso.style.fontWeight = '700';
        optionCurso.style.color = eixoCurso.cor || '#667eea';
        optionCurso.style.backgroundColor = '#f0f9ff';
        select.appendChild(optionCurso);
    }
}

// ============================================================================
// 🎨 CONFIGURAR FILTROS DE PROVAS CONCLUÍDAS (BNCC + eixo do curso)
// ============================================================================
async function configurarFiltrosProvasBanco() {
    const filtroSelect = document.getElementById('filtroEixoProvasConcluidas');
    if (!filtroSelect) {
        console.warn('⚠️ [filtro] #filtroEixoProvasConcluidas não encontrado');
        return;
    }

    try {
        // 1. Buscar eixos do banco (BNCC fixos + eixo do curso)
        const { eixo, eixosComuns } = await carregarEixoEDisciplinasAluno();

        // 2. Clonar select (limpar listeners antigos)
        const novoSelect = filtroSelect.cloneNode(true);
        filtroSelect.parentNode.replaceChild(novoSelect, filtroSelect);
        novoSelect.innerHTML = '';

        // 3. Construir opções
        construirOpcoesFiltroEixos(novoSelect, eixo, eixosComuns);

        // 4. Evento de mudança
        novoSelect.addEventListener('change', function() {
            filtroAtivo = this.value;
            const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
            aplicarFiltroEStatus(backup);
        });

        console.log('✅ Filtro de provas concluídas configurado');

    } catch (error) {
        console.error('❌ Erro ao configurar filtro de provas:', error);
    }
}

// ============================================================================
// 🔍 APLICAR FILTRO NAS PROVAS CONCLUÍDAS (por EIXO)
// ============================================================================
function aplicarFiltroEStatus(provas) {
    const container = document.getElementById('provasConcluidas');
    if (!container) return;

    const filtroEixo = document.getElementById('filtroEixoProvasConcluidas')?.value || 'todos';
    const filtroPeriodo = document.getElementById('filtroPeriodoProvas')?.value || 'todos';
    const filtroStatus = document.getElementById('filtroStatusProvas')?.value || 'todos';

    console.log('🔍 Aplicando filtros:', {
        eixo: filtroEixo,
        periodo: filtroPeriodo,
        status: filtroStatus
    });

    let provasFiltradas = provas;

    // ============================================
    // FILTRO POR EIXO
    // ============================================
    if (filtroEixo !== 'todos') {
        const eixoLower = filtroEixo.toLowerCase().trim();

        provasFiltradas = provasFiltradas.filter(prova => {
            const eixoProva = (prova.eixo || '').toLowerCase().trim();
            const eixoTurma = (prova.turma?.eixo || '').toLowerCase().trim();

            return eixoProva === eixoLower || eixoTurma === eixoLower;
        });
    }

    // ============================================
    // FILTRO POR PERÍODO
    // ============================================
    if (filtroPeriodo !== 'todos') {
        provasFiltradas = provasFiltradas.filter(prova =>
            prova.periodo === filtroPeriodo ||
            (prova.periodo && prova.periodo.toString() === filtroPeriodo)
        );
    }

    // ============================================
    // FILTRO POR STATUS
    // ============================================
    if (filtroStatus !== 'todos') {
        if (filtroStatus === 'concluidas') {
            provasFiltradas = provasFiltradas.filter(p =>
                !p.cancelada && p.dataRealizacao && p.notaLiberada && p.nota !== null
            );
        } else if (filtroStatus === 'aguardando') {
            provasFiltradas = provasFiltradas.filter(p =>
                !p.cancelada && p.dataRealizacao && (!p.notaLiberada || p.nota === null)
            );
        } else if (filtroStatus === 'canceladas') {
            provasFiltradas = provasFiltradas.filter(p => p.cancelada);
        }
    }

    // ============================================
    // CONTADOR
    // ============================================
    const contadorSpan = document.getElementById('contadorNumerico');
    if (contadorSpan) contadorSpan.innerText = provasFiltradas.length;

    // ============================================
    // SEPARAR POR CATEGORIA
    // ============================================
    const provasConcluidas = provasFiltradas.filter(p =>
        !p.cancelada && p.dataRealizacao && p.notaLiberada && p.nota !== null
    );

    const provasAguardando = provasFiltradas.filter(p =>
        !p.cancelada && p.dataRealizacao && (!p.notaLiberada || p.nota === null)
    );

    const provasCanceladas = provasFiltradas.filter(p => p.cancelada);

    container.innerHTML = '';

    // ============================================
    // RENDERIZAR
    // ============================================
    if (filtroStatus === 'canceladas') {
        if (provasCanceladas.length > 0) {
            renderizarProvasCanceladas(provasCanceladas);
        } else {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-ban" style="color: #ef4444; font-size: 3rem; margin-bottom: 15px;"></i>
                    <h3 style="color: #ef4444;">Nenhuma prova cancelada</h3>
                    <p>Não há provas canceladas com os filtros selecionados.</p>
                </div>
            `;
        }
        return;
    }

    if ((filtroStatus === 'todos' || filtroStatus === 'aguardando') && provasAguardando.length > 0) {
        renderizarProvasAguardandoCorrecao(provasAguardando);
    }

    if ((filtroStatus === 'todos' || filtroStatus === 'concluidas') && provasConcluidas.length > 0) {
        atualizarListaProvas('provasConcluidas', provasConcluidas, 'concluida');
    }

    if (filtroStatus === 'todos' && provasCanceladas.length > 0) {
        renderizarProvasCanceladas(provasCanceladas);
    }

    if (provasConcluidas.length === 0 && provasAguardando.length === 0 && provasCanceladas.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-file"></i>
                <h3>Nenhuma prova encontrada</h3>
                <p>Não há provas com os filtros selecionados</p>
            </div>
        `;
    }
}

// ========== FILTRO INTERATIVO ESTÁVEL ==========
function inicializarFiltroPorTurma(turmaAluno, eixoAluno) {
    console.log(`🔧 Inicializando filtro para turma ${turmaAluno}, eixo ${eixoAluno}`);
    
    const filtroSelect = document.getElementById('filtroEixoProvasConcluidas');
    if (!filtroSelect) return;
    
    const novoSelect = filtroSelect.cloneNode(true);
    filtroSelect.parentNode.replaceChild(novoSelect, filtroSelect);
    
    const EIXOS_BNCC = ['natureza', 'humanas', 'linguagens'];
    const DISCIPLINAS_BNCC = [
        'biologia', 'fisica', 'quimica', 'matematica',
        'filosofia', 'sociologia', 'geografia', 'historia',
        'artes', 'ingles', 'educacao fisica', 'espanhol', 'portugues'
    ];
    
    Array.from(novoSelect.options).forEach(option => {
        const valor = option.value;
        
        if (valor === 'todos') {
            option.style.display = 'block';
            return;
        }
        
        if (EIXOS_BNCC.includes(valor) || DISCIPLINAS_BNCC.includes(valor)) {
            option.style.display = 'block';
            return;
        }
        
        if (valor === eixoAluno) {
            option.style.display = 'block';
            
            const textos = {
                'desenvolvimento': '💻 Desenvolvimento de Sistemas',
                'redes': '🌐 Redes de Computadores',
                'turismo': '✈️ Turismo, Eventos e Gastronomia',
                'gestao': '📊 Gestão e Negócios',
                'producao': '🎬 Produção Cultural e Design',
                'ambiente': '🌱 Ambiente e Saúde'
            };
            option.textContent = textos[eixoAluno] || option.textContent;
        } else {
            option.style.display = 'none';
        }
    });
    
    novoSelect.addEventListener('change', function() {
        filtroAtivo = this.value;
        const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
        aplicarFiltroEStatus(backup);
    });
    
    setTimeout(() => {
        const backup = JSON.parse(localStorage.getItem('backupProvasConcluidas') || '[]');
        aplicarFiltroEStatus(backup);
    }, 100);
    
    console.log(`✅ Filtro inicializado para turma ${turmaAluno} (eixo: ${eixoAluno})`);
}
