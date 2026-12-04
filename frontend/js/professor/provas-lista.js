// frontend/js/professor/provas-lista.js

// ============================================
// GARANTIA GLOBAL (evita ReferenceError se outro script não definiu ainda)
// ============================================
if (typeof window.provasOriginais === 'undefined') {
    window.provasOriginais = [];
}

// ============================================
// APLICAR FILTROS DAS PROVAS
// ============================================
function aplicarFiltrosProvas() {
    console.log('🔍 Aplicando filtros...');
    
    const status = document.getElementById('filtroStatus')?.value || 'todos';
    const dificuldade = document.getElementById('filtroDificuldade')?.value || 'todas';
    const tipo = document.getElementById('filtroTipo')?.value || 'todos';
    const periodo = document.getElementById('filtroPeriodoProvas')?.value || 'todos';
    const turma = document.getElementById('filtroTurmaProvas')?.value || 'todas';
    const busca = document.getElementById('buscaProva')?.value.toLowerCase() || '';
    
    console.log('📊 Filtros selecionados:', { status, dificuldade, tipo, periodo, turma, busca });

    const lista = window.provasOriginais || [];
    
    if (!lista || lista.length === 0) {
        console.log('⚠️ Nenhuma prova cadastrada');
        
        const contador = document.getElementById('resultadosFiltrados');
        if (contador) contador.textContent = '0 resultados';
        
        const container = document.getElementById('listaProvas');
        if (container) {
            container.innerHTML = `
                <div style="
                    background: white;
                    border-radius: 24px;
                    padding: 60px 30px;
                    text-align: center;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
                    border: 1px solid #f0f0f0;
                    width: 100%;
                    box-sizing: border-box;
                    animation: fadeIn 0.5s ease-out;
                ">
                    <div style="
                        width: 100px;
                        height: 100px;
                        background: linear-gradient(135deg, #f3f4f6, #e5e7eb);
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        margin: 0 auto 25px;
                        font-size: 40px;
                        color: #9ca3af;
                    ">
                        <i class="fas fa-file-alt"></i>
                    </div>
                    
                    <h3 style="
                        color: #1f2937;
                        font-size: 1.8rem;
                        margin-bottom: 15px;
                        font-weight: 600;
                    ">
                        Nenhuma prova encontrada
                    </h3>
                    
                    <p style="
                        color: #6b7280;
                        max-width: 400px;
                        margin: 0 auto 25px;
                        font-size: 1rem;
                        line-height: 1.6;
                    ">
                        Você ainda não criou nenhuma prova. 
                        Comece criando sua primeira prova na aba 
                        <strong>"Nova Prova"</strong>.
                    </p>
                    
                    <div style="display: flex; gap: 15px; justify-content: center; flex-wrap: wrap;">
                        <button onclick="mostrarTab('nova-prova')" style="
                            padding: 14px 28px;
                            background: linear-gradient(135deg, #3b82f6, #1d4ed8);
                            color: white;
                            border: none;
                            border-radius: 40px;
                            font-weight: 600;
                            font-size: 1rem;
                            cursor: pointer;
                            display: inline-flex;
                            align-items: center;
                            gap: 10px;
                            transition: all 0.3s;
                            box-shadow: 0 10px 20px -5px rgba(59, 130, 246, 0.3);
                        ">
                            <i class="fas fa-plus-circle"></i>
                            Criar Primeira Prova
                        </button>
                        
                        <button onclick="recarregarProvas()" style="
                            padding: 14px 28px;
                            background: white;
                            color: #3b82f6;
                            border: 2px solid #3b82f620;
                            border-radius: 40px;
                            font-weight: 600;
                            font-size: 1rem;
                            cursor: pointer;
                            display: inline-flex;
                            align-items: center;
                            gap: 10px;
                            transition: all 0.3s;
                        ">
                            <i class="fas fa-sync-alt"></i>
                            Recarregar
                        </button>
                    </div>
                    
                    <div style="
                        margin-top: 30px;
                        padding: 20px;
                        background: #f9fafb;
                        border-radius: 16px;
                        max-width: 400px;
                        margin-left: auto;
                        margin-right: auto;
                    ">
                        <h4 style="color: #4b5563; margin-bottom: 10px; font-size: 0.95rem;">
                            <i class="fas fa-lightbulb" style="color: #f59e0b;"></i>
                            Dica Rápida
                        </h4>
                        <p style="color: #6b7280; font-size: 0.9rem; margin: 0;">
                            Use a IA para gerar provas automaticamente! 
                            Basta descrever o tema e escolher a quantidade de questões.
                        </p>
                    </div>
                </div>
                
                <style>
                    @keyframes fadeIn {
                        from {
                            opacity: 0;
                            transform: translateY(20px);
                        }
                        to {
                            opacity: 1;
                            transform: translateY(0);
                        }
                    }
                </style>
            `;
        }
        
        atualizarContadoresVazios();
        return;
    }
    
    let provasFiltradas = [...lista];
    
    if (status !== 'todos') {
        provasFiltradas = provasFiltradas.filter(p => {
            if (status === 'ativas') return p.status === 'ativa' && p.publicada === true;
            if (status === 'concluidas') return p.status === 'concluida' || p.cancelada === true;
            if (status === 'rascunhos') return p.publicada === false;
            if (status === 'canceladas') return p.cancelada === true;
            return true;
        });
    }
    
    if (dificuldade !== 'todas') {
        provasFiltradas = provasFiltradas.filter(p => 
            p.dificuldade === dificuldade
        );
    }
    
    if (tipo !== 'todos') {
        provasFiltradas = provasFiltradas.filter(p => {
            const tipoProva = p.tipoProva || (p.adaptada ? 'adaptada' : 'simples');
            if (tipo === 'adaptada') return tipoProva === 'adaptada' || p.adaptada === true;
            return tipoProva === tipo;
        });
    }
    
    if (periodo !== 'todos') {
        provasFiltradas = provasFiltradas.filter(p => 
            p.periodo === periodo || 
            (p.periodo && p.periodo.toString() === periodo)
        );
    }
    
    if (turma !== 'todas') {
        provasFiltradas = provasFiltradas.filter(p => {
            const turmaId = p.turma?.id || p.turmaId || '';
            return turmaId === turma;
        });
    }
    
    if (busca) {
        provasFiltradas = provasFiltradas.filter(p => {
            const titulo = (p.titulo || '').toLowerCase();
            const conteudo = (p.conteudo || '').toLowerCase();
            return titulo.includes(busca) || conteudo.includes(busca);
        });
    }
    
    console.log(`✅ ${provasFiltradas.length} provas encontradas`);
    
    const contador = document.getElementById('resultadosFiltrados');
    if (contador) contador.textContent = `${provasFiltradas.length} resultado${provasFiltradas.length !== 1 ? 's' : ''}`;
    
    if (provasFiltradas.length === 0) {
        const container = document.getElementById('listaProvas');
        if (container) {
            container.innerHTML = `
                <div style="
                    background: white;
                    border-radius: 24px;
                    padding: 50px 30px;
                    text-align: center;
                    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.05);
                    border: 1px solid #f0f0f0;
                ">
                    <div style="
                        width: 80px;
                        height: 80px;
                        background: #f3f4f6;
                        border-radius: 50%;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        margin: 0 auto 20px;
                        font-size: 32px;
                        color: #9ca3af;
                    ">
                        <i class="fas fa-filter"></i>
                    </div>
                    
                    <h3 style="color: #1f2937; font-size: 1.4rem; margin-bottom: 10px;">
                        Nenhuma prova corresponde aos filtros
                    </h3>
                    
                    <p style="color: #6b7280; max-width: 400px; margin: 0 auto 20px;">
                        Tente ajustar os filtros selecionados ou 
                        <button onclick="limparFiltrosProvas()" style="
                            background: none;
                            border: none;
                            color: #3b82f6;
                            text-decoration: underline;
                            cursor: pointer;
                            font-weight: 600;
                        ">limpar todos os filtros</button>.
                    </p>
                    
                    <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                        <button onclick="limparFiltrosProvas()" style="
                            padding: 12px 24px;
                            background: #3b82f6;
                            color: white;
                            border: none;
                            border-radius: 30px;
                            font-weight: 600;
                            cursor: pointer;
                            display: flex;
                            align-items: center;
                            gap: 8px;
                        ">
                            <i class="fas fa-eraser"></i> Limpar Filtros
                        </button>
                        
                        <button onclick="mostrarTab('nova-prova')" style="
                            padding: 12px 24px;
                            background: #10b981;
                            color: white;
                            border: none;
                            border-radius: 30px;
                            font-weight: 600;
                            cursor: pointer;
                            display: flex;
                            align-items: center;
                            gap: 8px;
                        ">
                            <i class="fas fa-plus-circle"></i> Nova Prova
                        </button>
                    </div>
                </div>
            `;
        }
        return;
    }
    
    if (typeof atualizarListaProvas === 'function') {
        atualizarListaProvas(provasFiltradas);
    }
}

