// frontend/js/aluno/turmas.js (extraído de aluno.js)

// MODIFICAR a função de entrar na turma para validar o código
async function entrarNaTurma() {
    const codigo = document.getElementById('codigoTurma').value.trim().toUpperCase();
    
    if (!codigo) {
        mostrarMensagemAluno('Digite o código da turma', 'info');
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
        const cursoAluno = userData.curso || '';
        
        const turmasPermitidas = TURMAS_POR_CURSO[cursoAluno] || [];
        
        if (turmasPermitidas.length > 0 && !turmasPermitidas.includes(codigo)) {
            mostrarMensagemAluno(`❌ Você não pode entrar na turma ${codigo}. Seu curso (${cursoAluno}) permite apenas as turmas: ${turmasPermitidas.join(', ')}`);
            return;
        }
        
        const response = await fetch(`${API_BASE_URL}/turmas/entrar`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ codigo })
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarMensagemAluno('✅ Entrou na turma com sucesso!', 'info');
            fecharModal('modalEntrarTurma');
            document.getElementById('codigoTurma').value = '';
            await carregarTurmasAluno();
            await carregarProvasPendentes();
        } else {
            mostrarMensagemAluno('❌ Erro: ' + data.error, 'info');
        }
    } catch (error) {
        console.error('Erro ao entrar na turma:', error);
        mostrarMensagemAluno('❌ Erro de conexão', 'info');
    }
}