function inicializarFiltrosCompletos() {
    console.log('🔧 Inicializando filtros de provas...');
    
    const filtros = [
        { id: 'filtroStatus', evento: 'change' },
        { id: 'filtroDificuldade', evento: 'change' },
        { id: 'filtroTipo', evento: 'change' },
        { id: 'filtroTurmaProvas', evento: 'change' },
        { id: 'buscaProva', evento: 'keyup' }
    ];
    
    filtros.forEach(filtro => {
        const elemento = document.getElementById(filtro.id);
        if (elemento) {
            elemento.removeEventListener(filtro.evento, window.aplicarFiltrosProvas);
            elemento.addEventListener(filtro.evento, window.aplicarFiltrosProvas);
            console.log(`   ✅ Listener ${filtro.evento} adicionado a #${filtro.id}`);
        }
    });
    
    if (typeof window.aplicarFiltrosProvas === 'function') {
        const originalFn = window.aplicarFiltrosProvas;
        window.aplicarFiltrosProvas = function() {
            originalFn();
            
            const contador = document.getElementById('resultadosFiltrados');
            if (contador) {
                contador.style.transition = 'all 0.3s';
                contador.style.transform = 'scale(1.1)';
                setTimeout(() => {
                    contador.style.transform = 'scale(1)';
                }, 200);
            }
        };
    }
}

function atualizarContadoresVazios() {
    const total = document.getElementById('totalProvasCount');
    const ativas = document.getElementById('ativasCount');
    const concluidas = document.getElementById('concluidasCount');
    const rascunhos = document.getElementById('rascunhosCount');
    
    if (total) total.textContent = '0';
    if (ativas) ativas.textContent = '0';
    if (concluidas) concluidas.textContent = '0';
    if (rascunhos) rascunhos.textContent = '0';
}

function recarregarProvas() {
    if (typeof carregarProvasProfessor === 'function') {
        carregarProvasProfessor();
    }
}

function atualizarContadoresProvas() {
    const total = document.getElementById('totalProvasCount');
    const ativas = document.getElementById('ativasCount');
    const concluidas = document.getElementById('concluidasCount');
    const rascunhos = document.getElementById('rascunhosCount');

    const lista = window.provasOriginais || [];
    
    if (total) total.textContent = lista.length;
    if (ativas) ativas.textContent = lista.filter(p => p.status === 'ativa' && p.publicada).length;
    if (concluidas) concluidas.textContent = lista.filter(p => p.status === 'concluida' || p.cancelada).length;
    if (rascunhos) rascunhos.textContent = lista.filter(p => !p.publicada).length;
}

function limparFiltrosProvas() {
    console.log('🧹 Limpando filtros...');
    
    document.getElementById('filtroStatus').value = 'todos';
    document.getElementById('filtroDificuldade').value = 'todas';
    document.getElementById('filtroTipo').value = 'todos';
    document.getElementById('filtroTurmaProvas').value = 'todas';
    document.getElementById('buscaProva').value = '';
    
    aplicarFiltrosProvas();
}

async function carregarProvasProfessor() {
    try {
        console.log('📚 Carregando provas do professor...');
        const token = localStorage.getItem('auth_token');
        
        // 🔥 CORREÇÃO: Força a requisição a trazer os rascunhos para que o front possa filtrar
        const response = await fetch('/api/professor/provas?rascunhos=true', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        
        if (data.success) {
            window.provasOriginais = data.provas || [];
            
            window.provasOriginais = window.provasOriginais.map(prova => ({
                ...prova,
                periodo: prova.periodo || '1'
            }));
            
            console.log(`✅ ${window.provasOriginais.length} provas carregadas (incluindo rascunhos)`);
            console.log('📊 Distribuição por período:', 
                window.provasOriginais.reduce((acc, p) => {
                    acc[p.periodo] = (acc[p.periodo] || 0) + 1;
                    return acc;
                }, {})
            );
            
            const filtroTurma = document.getElementById('filtroTurmaProvas');
            if (filtroTurma) {
                while (filtroTurma.options.length > 1) {
                    filtroTurma.remove(1);
                }
                
                const turmasMap = new Map();
                window.provasOriginais.forEach(p => {
                    if (p.turma?.id && p.turma?.nome && !turmasMap.has(p.turma.id)) {
                        turmasMap.set(p.turma.id, p.turma.nome);
                    }
                });
                
                turmasMap.forEach((nome, id) => {
                    const option = document.createElement('option');
                    option.value = id;
                    option.textContent = nome;
                    filtroTurma.appendChild(option);
                });
            }
            
            atualizarContadoresProvas();
            aplicarFiltrosProvas();
        }
    } catch (error) {
        console.error('❌ Erro ao carregar provas:', error);
    }
}

// ============================================
// EXCLUIR PROVA
// ============================================
let provaParaExcluir = null;

window.solicitarExclusaoProva = function(provaId, provaTitulo) {
    provaParaExcluir = provaId;
    
    let modal = document.getElementById('modalExcluirProva');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalExcluirProva';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 500px;">
                <div class="modal-header">
                    <h3 style="margin: 0; color: var(--gray-800);">
                        <i class="fas fa-exclamation-triangle"></i> Excluir Prova
                    </h3>
                    <button class="modal-close" onclick="fecharModal('modalExcluirProva')">&times;</button>
                </div>
                <div id="modalExcluirProvaConteudo" style="margin: 1.5rem 0; line-height: 1.6;">
                </div>
                <div style="display: flex; gap: 1rem; margin-top: 1.5rem;">
                    <button class="btn btn-danger" onclick="confirmarExclusaoProva()" style="flex: 1;">
                        <i class="fas fa-trash"></i> Excluir Prova
                    </button>
                    <button class="btn" onclick="fecharModal('modalExcluirProva')" style="flex: 1; background: var(--gray-200); color: var(--gray-700);">
                        <i class="fas fa-times"></i> Cancelar
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    
    document.getElementById('modalExcluirProvaConteudo').innerHTML = `
        <p>Tem certeza que deseja excluir a prova <strong>"${provaTitulo}"</strong>?</p>
        <div style="margin-top: 15px; padding: 15px; background: #fef2f2; border-radius: 8px; border-left: 4px solid #ef4444;">
            <i class="fas fa-exclamation-circle" style="color: #ef4444; margin-right: 10px;"></i>
            <div style="display: inline-block; vertical-align: middle;">
                <strong style="color: #7f1d1d;">Atenção:</strong> Esta ação não pode ser desfeita.
                <ul style="margin: 10px 0 0 20px; color: #7f1d1d;">
                    <li>Todos os dados da prova serão permanentemente removidos</li>
                    <li>Os resultados dos alunos serão perdidos</li>
                    <li>As questões associadas serão excluídas</li>
                    <li>Os alunos não poderão mais acessar esta prova</li>
                </ul>
            </div>
        </div>
    `;
    
    mostrarModal('modalExcluirProva');
};

async function confirmarExclusaoProva() {
    if (!provaParaExcluir) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ Nenhuma prova selecionada para exclusão', 'error');
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '🗑️ Excluindo prova...', 'info');
        
        const response = await fetch(`/api/professor/provas/${provaParaExcluir}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', `✅ ${data.message || 'Prova excluída com sucesso!'}`, 'success');
            fecharModal('modalExcluirProva');
            
            setTimeout(() => {
                carregarProvasProfessor();
            }, 2000);
            
        } else {
            throw new Error(data.error || 'Erro ao excluir prova');
        }
        
    } catch (error) {
        console.error('❌ Erro ao excluir prova:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
    
    provaParaExcluir = null;
}

function atualizarListaProvas(provas) {
    const listaProvas = document.getElementById('listaProvas');
    const mostrarAlertaGerala = document.getElementById('mostrarAlertaGeralMinhasProvas');
    
    if (!listaProvas) return;
    
    const botaoRascunhos = `
        <div style="margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center;">
            <h3 style="margin: 0; color: var(--gray-700);">
                <i class="fas fa-file-alt"></i> Minhas Provas
            </h3>
            <button onclick="alternarRascunhos()" id="btnToggleRascunhos" style="
                padding: 8px 16px;
                background: #f3f4f6;
                color: #6b7280;
                border: 1px solid #d1d5db;
                border-radius: 6px;
                cursor: pointer;
                font-weight: 600;
                display: flex;
                align-items: center;
                gap: 5px;
                font-size: 0.9rem;
            ">
                <i class="fas fa-eye-slash"></i> Mostrar Rascunhos
            </button>
        </div>
    `;
    
    if (mostrarAlertaGerala) {
        mostrarAlertaGerala.style.display = 'none';
    }
    
    if (!provas || provas.length === 0) {
        listaProvas.innerHTML = botaoRascunhos + `
            <div class="empty-state">
                <i class="fas fa-file-alt" style="font-size: 3rem; margin-bottom: 15px;"></i>
                <h3>Nenhuma prova criada</h3>
                <p>Você ainda não criou nenhuma prova. Crie sua primeira prova na aba "Nova Prova".</p>
            </div>
        `;
        return;
    }
    
    listaProvas.innerHTML = botaoRascunhos + provas.map(prova => {
        let statusClass = 'status-ativa';
        let statusText = 'Ativa';
        let statusIcon = 'fa-check-circle';
        
        // 🔥 CORREÇÃO: Adicionado o status de Rascunho
        if (prova.cancelada) {
            statusClass = 'status-inativa';
            statusText = 'Cancelada';
            statusIcon = 'fa-ban';
        } else if (prova.publicada === false) {
            statusClass = 'status-rascunho';
            statusText = 'Rascunho';
            statusIcon = 'fa-pencil-alt';
        } else if (prova.dataLimite && new Date(prova.dataLimite) < new Date()) {
            statusClass = 'status-concluida';
            statusText = 'Concluída';
            statusIcon = 'fa-check-double';
        }
        
        let dificuldadeColor = '#4f46e5';
        if (prova.dificuldade === 'facil') {
            dificuldadeColor = '#10b981';
        } else if (prova.dificuldade === 'dificil') {
            dificuldadeColor = '#ef4444';
        }
        
        const isAdaptada = prova.tipoProva === 'adaptada' || prova.adaptada === true;
        
        let badgeAdaptada = '';
        if (isAdaptada) {
            badgeAdaptada = `
                <span style="
                    background: linear-gradient(135deg, #2563eb, #1e40af);
                    color: white;
                    padding: 4px 12px;
                    border-radius: 20px;
                    font-size: 0.75rem;
                    font-weight: 600;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    margin-left: 10px;
                    border: 1px solid rgba(255,255,255,0.2);
                ">
                    <i class="fas fa-universal-access"></i>
                    Adaptada (3 alternativas)
                </span>
            `;
        }
        
        const formatarData = (dataString) => {
            if (!dataString) return 'Não disponível';
            try {
                const data = new Date(dataString);
                if (isNaN(data.getTime())) return 'Data inválida';
                return data.toLocaleDateString('pt-BR');
            } catch (error) {
                return 'Data inválida';
            }
        };
        
        const obterNomeTurma = () => {
            if (!prova.turma) return 'Sem turma';
            if (typeof prova.turma === 'string') return prova.turma;
            if (typeof prova.turma === 'object' && prova.turma !== null) {
                return prova.turma.nome || prova.turma.Nome || 'Turma sem nome';
            }
            return 'Sem turma';
        };
        
        const dataCriacao = formatarData(prova.dataCriacao);
        const dataLimite = formatarData(prova.dataLimite);
        const nomeTurma = obterNomeTurma();
        
        const mediaNotas = prova.mediaNotas || prova.mediaNotas === 0 ? 
            (typeof prova.mediaNotas === 'number' ? prova.mediaNotas.toFixed(1) : prova.mediaNotas) : 
            '0.0';
        
        const alunosRealizaram = prova.alunosRealizaram || prova.totalRealizados || 0;
        const totalAlunos = prova.totalAlunos || prova.totalAlunosTurma || 0;
        
        // 🔥 CORREÇÃO: Cores para o status Rascunho
        const bgStatus = statusClass === 'status-ativa' ? '#d1fae5' : 
                         statusClass === 'status-concluida' ? '#fef3c7' : 
                         statusClass === 'status-rascunho' ? '#e0e7ff' : '#f3f4f6';
        const txtStatus = statusClass === 'status-ativa' ? '#065f46' : 
                          statusClass === 'status-concluida' ? '#92400e' : 
                          statusClass === 'status-rascunho' ? '#3730a3' : '#6b7280';

        return `
            <div class="prova-card" style="
                background: white; 
                border-radius: 12px; 
                padding: 20px; 
                margin-bottom: 15px; 
                box-shadow: 0 3px 10px rgba(0,0,0,0.08); 
                border-left: 4px solid ${dificuldadeColor};
                ${isAdaptada ? 'background: linear-gradient(to right, #f0f9ff, white);' : ''}
            ">
                <div class="prova-header" style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 15px;">
                    <div>
                        <h3 class="prova-titulo" style="
                            font-size: 1.2rem; 
                            font-weight: 600; 
                            color: ${isAdaptada ? '#1e40af' : '#1f2937'}; 
                            margin: 0;
                            display: flex;
                            align-items: center;
                            flex-wrap: wrap;
                        ">
                            ${prova.titulo || 'Sem título'}
                            ${badgeAdaptada}
                        </h3>
                        <p style="color: #6b7280; margin: 5px 0; font-size: 0.9rem;">
                            ${prova.conteudo ? (prova.conteudo.length > 100 ? prova.conteudo.substring(0, 100) + '...' : prova.conteudo) : 'Sem conteúdo'}
                        </p>
                    </div>
                    <div>
                        <span class="prova-status ${statusClass}" style="
                            display: inline-flex; 
                            align-items: center; 
                            gap: 5px; 
                            padding: 5px 10px; 
                            border-radius: 20px; 
                            font-size: 0.85rem; 
                            font-weight: 600; 
                            background: ${bgStatus}; 
                            color: ${txtStatus};
                        ">
                            <i class="fas ${statusIcon}"></i> ${statusText}
                        </span>
                    </div>
                </div>
                
                <div class="prova-info" style="
                    display: grid; 
                    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); 
                    gap: 10px; 
                    margin-bottom: 15px; 
                    font-size: 0.9rem; 
                    color: #6b7280;
                ">
                    <div class="prova-info-item" style="display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-question-circle"></i>
                        <span><strong>${prova.quantidadeQuestoes || 0}</strong> questões</span>
                    </div>
                    
                    <div class="prova-info-item" style="display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-calendar-week"></i>
                        <span><strong>${prova.periodo ? prova.periodo + 'º Período' : '1º Período'}</strong></span>
                    </div>
                    
                    <div class="prova-info-item" style="display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-school"></i>
                        <span>${nomeTurma}</span>
                    </div>
                    <div class="prova-info-item" style="display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-users"></i>
                        <span><strong>${alunosRealizaram}/${totalAlunos}</strong> alunos</span>
                    </div>
                    <div class="prova-info-item" style="display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-chart-line"></i>
                        <span>Média: <strong>${mediaNotas}</strong></span>
                    </div>
                    ${isAdaptada ? `
                    <div class="prova-info-item" style="display: flex; align-items: center; gap: 5px;">
                        <i class="fas fa-list-ol" style="color: #2563eb;"></i>
                        <span><strong>3</strong> alternativas</span>
                    </div>
                    ` : ''}
                </div>
                
                <div class="prova-datas" style="
                    display: flex; 
                    justify-content: space-between; 
                    font-size: 0.8rem; 
                    color: #6b7280; 
                    margin-bottom: 15px;
                ">
                    <div>
                        <i class="fas fa-calendar-plus"></i> Criada: ${dataCriacao}
                    </div>
                    <div>
                        <i class="fas fa-calendar-times"></i> Limite: ${dataLimite}
                    </div>
                </div>
                
                <div style="
                    margin-bottom: 15px;
                    padding: 12px;
                    background: #f3f4f6;
                    border-radius: 8px;
                    font-size: 0.85rem;
                    color: #4b5563;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    border-left: 3px solid #6b7280;
                ">
                    <i class="fas fa-calendar-week" style="color: #4b5563;"></i>
                    <span>
                        <strong>Período letivo:</strong> ${prova.periodo ? prova.periodo + 'º Período' : '1º Período'}
                    </span>
                </div>
                
                ${isAdaptada ? `
                <div style="
                    margin-bottom: 15px;
                    padding: 12px;
                    background: #dbeafe;
                    border-radius: 8px;
                    font-size: 0.85rem;
                    color: #1e40af;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    border-left: 3px solid #2563eb;
                ">
                    <i class="fas fa-universal-access"></i>
                    <span>
                        <strong>Prova adaptada:</strong> Será enviada apenas para alunos com necessidades de acessibilidade.
                        ${prova.totalAlunosAlvo ? `${prova.totalAlunosAlvo} aluno(s) nesta turma.` : ''}
                    </span>
                </div>
                ` : ''}
                
                <div class="prova-actions" style="display: flex; gap: 10px; margin-top: 15px; flex-wrap: wrap;">
                    <button class="btn-ver-prova" onclick="verResultadosProva('${prova.id}')" style="
                        background: #4f46e5; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-chart-bar"></i> Ver Resultados
                    </button>
                    
                    <button class="btn-visualizar-prova" onclick="visualizarProva('${prova.id}')" style="
                        background: #10b981; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-eye"></i> Visualizar
                    </button>
                    
                    <button class="btn-editar-prova" onclick="editarProvaProfessor('${prova.id}')" style="
                        background: #f59e0b; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-edit"></i> Editar
                    </button>
                    
                    ${prova.codigo ? `
                    <button class="btn-compartilhar-prova" onclick="compartilharProva('${prova.codigo}')" style="
                        background: #8b5cf6; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-share-alt"></i> Código: ${prova.codigo}
                    </button>
                    ` : ''}
                    
                    ${prova.alunosRealizaram > 0 ? `
                    <button class="btn-liberar-notas" onclick="liberarTodasNotas('${prova.id}', '${prova.titulo.replace(/'/g, "\\'")}')" style="
                        background: #f59e0b; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-unlock"></i> Liberar Notas
                    </button>
                    <button class="btn-prova-corrigida" onclick="abrirProvaCorrigida('${prova.id}')" style="
                        background: #f59e0b; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-file-check"></i> Prova Corrigida
                    </button>
                    ` : ''}
                    
                    ${prova.publicada === false ? `
                    <button class="btn-publicar-prova" onclick="publicarProvaDaLista('${prova.id}')" style="
                        background: #10b981; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-paper-plane"></i> Publicar
                    </button>
                    ` : ''}

                    <button class="btn-excluir-prova" onclick="solicitarExclusaoProva('${prova.id}', '${prova.titulo.replace(/'/g, "\\'")}')" style="
                        background: #ef4444; 
                        color: white; 
                        border: none; 
                        padding: 8px 16px; 
                        border-radius: 6px; 
                        cursor: pointer; 
                        font-weight: 600; 
                        display: flex; 
                        align-items: center; 
                        gap: 5px; 
                        font-size: 0.9rem;
                    ">
                        <i class="fas fa-trash"></i> Excluir
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

window.filtrarProvasAdaptadas = function() {
    const listaProvas = document.getElementById('listaProvas');
    const cards = document.querySelectorAll('.prova-card, .prova-card-adaptada');
    let count = 0;
    
    cards.forEach(card => {
        const isAdaptada = card.classList.contains('prova-card-adaptada') || 
                        card.querySelector('.prova-adaptada-badge');
        
        if (isAdaptada) {
            card.style.display = 'block';
            count++;
        } else {
            card.style.display = 'none';
        }
    });
    
    if (count === 0) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '📋 Nenhuma prova adaptada encontrada', 'info');
    }
    
    const btn = document.getElementById('btnFiltrarAdaptadas');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-universal-access"></i> Mostrando Adaptadas';
        btn.onclick = mostrarTodasProvas;
    }
};