// ============ CARREGAR TURMAS DO ALUNO ============
async function carregarTurmasAluno() {
    try {
        const token = localStorage.getItem('auth_token');
        
        console.log('%c🏫 CARREGANDO TURMAS DO ALUNO', 'font-weight:bold; color:green;');
        
        const alunoResponse = await fetch(`${API_BASE_URL}/aluno/curso-completo`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        let eixoDoAluno = null;
        if (alunoResponse.ok) {
            const alunoData = await alunoResponse.json();
            if (alunoData.success && alunoData.eixo) {
                eixoDoAluno = alunoData.eixo.nome;
                console.log(`🎯 Eixo do aluno (para turmas): ${eixoDoAluno}`);
            }
        }
        
        const response = await fetch(`${API_BASE_URL}/turmas`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`Erro HTTP: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            turmas = data.turmas || [];
            
            console.log(`📊 Total de turmas: ${turmas.length}`);
            
            window.turmasBackup = [...turmas];
            
            await inicializarFiltroTurmas();
            
            const contadorSpan = document.getElementById('contadorTurmasNumerico');
            if (contadorSpan) {
                contadorSpan.innerText = turmas.length;
            }
            
            renderizarTurmas(turmas);
        } else {
            throw new Error(data.error || 'Erro ao carregar turmas');
        }
    } catch (error) {
        console.error('❌ Erro ao carregar turmas:', error);
        document.getElementById('turmasAluno').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Erro ao carregar turmas</h3>
                <p>${error.message}</p>
                <button onclick="carregarTurmasAluno()" style="
                    margin-top: 15px;
                    padding: 8px 20px;
                    background: #4f46e5;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                ">
                    <i class="fas fa-sync-alt"></i> Tentar novamente
                </button>
            </div>
        `;
    }
}

// ========== RENDERIZAR TURMAS COM CORES DO EIXO ==========
function renderizarTurmas(turmasParaRenderizar) {
    const container = document.getElementById('turmasAluno');
    
    if (turmasParaRenderizar.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-search"></i>
                <h3>Nenhuma turma encontrada</h3>
                <p>Não há turmas com o filtro selecionado</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = turmasParaRenderizar.map(turma => {
        const cor = turma.eixoInfo?.cor || '#4f46e5';
        const icone = turma.eixoInfo?.icone ? `fa-${turma.eixoInfo.icone}` : 'fa-school';
        
        const professorNome = turma.professor?.nome || 'Professor não informado';
        
        const eixoDisplay = turma.eixo ? `<span style="font-size:0.7rem; color:${cor}; margin-left:5px;">(${turma.eixo})</span>` : '';
        
        return `
            <div class="turma-card" style="border-left-color: ${cor};">
                <div class="turma-info">
                    <div>
                        <h4 style="margin: 0 0 5px 0; display: flex; align-items: center; gap: 8px;">
                            <i class="fas ${icone}" style="color: ${cor};"></i>
                            ${turma.nome}
                            ${eixoDisplay}
                        </h4>
                        <p style="margin: 0; color: #6b7280; font-size: 0.9rem; display: flex; flex-wrap: wrap; gap: 10px;">
                            <span><i class="fas fa-book" style="color: ${cor};"></i> ${turma.disciplina || 'Disciplina não especificada'}</span>
                            <span><i class="fas fa-chalkboard-teacher" style="color: ${cor};"></i> ${professorNome}</span>
                            <span><i class="fas fa-users" style="color: ${cor};"></i> ${turma.totalAlunos || 0} alunos</span>
                        </p>
                    </div>
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <button onclick="verDetalhesTurma('${turma.id}')" 
                                style="
                                    background: none;
                                    border: 1px solid ${cor}40;
                                    color: ${cor};
                                    padding: 6px 12px;
                                    border-radius: 20px;
                                    font-size: 0.8rem;
                                    cursor: pointer;
                                    display: flex;
                                    align-items: center;
                                    gap: 4px;
                                ">
                            <i class="fas fa-info-circle"></i> Detalhes
                        </button>
                        <div class="turma-codigo" style="background: ${cor}20; color: ${cor};">${turma.codigo}</div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Atualizar lista de turmas
function atualizarListaTurmas() {
    const container = document.getElementById('turmasAluno');
    
    if (!turmas || turmas.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-users-slash"></i>
                <h3>Nenhuma turma</h3>
                <p>Entre em uma turma usando o código</p>
            </div>
        `;
        return;
    }
    
    window.turmasBackup = [...turmas];
    
    const contadorSpan = document.getElementById('contadorTurmasNumerico');
    if (contadorSpan) {
        contadorSpan.innerText = turmas.length;
    }
    
    aplicarFiltroTurmas();
}

// Entrar em uma turma
async function entrarNaTurma() {
    const codigo = document.getElementById('codigoTurma').value.trim().toUpperCase();
    
    if (!codigo) {
        mostrarMensagemAluno('Digite o código da turma', 'info');
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        const response = await fetch(`${API_BASE_URL}/turmas/entrar`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ codigo })
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarMensagemAluno('✅ Entrou na turma com sucesso!', 'info');
            fecharModal('modalEntrarTurma');
            document.getElementById('codigoTurma').value = '';
            await carregarTurmasAluno();
            await carregarProvasPendentes();
        } else {
            mostrarMensagemAluno('❌ Erro: ' + data.error, 'info');
        }
    } catch (error) {
        console.error('Erro ao entrar na turma:', error);
        mostrarMensagemAluno('❌ Erro de conexão', 'info');
    }
}

// ========== FUNÇÃO PARA OBTER EIXO TÉCNICO PELO CURSO ==========
function getEixoTecnicoPorCurso(curso) {
    if (!curso) return null;
    
    const cursoLower = curso.toLowerCase();
    
    if (cursoLower.includes('eventos') || cursoLower.includes('turismo') || cursoLower.includes('gastronomia') || cursoLower.includes('guia')) {
        return 'turismo';
    } else if (cursoLower.includes('redes')) {
        return 'redes';
    } else if (cursoLower.includes('desenvolvimento') || cursoLower.includes('sistemas')) {
        return 'desenvolvimento';
    } else if (cursoLower.includes('marketing') || cursoLower.includes('jurídico') || cursoLower.includes('juridico') || cursoLower.includes('serviços')) {
        return 'gestao';
    } else if (cursoLower.includes('áudio') || cursoLower.includes('audio') || cursoLower.includes('vídeo') || cursoLower.includes('video') || cursoLower.includes('publicidade') || cursoLower.includes('produção')) {
        return 'producao';
    } else if (cursoLower.includes('meio ambiente') || cursoLower.includes('ambiente') || cursoLower.includes('saúde')) {
        return 'ambiente';
    }
    
    return null;
}

// ============================================================================
// 🏫 CONFIGURAR FILTRO DE TURMAS (BNCC + eixo do curso)
// ============================================================================
async function inicializarFiltroTurmas(eixoDoAluno = null) {
    const filtroSelect = document.getElementById('filtroEixoTurmas');
    if (!filtroSelect) {
        console.warn('⚠️ [filtro] #filtroEixoTurmas não encontrado');
        return;
    }

    try {
        console.log('🔧 Configurando filtro de turmas...');

        // 1. Buscar eixos
        const { eixo, eixosComuns } = await carregarEixoEDisciplinasAluno();

        // 2. Clonar select
        const novoSelect = filtroSelect.cloneNode(true);
        filtroSelect.parentNode.replaceChild(novoSelect, filtroSelect);
        novoSelect.innerHTML = '';

        // 3. Construir opções
        construirOpcoesFiltroEixos(novoSelect, eixo, eixosComuns);

        // 4. Evento
        novoSelect.addEventListener('change', function() {
            aplicarFiltroTurmas(this.value);
        });

        console.log('✅ Filtro de turmas configurado');

    } catch (error) {
        console.error('❌ Erro ao configurar filtro de turmas:', error);
    }
}

// ============================================================================
// 🔍 APLICAR FILTRO NAS TURMAS (por EIXO)
// ============================================================================
function aplicarFiltroTurmas(eixoSelecionado) {
    const container = document.getElementById('turmasAluno');
    if (!container || !window.turmasBackup) return;

    console.log(`🔍 Filtrando turmas por eixo: "${eixoSelecionado}"`);

    let turmasFiltradas = window.turmasBackup;

    if (eixoSelecionado && eixoSelecionado !== 'todos') {
        const eixoLower = eixoSelecionado.toLowerCase().trim();
        turmasFiltradas = window.turmasBackup.filter(turma => {
            const eixoTurma = (turma.eixo || '').toLowerCase().trim();
            return eixoTurma === eixoLower;
        });
    }

    console.log(`📊 ${turmasFiltradas.length} turmas após filtro`);

    const contadorSpan = document.getElementById('contadorTurmasNumerico');
    if (contadorSpan) contadorSpan.innerText = turmasFiltradas.length;

    renderizarTurmas(turmasFiltradas);
}

// ========== FUNÇÃO PARA VER DETALHES DA TURMA ==========
function verDetalhesTurma(turmaId) {
    const turma = turmas.find(t => t._id === turmaId || t.id === turmaId);
    
    if (!turma) {
        mostrarMensagemAluno('Turma não encontrada', 'info');
        return;
    }
    
    console.log('📋 Detalhes da turma:', turma);
    
    let dataCriacao = 'Não informada';
    
    if (turma.createdAt) {
        dataCriacao = new Date(turma.createdAt).toLocaleDateString('pt-BR');
    } else if (turma.criadoEm) {
        dataCriacao = new Date(turma.criadoEm).toLocaleDateString('pt-BR');
    } else if (turma.dataCriacao) {
        dataCriacao = new Date(turma.dataCriacao).toLocaleDateString('pt-BR');
    } else if (turma.created_at) {
        dataCriacao = new Date(turma.created_at).toLocaleDateString('pt-BR');
    } else if (turma.criado_em) {
        dataCriacao = new Date(turma.criado_em).toLocaleDateString('pt-BR');
    } else if (turma.dataCadastro) {
        dataCriacao = new Date(turma.dataCadastro).toLocaleDateString('pt-BR');
    }
    
    if (dataCriacao === 'Não informada' && turma._id && turma._id.length === 24) {
        try {
            const timestamp = parseInt(turma._id.substring(0, 8), 16) * 1000;
            if (!isNaN(timestamp)) {
                dataCriacao = new Date(timestamp).toLocaleDateString('pt-BR');
                console.log('📅 Data extraída do ObjectId:', dataCriacao);
            }
        } catch (e) {
            console.log('Não foi possível extrair data do ObjectId');
        }
    }
    
    const professor = turma.professor?.nome || 
                    turma.professorNome || 
                    turma.professor?.name || 
                    turma.nomeProfessor || 
                    'Não informado';
    
    const emailProfessor = turma.professor?.email || 
                        turma.professorEmail || 
                        turma.emailProfessor || '';
    
    let corTurma = '#4f46e5';
    let iconeTurma = 'fa-school';
    
    if (turma.disciplina) {
        const disciplina = turma.disciplina.toLowerCase();
        
        if (disciplina.includes('evento') || disciplina.includes('turismo') || disciplina.includes('gastronomia')) {
            corTurma = '#f59e0b';
            iconeTurma = 'fa-utensils';
        } else if (disciplina.includes('redes')) {
            corTurma = '#0ea5e9';
            iconeTurma = 'fa-network-wired';
        } else if (disciplina.includes('desenvolvimento') || disciplina.includes('programação')) {
            corTurma = '#8b5cf6';
            iconeTurma = 'fa-code';
        } else if (disciplina.includes('marketing') || disciplina.includes('gestão')) {
            corTurma = '#10b981';
            iconeTurma = 'fa-chart-line';
        } else if (disciplina.includes('áudio') || disciplina.includes('vídeo') || disciplina.includes('publicidade')) {
            corTurma = '#ec4899';
            iconeTurma = 'fa-video';
        }
    }
    
    const content = `
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="
                width: 80px;
                height: 80px;
                background: ${corTurma}20;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                margin: 0 auto 15px;
                border: 3px solid ${corTurma};
            ">
                <i class="fas ${iconeTurma}" style="font-size: 40px; color: ${corTurma};"></i>
            </div>
            <h2 style="margin: 0; color: #1f2937;">${turma.nome}</h2>
            <p style="color: ${corTurma}; font-weight: 500; margin: 5px 0 0 0;">
                <i class="fas fa-tag"></i> Código: ${turma.codigo}
            </p>
        </div>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
            <div style="background: #f9fafb; padding: 15px; border-radius: 8px; border-left: 3px solid ${corTurma};">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: ${corTurma};">
                    <i class="fas fa-chalkboard-teacher"></i>
                    <strong>Professor</strong>
                </div>
                <p style="margin: 0; color: #374151;">${professor}</p>
                ${emailProfessor ? `<p style="margin: 5px 0 0 0; color: #6b7280; font-size: 0.85rem;">${emailProfessor}</p>` : ''}
            </div>
            
            <div style="background: #f9fafb; padding: 15px; border-radius: 8px; border-left: 3px solid ${corTurma};">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: ${corTurma};">
                    <i class="fas fa-calendar-alt"></i>
                    <strong>Criação</strong>
                </div>
                <p style="margin: 0; color: #374151; display: flex; align-items: center; gap: 5px;">
                    <i class="far fa-calendar-check" style="color: ${corTurma};"></i>
                    ${dataCriacao}
                </p>
                <p style="margin: 5px 0 0 0; color: #6b7280; font-size: 0.8rem;">
                    ID: ${turma._id || turma.id || 'N/A'}
                </p>
            </div>
        </div>
        
        <div style="background: #f9fafb; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: ${corTurma};">
                <i class="fas fa-info-circle"></i>
                <strong>Informações da Turma</strong>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-top: 15px;">
                <div style="text-align: center;">
                    <div style="font-size: 1.8rem; font-weight: bold; color: ${corTurma};">${turma.totalAlunos || turma.quantidadeAlunos || turma.alunosCount || 0}</div>
                    <div style="font-size: 0.85rem; color: #6b7280;">Alunos</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 1.8rem; font-weight: bold; color: ${corTurma};">${turma.totalProvas || turma.quantidadeProvas || turma.provasCount || 0}</div>
                    <div style="font-size: 0.85rem; color: #6b7280;">Provas</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 1.8rem; font-weight: bold; color: ${corTurma};">${turma.disciplina ? '1' : '0'}</div>
                    <div style="font-size: 0.85rem; color: #6b7280;">Disciplinas</div>
                </div>
            </div>
        </div>
        
        ${turma.descricao ? `
        <div style="background: #f9fafb; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: ${corTurma};">
                <i class="fas fa-align-left"></i>
                <strong>Descrição</strong>
            </div>
            <p style="margin: 0; color: #4b5563; line-height: 1.6;">${turma.descricao}</p>
        </div>
        ` : ''}
        
        <div style="background: #f0f9ff; padding: 15px; border-radius: 8px; border-left: 3px solid #0ea5e9;">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: #0ea5e9;">
                <i class="fas fa-lightbulb"></i>
                <strong>Estatísticas da Turma</strong>
            </div>
            <ul style="margin: 0; padding-left: 20px; color: #0369a1;">
                <li>Média geral da turma: <strong>${turma.mediaGeral ? turma.mediaGeral.toFixed(1) : '--'}</strong></li>
                <li>Taxa de conclusão: <strong>${turma.taxaConclusao ? turma.taxaConclusao + '%' : '--'}</strong></li>
                <li>Próxima prova: <strong>${turma.proximaProva ? new Date(turma.proximaProva).toLocaleDateString('pt-BR') : 'Não agendada'}</strong></li>
            </ul>
        </div>
    `;
    
    document.getElementById('detalhesTurmaContent').innerHTML = content;
    mostrarModal('modalDetalhesTurma');
}