window.mostrarTodasProvas = function() {
    const cards = document.querySelectorAll('.prova-card, .prova-card-adaptada');
    cards.forEach(card => {
        card.style.display = 'block';
    });
    
    const btn = document.getElementById('btnFiltrarAdaptadas');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-universal-access"></i> Ver Adaptadas';
        btn.onclick = filtrarProvasAdaptadas;
    }
};

window.verResultadosProva = function(provaId) {
    window.location.href = `resultados.html?provaId=${provaId}&tipo=professor`;
};

window.compartilharProva = function(codigoProva) {
    if (!codigoProva || codigoProva === '') {
        mostrarAlertaGeral('Esta prova não tem código disponível');
        return;
    }
    
    navigator.clipboard.writeText(codigoProva)
        .then(() => {
            mostrarAlertaGeral(`✅ Código ${codigoProva} copiado para a área de transferência!`);
        })
        .catch(err => {
            mostrarAlertaGeral(`📋 Código: ${codigoProva}`);
        });
};

// ============================================
// PUBLICAR PROVA — versão da LISTA (nome ÚNICO para não colidir com nova-prova.js)
// ============================================
// 🔥 IMPORTANTE: NÃO renomeie para "publicarProva".
// O nome "publicarProva" é dono em nova-prova.js (multi-turma, sem provaId).
// Aqui é a versão para publicar UMA prova individual a partir da lista.
window.publicarProvaDaLista = async function(provaId) {
    if (!provaId) {
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '❌ ID da prova não encontrado.', 'error');
        return;
    }

    if (!confirm('Deseja realmente publicar esta prova? Após publicada, os alunos poderão acessá-la.')) {
        return;
    }

    try {
        const token = localStorage.getItem('auth_token');
        
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', '🚀 Publicando prova...', 'info');

        // 🔥 CORREÇÃO: Seu backend usa POST na rota /api/professor/provas/:provaId/publicar
        const response = await fetch(`/api/professor/provas/${provaId}/publicar`, {
            method: 'POST', 
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        // 🔥 CORREÇÃO: Tratamento para evitar erro se a resposta não for JSON
        const contentType = response.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
            throw new Error(`Erro no servidor (Status: ${response.status}). Verifique o console do backend.`);
        }

        const data = await response.json();

        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralMinhasProvas', `✅ ${data.message || 'Prova publicada com sucesso!'}`, 'success');
            
            setTimeout(() => {
                carregarProvasProfessor();
            }, 1500);
        } else {
            throw new Error(data.error || 'Erro ao publicar prova');
        }
    } catch (error) {
        console.error('❌ Erro ao publicar prova:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasProvas', `❌ Erro: ${error.message}`, 'error');
    }
};

let mostrandoRascunhos = true; // 🔥 CORREÇÃO: Inicia como true para exibir rascunhos no início

function alternarRascunhos() {
    mostrandoRascunhos = !mostrandoRascunhos;
    
    const btn = document.getElementById('btnToggleRascunhos');
    if (btn) {
        if (mostrandoRascunhos) {
            btn.innerHTML = '<i class="fas fa-eye-slash"></i> Ocultar Rascunhos';
            btn.style.background = '#dbeafe';
            btn.style.color = '#1e40af';
            btn.style.borderColor = '#93c5fd';
        } else {
            btn.innerHTML = '<i class="fas fa-eye-slash"></i> Mostrar Rascunhos';
            btn.style.background = '#f3f4f6';
            btn.style.color = '#6b7280';
            btn.style.borderColor = '#d1d5db';
        }
    }
    
    // 🔥 CORREÇÃO: Em vez de buscar do servidor, apenas filtramos a lista local
    aplicarFiltrosProvas();
}

// ============================================
// ORGANIZAÇÃO DOS FILTROS - VERSÃO SIMPLES E FUNCIONAL
// ============================================
// 🔥 CORREÇÃO CRÍTICA: todo o IIFE foi embrulhado em try/catch E cada função
// interna tem guardas. Se `#minhas-provas` ainda não existir (DOM não pronto ou
// outra aba ativa), nada quebra — o arquivo NÃO aborta.
// ============================================
(function() {
    try {
        let filtrosOrganizados = false;
        
        function isMobile() {
            return window.innerWidth < 768;
        }

        function getAbaMinhasProvas() {
            return document.getElementById('minhas-provas');
        }
        
        function organizarFiltrosMobile() {
            try {
                if (!isMobile()) {
                    restaurarFiltrosOriginal();
                    return;
                }
                
                if (filtrosOrganizados) return;

                const aba = getAbaMinhasProvas();
                if (!aba) return; // DOM ainda não tem a aba — não faz nada
                
                console.log('📱 Criando filtros mobile...');
                
                let filtrosCard = null;
                
                const possiveisCards = aba.querySelectorAll(':scope > div');
                for (let card of possiveisCards) {
                    if (card.querySelector('#filtroStatus') || 
                        card.querySelector('#filtroDificuldade') ||
                        card.innerHTML.includes('Filtros Inteligentes')) {
                        filtrosCard = card;
                        break;
                    }
                }
                
                if (!filtrosCard) {
                    console.log('⚠️ Card não encontrado, criando novo...');
                    filtrosCard = document.createElement('div');
                    filtrosCard.style.cssText = `
                        background: white;
                        border-radius: 24px;
                        padding: 20px;
                        margin: 20px;
                        box-shadow: 0 4px 6px rgba(0,0,0,0.05);
                    `;
                    
                    const heroSection = aba.querySelector('.provas-hero');
                    if (heroSection) {
                        heroSection.insertAdjacentElement('afterend', filtrosCard);
                    } else {
                        aba.insertBefore(filtrosCard, aba.firstChild);
                    }
                }
                
                if (!window.originalFiltrosHTML) {
                    window.originalFiltrosHTML = filtrosCard.innerHTML;
                }
                
                const filtroStatus = document.getElementById('filtroStatus');
                const filtroDificuldade = document.getElementById('filtroDificuldade');
                const filtroTipo = document.getElementById('filtroTipo');
                const filtroPeriodo = document.getElementById('filtroPeriodoProvas');
                const filtroTurma = document.getElementById('filtroTurmaProvas');
                const buscaInput = document.getElementById('buscaProva');
                
                filtrosCard.innerHTML = '';
                filtrosCard.style.padding = '16px';
                
                const contador = document.getElementById('resultadosFiltrados');
                const contadorValor = contador ? contador.textContent : '0';
                
                filtrosCard.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 2px solid #e5e7eb;">
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-filter" style="color: #4f46e5;"></i>
                            <span style="font-weight: 700;">Filtros</span>
                            <span id="mobileContadorFiltros" style="background: #4f46e5; color: white; padding: 2px 10px; border-radius: 20px; font-size: 12px;">${contadorValor}</span>
                        </div>
                        <button id="refreshFiltrosBtn" style="background: none; border: none; color: #6b7280; cursor: pointer;">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                    </div>
                    
                    <div class="filtro-mobile-item" data-filtro="status" style="margin-bottom: 12px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                        <div class="filtro-mobile-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; cursor: pointer;">
                            <div><i class="fas fa-circle" style="color: #3b82f6;"></i> <strong>Status da Prova</strong></div>
                            <i class="fas fa-chevron-down" style="transition: transform 0.3s;"></i>
                        </div>
                        <div class="filtro-mobile-body" style="padding: 0 12px; max-height: 0; overflow: hidden; transition: max-height 0.3s;">
                            <div id="status-wrapper" style="padding: 12px 0;"></div>
                        </div>
                    </div>
                    
                    <div class="filtro-mobile-item" data-filtro="dificuldade" style="margin-bottom: 12px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                        <div class="filtro-mobile-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; cursor: pointer;">
                            <div><i class="fas fa-chart-line" style="color: #f59e0b;"></i> <strong>Dificuldade</strong></div>
                            <i class="fas fa-chevron-down" style="transition: transform 0.3s;"></i>
                        </div>
                        <div class="filtro-mobile-body" style="padding: 0 12px; max-height: 0; overflow: hidden; transition: max-height 0.3s;">
                            <div id="dificuldade-wrapper" style="padding: 12px 0;"></div>
                        </div>
                    </div>
                    
                    <div class="filtro-mobile-item" data-filtro="tipo" style="margin-bottom: 12px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                        <div class="filtro-mobile-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; cursor: pointer;">
                            <div><i class="fas fa-file-alt" style="color: #10b981;"></i> <strong>Tipo de Prova</strong></div>
                            <i class="fas fa-chevron-down" style="transition: transform 0.3s;"></i>
                        </div>
                        <div class="filtro-mobile-body" style="padding: 0 12px; max-height: 0; overflow: hidden; transition: max-height 0.3s;">
                            <div id="tipo-wrapper" style="padding: 12px 0;"></div>
                        </div>
                    </div>
                    
                    <div class="filtro-mobile-item" data-filtro="periodo" style="margin-bottom: 12px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                        <div class="filtro-mobile-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; cursor: pointer;">
                            <div><i class="fas fa-calendar-week" style="color: #8b5cf6;"></i> <strong>Período</strong></div>
                            <i class="fas fa-chevron-down" style="transition: transform 0.3s;"></i>
                        </div>
                        <div class="filtro-mobile-body" style="padding: 0 12px; max-height: 0; overflow: hidden; transition: max-height 0.3s;">
                            <div id="periodo-wrapper" style="padding: 12px 0;"></div>
                        </div>
                    </div>
                    
                    <div class="filtro-mobile-item" data-filtro="turma" style="margin-bottom: 12px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                        <div class="filtro-mobile-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; cursor: pointer;">
                            <div><i class="fas fa-school" style="color: #ec4899;"></i> <strong>Turma</strong></div>
                            <i class="fas fa-chevron-down" style="transition: transform 0.3s;"></i>
                        </div>
                        <div class="filtro-mobile-body" style="padding: 0 12px; max-height: 0; overflow: hidden; transition: max-height 0.3s;">
                            <div id="turma-wrapper" style="padding: 12px 0;"></div>
                        </div>
                    </div>
                    
                    <div class="filtro-mobile-item" data-filtro="busca" style="margin-bottom: 12px; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
                        <div class="filtro-mobile-header" style="display: flex; justify-content: space-between; align-items: center; padding: 12px; background: #f8fafc; cursor: pointer;">
                            <div><i class="fas fa-search" style="color: #6b7280;"></i> <strong>Busca Rápida</strong></div>
                            <i class="fas fa-chevron-down" style="transition: transform 0.3s;"></i>
                        </div>
                        <div class="filtro-mobile-body" style="padding: 0 12px; max-height: 0; overflow: hidden; transition: max-height 0.3s;">
                            <div id="busca-wrapper" style="padding: 12px 0;"></div>
                        </div>
                    </div>
                    
                    <div style="margin-top: 16px; display: flex; gap: 10px;">
                        <button id="limparFiltrosMobileBtn" style="flex: 1; padding: 12px; background: #f3f4f6; border: none; border-radius: 30px; font-weight: 600; cursor: pointer;">
                            <i class="fas fa-eraser"></i> Limpar
                        </button>
                        <button id="exportarFiltrosMobileBtn" style="flex: 1; padding: 12px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 30px; font-weight: 600; cursor: pointer;">
                            <i class="fas fa-download"></i> Exportar
                        </button>
                    </div>
                `;
                
                if (filtroStatus && document.getElementById('status-wrapper')) document.getElementById('status-wrapper').appendChild(filtroStatus.cloneNode(true));
                if (filtroDificuldade && document.getElementById('dificuldade-wrapper')) document.getElementById('dificuldade-wrapper').appendChild(filtroDificuldade.cloneNode(true));
                if (filtroTipo && document.getElementById('tipo-wrapper')) document.getElementById('tipo-wrapper').appendChild(filtroTipo.cloneNode(true));
                if (filtroPeriodo && document.getElementById('periodo-wrapper')) document.getElementById('periodo-wrapper').appendChild(filtroPeriodo.cloneNode(true));
                if (filtroTurma && document.getElementById('turma-wrapper')) document.getElementById('turma-wrapper').appendChild(filtroTurma.cloneNode(true));
                if (buscaInput && document.getElementById('busca-wrapper')) {
                    const buscaClone = buscaInput.cloneNode(true);
                    buscaClone.style.width = '100%';
                    buscaClone.style.padding = '10px';
                    buscaClone.style.border = '2px solid #e5e7eb';
                    buscaClone.style.borderRadius = '8px';
                    document.getElementById('busca-wrapper').appendChild(buscaClone);
                }
                
                filtrosCard.querySelectorAll('.filtro-mobile-item').forEach(item => {
                    const header = item.querySelector('.filtro-mobile-header');
                    const body = item.querySelector('.filtro-mobile-body');
                    if (!header || !body) return;
                    const icon = header.querySelector('.fa-chevron-down');
                    
                    header.addEventListener('click', () => {
                        const isOpen = body.style.maxHeight !== '0px' && body.style.maxHeight !== '';
                        if (isOpen) {
                            body.style.maxHeight = '0px';
                            body.style.padding = '0 12px';
                            if (icon) icon.style.transform = 'rotate(0deg)';
                        } else {
                            body.style.maxHeight = body.scrollHeight + 'px';
                            body.style.padding = '12px';
                            if (icon) icon.style.transform = 'rotate(180deg)';
                        }
                    });
                });
                
                const novosSelects = filtrosCard.querySelectorAll('select');
                novosSelects.forEach(novoSelect => {
                    const nomeOriginal = novoSelect.id;
                    if (nomeOriginal) {
                        const original = document.getElementById(nomeOriginal);
                        if (original) {
                            novoSelect.value = original.value;
                            novoSelect.addEventListener('change', function() {
                                original.value = this.value;
                                if (typeof aplicarFiltrosProvas === 'function') {
                                    aplicarFiltrosProvas();
                                }
                            });
                        }
                    }
                });
                
                const novaBusca = filtrosCard.querySelector('#buscaProva');
                if (novaBusca && buscaInput) {
                    novaBusca.value = buscaInput.value;
                    novaBusca.addEventListener('input', function() {
                        buscaInput.value = this.value;
                        if (typeof aplicarFiltrosProvas === 'function') {
                            aplicarFiltrosProvas();
                        }
                    });
                }
                
                document.getElementById('limparFiltrosMobileBtn')?.addEventListener('click', () => {
                    if (typeof limparFiltrosProvas === 'function') {
                        limparFiltrosProvas();
                    }
                });
                
                document.getElementById('exportarFiltrosMobileBtn')?.addEventListener('click', () => {
                    if (typeof mostrarOpcoesExportacao === 'function') {
                        mostrarOpcoesExportacao();
                    }
                });
                
                document.getElementById('refreshFiltrosBtn')?.addEventListener('click', () => {
                    if (typeof carregarProvasProfessor === 'function') {
                        carregarProvasProfessor();
                    }
                });
                
                function atualizarContador() {
                    const contadorOriginal = document.getElementById('resultadosFiltrados');
                    const mobileContador = document.getElementById('mobileContadorFiltros');
                    if (contadorOriginal && mobileContador) {
                        mobileContador.textContent = contadorOriginal.textContent;
                    }
                }
                
                const observer = new MutationObserver(atualizarContador);
                const contadorElement = document.getElementById('resultadosFiltrados');
                if (contadorElement) {
                    observer.observe(contadorElement, { childList: true, subtree: true, characterData: true });
                }
                
                filtrosOrganizados = true;
                console.log('✅ Filtros mobile criados com sucesso!');
            } catch (err) {
                console.error('❌ [organizarFiltrosMobile] erro isolado:', err);
            }
        }
        
        function restaurarFiltrosOriginal() {
            try {
                if (isMobile()) return;
                if (!window.originalFiltrosHTML) return;
                const aba = getAbaMinhasProvas();
                if (!aba) return;
                const card = aba.querySelector('.filtros-card, div[style*="border-radius: 24px"][style*="padding: 20px"]');
                if (card && window.originalFiltrosHTML) {
                    card.innerHTML = window.originalFiltrosHTML;
                    filtrosOrganizados = false;
                    console.log('💻 Filtros restaurados para desktop');
                }
            } catch (err) {
                console.error('❌ [restaurarFiltrosOriginal] erro isolado:', err);
            }
        }
        
        // Registro seguro dos handlers (não depende de DOMContentLoaded síncrono)
        function agendar() {
            setTimeout(() => {
                try { organizarFiltrosMobile(); } catch (e) { /* já tratado */ }
            }, 1000);
        }
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', agendar, { once: true });
        } else {
            agendar();
        }
        
        window.addEventListener('resize', () => setTimeout(() => {
            try {
                if (isMobile()) {
                    if (!filtrosOrganizados) organizarFiltrosMobile();
                } else {
                    restaurarFiltrosOriginal();
                }
            } catch (e) { /* silencioso */ }
        }, 200));

        // Observa quando a aba "minhas-provas" fica ativa
        const aba = getAbaMinhasProvas();
        if (aba) {
            const observerAba = new MutationObserver(() => {
                if (aba.classList.contains('active')) {
                    setTimeout(() => {
                        try { organizarFiltrosMobile(); } catch (e) { /* silencioso */ }
                    }, 500);
                }
            });
            observerAba.observe(aba, { attributes: true, attributeFilter: ['class'] });
        }
    } catch (err) {
        // Nunca deixa o IIFE derrubar o arquivo
        console.error('❌ [organizador-filtros-mobile] erro fatal isolado:', err);
    }
})();

// ============================================
// Bootstrap dos listeners de filtro (seguro)
// ============================================
(function () {
    try {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function () {
                try { inicializarFiltrosCompletos(); } catch (e) { console.error('❌ inicializarFiltrosCompletos:', e); }
            }, { once: true });
        } else {
            inicializarFiltrosCompletos();
        }
    } catch (e) {
        console.error('❌ bootstrap provas-lista.js:', e);
    }
})();

console.log('✅ provas-lista.js carregado');