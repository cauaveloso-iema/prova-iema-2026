// frontend/js/professor/turmas.js (extraído de index.js)

function limparFormularioTurma() {
    document.getElementById('formNovaTurma').reset();
    const btn = document.querySelector('button[onclick="limparFormularioTurma()"]');
    btn.style.backgroundColor = '#e5e7eb';
    setTimeout(() => {
        btn.style.backgroundColor = '#f3f4f6';
    }, 200);
}

// ============================================
// CARREGAR EIXOS DO BANCO PARA O SELECT
// ============================================
async function carregarEixosParaSelect() {
    try {
        console.log('📥 Carregando eixos do banco de dados...');
        
        const token = localStorage.getItem('auth_token');
        
        if (!token) {
            console.error('❌ Token não encontrado');
            mostrarAlerta('mostrarAlertaGeralTurma', '❌ Sessão expirada. Faça login novamente.', 'error');
            return [];
        }
        
        const selectEixo = document.getElementById('eixoTurma');
        if (!selectEixo) {
            console.warn('⚠️ Select #eixoTurma não encontrado no DOM');
            return [];
        }
        
        // Estado de "carregando"
        selectEixo.innerHTML = '<option value="">⏳ Carregando eixos...</option>';
        selectEixo.disabled = true;
        
        // ✅ ROTA CORRETA (professor)
        const response = await fetch('/api/professor/eixos', {
            headers: { 
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error(`Erro HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(data.error || 'Erro ao carregar eixos');
        }
        
        // 🔥 Se o backend retornou 0 eixos, avisa o usuário (SEM fallback)
        if (!data.eixos || data.eixos.length === 0) {
            console.warn('⚠️ Nenhum eixo cadastrado no banco de dados');
            
            selectEixo.innerHTML = `
                <option value="">⚠️ Nenhum eixo cadastrado no sistema</option>
            `;
            selectEixo.disabled = true;
            
            mostrarAlerta(
                'mostrarAlertaGeralTurma', 
                '⚠️ Nenhum eixo cadastrado no sistema. Entre em contato com o administrador para cadastrar os eixos antes de criar turmas.', 
                'warning'
            );
            
            return [];
        }
        
        // 🔥 Popular select com os eixos DO BANCO
        selectEixo.innerHTML = '<option value="">Selecione um eixo...</option>';
        
        data.eixos.forEach(eixo => {
            const option = document.createElement('option');
            option.value = eixo.nome;
            option.textContent = eixo.label || eixo.nome;
            option.style.borderLeft = `3px solid ${eixo.cor || '#667eea'}`;
            option.style.padding = '5px 10px';
            option.style.marginBottom = '2px';
            option.dataset.cor = eixo.cor || '#667eea';
            option.dataset.icone = eixo.icone || 'fa-graduation-cap';
            selectEixo.appendChild(option);
        });
        
        selectEixo.disabled = false;
        
        console.log(`✅ ${data.eixos.length} eixos carregados do banco de dados:`);
        data.eixos.forEach(e => {
            console.log(`   • ${e.label || e.nome} (${e.nome})`);
        });
        
        return data.eixos;
        
    } catch (error) {
        console.error('❌ Erro ao carregar eixos do banco:', error);
        
        const selectEixo = document.getElementById('eixoTurma');
        if (selectEixo) {
            selectEixo.innerHTML = `
                <option value="">❌ Erro ao carregar eixos</option>
            `;
            selectEixo.disabled = true;
        }
        
        mostrarAlerta(
            'mostrarAlertaGeralTurma', 
            `❌ Erro ao carregar eixos do banco: ${error.message}. Verifique sua conexão.`, 
            'error'
        );
        
        return [];
    }
}

async function carregarTurmasProfessor() {
    try {
        const token = localStorage.getItem('auth_token');
        
        console.log('📚 Carregando turmas do professor...');
        
        // 🔥 Cache com TTL
        const agora = Date.now();
        if (turmasProfessorCache.dados.length > 0 && 
            (agora - turmasProfessorCache.timestamp) < turmasProfessorCache.TTL) {
            console.log('📦 Usando cache de turmas');
            turmasProfessor = turmasProfessorCache.dados;
            atualizarSelectTurmas();
            atualizarListaTurmas();
            atualizarEstatisticasTurmas();
            return;
        }
        
        const response = await fetch('/api/professor/turmas', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            let turmas = data.turmas || [];
            
            console.log(`✅ ${turmas.length} turmas recebidas da API`);
            
            // 🔥 FILTRO DO CLIENTE — agora com a função corrigida
            if (usuario && usuario.id && usuario.role !== 'admin' && usuario.role !== 'super_admin') {
                const turmasAntes = turmas.length;
                turmas = turmas.filter(t => turmaPertenceAoProfessor(t, usuario));
                
                if (turmas.length !== turmasAntes) {
                    console.log(`🔍 Filtro cliente: ${turmasAntes} → ${turmas.length}`);
                } else {
                    console.log(`✅ Filtro cliente: todas as ${turmasAntes} turmas passaram`);
                }
            }
            
            // 🔥 Ordenar: eixo do professor primeiro
            if (usuario && usuario.eixo) {
                turmas.sort((a, b) => {
                    const aMatch = a.eixo === usuario.eixo ? 0 : 1;
                    const bMatch = b.eixo === usuario.eixo ? 0 : 1;
                    if (aMatch !== bMatch) return aMatch - bMatch;
                    return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
                });
                console.log(`🎯 Turmas do eixo "${usuario.eixo}" priorizadas`);
            } else {
                turmas.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
            }
            
            turmasProfessor = turmas;
            
            // Atualizar cache
            turmasProfessorCache.dados = turmas;
            turmasProfessorCache.timestamp = agora;
            
            atualizarSelectTurmas();
            atualizarListaTurmas();
            atualizarEstatisticasTurmas();
        } else {
            throw new Error(data.error || 'Erro ao carregar turmas');
        }
        
    } catch (error) {
        console.error('Erro ao carregar turmas:', error);
        
        if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '❌ Erro de conexão com o servidor. Verifique sua internet.', 'error');
        } else {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '❌ Erro ao carregar turmas: ' + error.message, 'error');
        }
    }
}

// ============================================
// 🆕 CARREGAR EIXOS DO PROFESSOR
// ============================================
async function carregarEixosProfessor() {
    if (eixosProfessorCache && eixosProfessorCache.length > 0) {
        return eixosProfessorCache;
    }

    try {
        const token = localStorage.getItem('auth_token');
        
        // 🔥 Rota liberada para professor
        const response = await fetch('/api/professor/eixos', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            console.error(`❌ Erro HTTP ${response.status} ao carregar eixos`);
            return [];
        }

        const data = await response.json();

        if (data.success && Array.isArray(data.eixos)) {
            eixosProfessorCache = data.eixos.map(e => ({
                _id: e._id,
                nome: e.nome,
                label: e.label || e.nome,
                cor: e.cor || '#667eea',
                icone: e.icone || 'fa-graduation-cap',
                descricao: e.descricao || ''
            }));

            console.log(`✅ ${eixosProfessorCache.length} eixos carregados para o professor`);
            return eixosProfessorCache;
        }

        console.warn('⚠️ Resposta sem eixos válidos:', data);
        return [];

    } catch (error) {
        console.error('❌ Erro ao carregar eixos:', error);
        return [];
    }
}

// ============================================
// 🆕 LIMPAR CACHE DE TURMAS
// ============================================
function limparCacheTurmasProfessor() {
    turmasProfessorCache = {
        dados: [],
        timestamp: 0,
        TTL: 30000
    };
    console.log('🔄 Cache de turmas do professor limpo');
}

// ============================================
// 🆕 VALIDAR SE TURMA PERTENCE AO PROFESSOR
// ============================================
function turmaPertenceAoProfessor(turma, professor) {
    if (!turma || !professor) return false;

    const professorId = String(professor.id || professor._id || professor.userId || '');
    if (!professorId) return false;

    // 🔥 Extrair o ID do professor da turma, considerando que pode ser:
    //    - String direta: "6a997..."
    //    - ObjectId do Mongo
    //    - Objeto populado: { _id: "6a997...", nome: "...", email: "..." }
    let turmaProfessorId = null;

    if (turma.professorId) {
        if (typeof turma.professorId === 'object') {
            // Objeto populado → pegar ._id ou .id
            turmaProfessorId = turma.professorId._id || turma.professorId.id;
        } else {
            // String ou ObjectId
            turmaProfessorId = turma.professorId;
        }
    } else if (turma.professor) {
        if (typeof turma.professor === 'object') {
            turmaProfessorId = turma.professor._id || turma.professor.id;
        } else {
            turmaProfessorId = turma.professor;
        }
    } else if (turma.criadoPor) {
        turmaProfessorId = typeof turma.criadoPor === 'object' 
            ? (turma.criadoPor._id || turma.criadoPor.id) 
            : turma.criadoPor;
    } else if (turma.userId) {
        turmaProfessorId = turma.userId;
    } else if (turma.ownerId) {
        turmaProfessorId = turma.ownerId;
    }

    // Se a turma não tem professor definido, mas o professor é admin, aceitar
    if (!turmaProfessorId) {
        return professor.role === 'admin' || professor.role === 'super_admin';
    }

    return String(turmaProfessorId) === professorId;
}

// ============================================
// VER DETALHES DA TURMA
// ============================================
window.verTurma = async function(turmaId) {
    console.log(`🔍 [verTurma] Buscando turma: ${turmaId}`);
    
    try {
        const token = localStorage.getItem('auth_token');
        
        // ========== 1. ABRIR MODAL COM LOADING ==========
        let modal = document.getElementById('modalDetalhesTurma');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'modalDetalhesTurma';
            modal.style.cssText = `
                display: none;
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.6);
                z-index: 9999;
                align-items: center;
                justify-content: center;
                padding: 20px;
                box-sizing: border-box;
            `;
            document.body.appendChild(modal);
        }
        
        modal.innerHTML = `
            <div class="modal-content" style="
                background: white;
                border-radius: 24px;
                max-width: 750px;
                width: 100%;
                max-height: 90vh;
                overflow-y: auto;
                box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
            ">
                <div style="padding: 60px; text-align: center;">
                    <i class="fas fa-spinner fa-spin" style="font-size: 3rem; color: #667eea; margin-bottom: 20px;"></i>
                    <p style="color: #6b7280; font-size: 1rem;">Carregando informações da turma...</p>
                </div>
            </div>
        `;
        modal.style.display = 'flex';
        
        // ========== 2. 🔥 BUSCAR DE /api/professor/turmas ==========
        console.log('📡 Buscando /api/professor/turmas (rota que TEM alunosComAcessibilidade)...');
        
        const response = await fetch('/api/professor/turmas', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) {
            throw new Error(`Erro ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (!data.success || !data.turmas) {
            throw new Error('Erro ao carregar turmas');
        }
        
        // Encontrar a turma específica
        const turma = data.turmas.find(t => 
            String(t.id) === String(turmaId) || 
            String(t._id) === String(turmaId)
        );
        
        if (!turma) {
            throw new Error('Turma não encontrada');
        }
        
        console.log('📦 Turma encontrada:', turma);
        
        // ========== 3. USAR CAMPOS DO BACKEND DIRETAMENTE ==========
        const alunos = turma.alunos || [];
        const totalAlunos = turma.totalAlunos || alunos.length;
        const alunosComAcessibilidade = turma.alunosComAcessibilidade || 0;  // 🔥 AGORA É 1!
        const totalProvas = turma.totalProvas || 0;
        
        console.log('📊 Contadores (do backend):', {
            totalAlunos,
            alunosComAcessibilidade,  // ← VAI MOSTRAR 1
            totalProvas
        });
        
        // Provas
        const provas = turma.provas || [];
        const provasAtivas = provas.filter(p => p.publicada === true || p.status === 'ativa').length;
        
        // ========== 4. PROCESSAR DADOS VISUAIS ==========
        // Data
        let dataCriacao = 'Não disponível';
        if (turma.dataCriacao || turma.createdAt) {
            try {
                const date = new Date(turma.dataCriacao || turma.createdAt);
                if (!isNaN(date.getTime())) {
                    dataCriacao = date.toLocaleDateString('pt-BR');
                }
            } catch (e) {}
        }
        
        // Professor
        const professorNome = turma.professor?.nome || turma.professorNome || 'Não informado';
        const professorEmail = turma.professor?.email || '';
        const professorIniciais = professorNome.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        
        // Eixo (vem como objeto ou string)
        let eixoColor = '#667eea';
        let eixoBg = '#e0e7ff';
        let eixoIcon = 'fa-graduation-cap';
        let eixoLabel = 'Não definido';
        
        if (turma.eixo && typeof turma.eixo === 'object') {
            eixoColor = turma.eixo.cor || '#667eea';
            eixoIcon = turma.eixo.icone || 'fa-graduation-cap';
            eixoLabel = turma.eixo.label || turma.eixo.nome || 'Não definido';
        } else if (turma.eixo) {
            eixoLabel = turma.eixo;
            if (typeof eixosProfessorCache !== 'undefined' && eixosProfessorCache) {
                const enc = eixosProfessorCache.find(e => e.nome === turma.eixo);
                if (enc) {
                    eixoColor = enc.cor || '#667eea';
                    eixoIcon = enc.icone || 'fa-graduation-cap';
                    eixoLabel = enc.label || enc.nome;
                }
            }
        }
        eixoBg = `${eixoColor}20`;
        
        // ========== 5. HTML DOS ALUNOS ==========
        let alunosHTML = '';
        if (alunos.length > 0) {
            alunosHTML = alunos.map(aluno => {
                const nome = aluno.nome || 'Nome não disponível';
                const email = aluno.email || 'Sem email';
                const matricula = aluno.matricula || '';
                const iniciais = nome.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                const temAcessibilidade = aluno.precisaAcessibilidade === true;
                const isAtivo = aluno.ativo !== false;
                
                return `
                    <div style="
                        display: flex; align-items: center; gap: 12px;
                        padding: 12px; background: white; border-radius: 12px;
                        margin-bottom: 8px; border: 1px solid #e5e7eb;
                    ">
                        <div style="
                            width: 42px; height: 42px;
                            background: linear-gradient(135deg, ${eixoColor}, ${eixoColor}cc);
                            border-radius: 12px; display: flex; align-items: center; justify-content: center;
                            color: white; font-weight: 600; font-size: 14px; flex-shrink: 0;
                        ">
                            ${iniciais}
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <span style="font-weight: 600; color: #1f2937; font-size: 14px;">${nome}</span>
                                ${temAcessibilidade ? `
                                    <span style="background: #dbeafe; color: #1e40af; padding: 2px 8px; border-radius: 20px; font-size: 10px; font-weight: 600;">
                                        <i class="fas fa-wheelchair"></i> Acess.
                                    </span>
                                ` : ''}
                                ${!isAtivo ? `
                                    <span style="background: #fee2e2; color: #991b1b; padding: 2px 8px; border-radius: 20px; font-size: 10px; font-weight: 600;">
                                        Inativo
                                    </span>
                                ` : ''}
                            </div>
                            <div style="font-size: 12px; color: #6b7280; margin-top: 3px; display: flex; gap: 12px;">
                                <span><i class="fas fa-envelope"></i> ${email}</span>
                                ${matricula ? `<span><i class="fas fa-id-card"></i> ${matricula}</span>` : ''}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            alunosHTML = `
                <div style="text-align: center; padding: 40px 20px; background: #f9fafb; border-radius: 16px; border: 2px dashed #e5e7eb;">
                    <i class="fas fa-user-graduate" style="font-size: 2.5rem; color: #d1d5db; margin-bottom: 12px;"></i>
                    <p style="color: #6b7280; margin: 0; font-size: 14px;">Nenhum aluno matriculado</p>
                </div>
            `;
        }
        
        // ========== 6. HTML DAS PROVAS ==========
        let provasHTML = '';
        if (provas.length > 0) {
            provasHTML = provas.map(prova => {
                const isAtiva = prova.publicada === true || prova.status === 'ativa';
                const statusColor = isAtiva ? '#10b981' : '#6b7280';
                const statusBg = isAtiva ? '#d1fae5' : '#f3f4f6';
                const statusText = isAtiva ? 'Ativa' : 'Rascunho';
                
                return `
                    <div style="
                        display: flex; align-items: center; justify-content: space-between;
                        padding: 12px; background: white; border-radius: 12px;
                        margin-bottom: 8px; border: 1px solid #e5e7eb;
                    ">
                        <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: 0;">
                            <div style="
                                width: 40px; height: 40px; background: ${statusBg};
                                border-radius: 10px; display: flex; align-items: center; justify-content: center;
                                color: ${statusColor}; flex-shrink: 0;
                            ">
                                <i class="fas fa-file-alt"></i>
                            </div>
                            <div style="min-width: 0;">
                                <div style="font-weight: 600; color: #1f2937; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                    ${prova.titulo || 'Sem título'}
                                </div>
                            </div>
                        </div>
                        <span style="padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; background: ${statusBg}; color: ${statusColor};">
                            ${statusText}
                        </span>
                    </div>
                `;
            }).join('');
        } else {
            provasHTML = `
                <div style="text-align: center; padding: 40px 20px; background: #f9fafb; border-radius: 16px; border: 2px dashed #e5e7eb;">
                    <i class="fas fa-file-alt" style="font-size: 2.5rem; color: #d1d5db; margin-bottom: 12px;"></i>
                    <p style="color: #6b7280; margin: 0; font-size: 14px;">Nenhuma prova criada</p>
                </div>
            `;
        }
        
        // ========== 7. MONTAR MODAL ==========
        modal.querySelector('.modal-content').innerHTML = `
            <!-- HEADER -->
            <div style="
                position: sticky; top: 0;
                background: linear-gradient(135deg, ${eixoColor}, ${eixoColor}cc);
                z-index: 10; padding: 25px; border-radius: 24px 24px 0 0; color: white;
            ">
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div style="display: flex; align-items: center; gap: 16px;">
                        <div style="
                            width: 60px; height: 60px;
                            background: rgba(255,255,255,0.2);
                            border-radius: 18px;
                            display: flex; align-items: center; justify-content: center;
                            font-size: 28px;
                        ">
                            <i class="fas fa-school"></i>
                        </div>
                        <div>
                            <h2 style="margin: 0; font-size: 1.5rem; font-weight: 700;">
                                ${turma.nome || 'Turma sem nome'}
                            </h2>
                            <p style="margin: 6px 0 0 0; opacity: 0.9; font-size: 0.9rem;">
                                <i class="fas fa-book"></i> ${turma.disciplina || 'Disciplina não definida'}
                            </p>
                            ${turma.codigo ? `
                                <div style="
                                    display: inline-flex; align-items: center; gap: 6px;
                                    margin-top: 10px; padding: 4px 12px;
                                    background: rgba(255,255,255,0.2);
                                    border-radius: 20px; font-size: 12px; font-weight: 600;
                                ">
                                    <i class="fas fa-hashtag"></i> ${turma.codigo}
                                </div>
                            ` : ''}
                        </div>
                    </div>
                    <button onclick="document.getElementById('modalDetalhesTurma').style.display='none'" style="
                        background: rgba(255,255,255,0.2);
                        border: none; font-size: 1.5rem; cursor: pointer; color: white;
                        width: 42px; height: 42px;
                        display: flex; align-items: center; justify-content: center;
                        border-radius: 12px;
                    ">
                        &times;
                    </button>
                </div>
            </div>
            
            <!-- CORPO -->
            <div style="padding: 25px;">
                
                <!-- ESTATÍSTICAS -->
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 25px;">
                    <div style="background: ${eixoBg}; padding: 18px 12px; border-radius: 16px; text-align: center;">
                        <div style="font-size: 1.8rem; font-weight: 700; color: ${eixoColor};">${totalAlunos}</div>
                        <div style="font-size: 0.75rem; color: #6b7280; font-weight: 500; margin-top: 4px;">Alunos</div>
                    </div>
                    <div style="background: ${eixoBg}; padding: 18px 12px; border-radius: 16px; text-align: center;">
                        <div style="font-size: 1.8rem; font-weight: 700; color: ${eixoColor};">${totalProvas}</div>
                        <div style="font-size: 0.75rem; color: #6b7280; font-weight: 500; margin-top: 4px;">Provas</div>
                    </div>
                    <div style="background: #d1fae5; padding: 18px 12px; border-radius: 16px; text-align: center;">
                        <div style="font-size: 1.8rem; font-weight: 700; color: #10b981;">${provasAtivas}</div>
                        <div style="font-size: 0.75rem; color: #6b7280; font-weight: 500; margin-top: 4px;">Ativas</div>
                    </div>
                    <div style="background: #dbeafe; padding: 18px 12px; border-radius: 16px; text-align: center;">
                        <div style="font-size: 1.8rem; font-weight: 700; color: #3b82f6;">${alunosComAcessibilidade}</div>
                        <div style="font-size: 0.75rem; color: #6b7280; font-weight: 500; margin-top: 4px;">Acessibilidade</div>
                    </div>
                </div>
                
                <!-- INFORMAÇÕES -->
                <div style="background: #f9fafb; border-radius: 20px; padding: 20px; margin-bottom: 25px; border: 1px solid #e5e7eb;">
                    <h4 style="margin: 0 0 18px 0; color: #374151; font-size: 1rem; display: flex; align-items: center; gap: 10px;">
                        <div style="width: 32px; height: 32px; background: ${eixoColor}; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: white; font-size: 14px;">
                            <i class="fas fa-info-circle"></i>
                        </div>
                        Informações da Turma
                    </h4>
                    
                    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px;">
                        <div>
                            <div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">
                                <i class="fas ${eixoIcon}" style="color: ${eixoColor}; margin-right: 4px;"></i>
                                Eixo
                            </div>
                            <div style="background: white; padding: 12px 14px; border-radius: 12px; border: 1px solid #e5e7eb; font-weight: 600; color: #1f2937; font-size: 14px;">
                                ${eixoLabel}
                            </div>
                        </div>
                        
                        <div>
                            <div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">
                                <i class="fas fa-circle" style="color: ${turma.ativa !== false ? '#10b981' : '#ef4444'}; margin-right: 4px; font-size: 10px;"></i>
                                Status
                            </div>
                            <div style="background: ${turma.ativa !== false ? '#d1fae5' : '#fee2e2'}; padding: 12px 14px; border-radius: 12px; font-weight: 600; color: ${turma.ativa !== false ? '#065f46' : '#991b1b'}; font-size: 14px; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-${turma.ativa !== false ? 'check-circle' : 'times-circle'}"></i>
                                ${turma.ativa !== false ? 'Turma Ativa' : 'Turma Inativa'}
                            </div>
                        </div>
                        
                        <div>
                            <div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">
                                <i class="fas fa-chalkboard-teacher" style="color: ${eixoColor}; margin-right: 4px;"></i>
                                Professor
                            </div>
                            <div style="background: white; padding: 12px 14px; border-radius: 12px; border: 1px solid #e5e7eb; display: flex; align-items: center; gap: 10px;">
                                <div style="width: 36px; height: 36px; background: linear-gradient(135deg, ${eixoColor}, ${eixoColor}cc); border-radius: 10px; display: flex; align-items: center; justify-content: center; color: white; font-weight: 600; font-size: 12px; flex-shrink: 0;">
                                    ${professorIniciais || '?'}
                                </div>
                                <div style="min-width: 0;">
                                    <div style="font-weight: 600; color: #1f2937; font-size: 13px;">${professorNome}</div>
                                    ${professorEmail ? `<div style="font-size: 11px; color: #6b7280;">${professorEmail}</div>` : ''}
                                </div>
                            </div>
                        </div>
                        
                        <div>
                            <div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">
                                <i class="far fa-calendar-alt" style="color: ${eixoColor}; margin-right: 4px;"></i>
                                Criada em
                            </div>
                            <div style="background: white; padding: 12px 14px; border-radius: 12px; border: 1px solid #e5e7eb; font-weight: 500; color: #1f2937; font-size: 14px;">
                                ${dataCriacao}
                            </div>
                        </div>
                    </div>
                    
                    ${turma.descricao ? `
                        <div style="margin-top: 16px;">
                            <div style="font-size: 0.75rem; color: #6b7280; margin-bottom: 6px; font-weight: 600; text-transform: uppercase;">
                                <i class="fas fa-align-left" style="color: ${eixoColor}; margin-right: 4px;"></i>
                                Descrição
                            </div>
                            <div style="background: white; padding: 14px; border-radius: 12px; border: 1px solid #e5e7eb; color: #4b5563; font-size: 14px; line-height: 1.6;">
                                ${turma.descricao}
                            </div>
                        </div>
                    ` : ''}
                </div>
                
                <!-- ALUNOS E PROVAS -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 25px;">
                    <div>
                        <h4 style="margin: 0 0 15px 0; color: #374151; font-size: 1rem; display: flex; align-items: center; justify-content: space-between;">
                            <span style="display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-users" style="color: ${eixoColor};"></i>
                                Alunos
                            </span>
                            <span style="background: ${eixoBg}; color: ${eixoColor}; padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 700;">
                                ${totalAlunos}
                            </span>
                        </h4>
                        <div style="max-height: 300px; overflow-y: auto; padding-right: 4px;">
                            ${alunosHTML}
                        </div>
                    </div>
                    
                    <div>
                        <h4 style="margin: 0 0 15px 0; color: #374151; font-size: 1rem; display: flex; align-items: center; justify-content: space-between;">
                            <span style="display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-file-alt" style="color: ${eixoColor};"></i>
                                Provas
                            </span>
                            <span style="background: ${eixoBg}; color: ${eixoColor}; padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 700;">
                                ${totalProvas}
                            </span>
                        </h4>
                        <div style="max-height: 300px; overflow-y: auto; padding-right: 4px;">
                            ${provasHTML}
                        </div>
                    </div>
                </div>
                
                <!-- AÇÕES -->
                <div style="display: flex; gap: 12px; justify-content: flex-end; padding-top: 20px; border-top: 2px solid #f3f4f6; flex-wrap: wrap;">
                    <button onclick="editarTurma('${turmaId}')" style="
                        padding: 14px 28px;
                        background: linear-gradient(135deg, #f59e0b, #d97706);
                        color: white; border: none; border-radius: 40px;
                        font-weight: 600; font-size: 0.95rem; cursor: pointer;
                        display: flex; align-items: center; gap: 10px;
                        box-shadow: 0 4px 12px rgba(245, 158, 11, 0.3);
                    ">
                        <i class="fas fa-edit"></i> Editar Turma
                    </button>
                    
                    <button onclick="criarProvaParaTurma('${turmaId}')" style="
                        padding: 14px 28px;
                        background: linear-gradient(135deg, #10b981, #059669);
                        color: white; border: none; border-radius: 40px;
                        font-weight: 600; font-size: 0.95rem; cursor: pointer;
                        display: flex; align-items: center; gap: 10px;
                        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
                    ">
                        <i class="fas fa-plus-circle"></i> Nova Prova
                    </button>
                    
                    <button onclick="document.getElementById('modalDetalhesTurma').style.display='none'" style="
                        padding: 14px 28px;
                        background: white; color: #4b5563;
                        border: 2px solid #e5e7eb; border-radius: 40px;
                        font-weight: 600; font-size: 0.95rem; cursor: pointer;
                        display: flex; align-items: center; gap: 10px;
                    ">
                        <i class="fas fa-times"></i> Fechar
                    </button>
                </div>
            </div>
        `;
        
        console.log('✅ Modal renderizado!');
        console.log(`   Card Acessibilidade: ${alunosComAcessibilidade}`);
        
    } catch (error) {
        console.error('❌ Erro em verTurma:', error);
        
        const modal = document.getElementById('modalDetalhesTurma');
        if (modal) {
            modal.innerHTML = `
                <div style="background: white; border-radius: 24px; max-width: 500px; width: 100%; padding: 40px; text-align: center;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: #ef4444; margin-bottom: 20px;"></i>
                    <h3 style="color: #7f1d1d; margin: 0 0 10px 0;">Erro ao carregar detalhes</h3>
                    <p style="color: #6b7280; margin: 0 0 25px 0;">${error.message}</p>
                    <button onclick="document.getElementById('modalDetalhesTurma').style.display='none'" style="
                        padding: 12px 30px; background: #4f46e5; color: white;
                        border: none; border-radius: 30px; font-weight: 600; cursor: pointer;
                    ">
                        <i class="fas fa-times"></i> Fechar
                    </button>
                </div>
            `;
        }
    }
};

// ============================================
// ATUALIZAR SELECT DE TURMAS (AGORA COM CHECKBOXES)
// ============================================
function atualizarSelectTurmas() {
    const selectTurma = document.getElementById('turmaProva'); // Mantido para compatibilidade
    const containerCheckbox = document.getElementById('listaTurmasCheckbox');

    // Se o container de checkboxes existir no HTML, usa ele
    if (containerCheckbox) {
        containerCheckbox.innerHTML = '';

        if (!turmasProfessor || turmasProfessor.length === 0) {
            containerCheckbox.innerHTML = '<p style="color: #ef4444; font-size: 0.9rem; margin: 0;">⚠️ Nenhuma turma cadastrada.</p>';
            return;
        }

        // Agrupar por eixo
        const turmasPorEixo = {};
        turmasProfessor.forEach(turma => {
            const eixo = turma.eixo || 'sem-eixo';
            if (!turmasPorEixo[eixo]) turmasPorEixo[eixo] = [];
            turmasPorEixo[eixo].push(turma);
        });

        const eixoProfessor = usuario?.eixo || null;
        const ordemEixos = Object.keys(turmasPorEixo).sort((a, b) => {
            if (a === eixoProfessor) return -1;
            if (b === eixoProfessor) return 1;
            return a.localeCompare(b, 'pt-BR');
        });

        // Criar labels para cada eixo
        ordemEixos.forEach(eixo => {
            const turmasDoEixo = turmasPorEixo[eixo];
            if (turmasDoEixo.length === 0) return;

            const eixoLabel = eixo === 'sem-eixo' 
                ? '📁 Sem Eixo Definido' 
                : (eixo === eixoProfessor ? `⭐ ${eixo.toUpperCase()} (SEU EIXO)` : `📚 ${eixo.toUpperCase()}`);

            // Título do Eixo
            const tituloEixo = document.createElement('div');
            tituloEixo.style.cssText = 'font-size: 0.75rem; font-weight: 700; color: #6b7280; text-transform: uppercase; margin: 10px 0 5px 5px; width: 100%;';
            tituloEixo.textContent = eixoLabel;
            containerCheckbox.appendChild(tituloEixo);

            // Ordenar turmas dentro do eixo
            turmasDoEixo.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

            turmasDoEixo.forEach(turma => {
                // Verifica se essa turma foi a selecionada para pré-marcar
                const isChecked = window.turmaSelecionadaAnteriormente === (turma.id || turma._id) ? 'checked' : '';
                const totalAlunos = turma.totalAlunos || 0;

                const label = document.createElement('label');
                label.style.cssText = 'display: flex; align-items: center; gap: 8px; background: white; padding: 8px 12px; border-radius: 8px; border: 1px solid #e5e7eb; cursor: pointer; font-size: 0.85rem; transition: all 0.2s;';
                label.innerHTML = `
                    <input type="checkbox" name="turmasSelecionadas" value="${turma.id || turma._id}" class="checkbox-turma" ${isChecked} style="width: 16px; height: 16px; cursor: pointer; accent-color: #4f46e5;">
                    <span>${turma.nome} <small style="color:#6b7280;">(${totalAlunos} aluno${totalAlunos !== 1 ? 's' : ''})</small></span>
                `;
                
                // Efeito de hover
                label.onmouseover = () => label.style.borderColor = '#4f46e5';
                label.onmouseout = () => label.style.borderColor = '#e5e7eb';

                containerCheckbox.appendChild(label);
            });
        });

        console.log(`✅ Checkboxes de turmas populados: ${turmasProfessor.length} turma(s)`);
        
        // Limpa a seleção anterior para não pré-marcar ao criar uma nova prova do zero
        window.turmaSelecionadaAnteriormente = null; 
        return; // Retorna para não executar o código do select antigo
    }

    // =========================================================
    // CÓDIGO ANTIGO (Fallback caso o HTML não tenha o container)
    // =========================================================
    if (!selectTurma) return;
    
    selectTurma.innerHTML = '<option value="">Selecione uma turma...</option>';
    
    if (!turmasProfessor || turmasProfessor.length === 0) {
        selectTurma.innerHTML += `<option value="" disabled>⚠️ Nenhuma turma disponível.</option>`;
        selectTurma.disabled = true;
        return;
    }
    
    const turmasPorEixo = {};
    turmasProfessor.forEach(turma => {
        const eixo = turma.eixo || 'sem-eixo';
        if (!turmasPorEixo[eixo]) turmasPorEixo[eixo] = [];
        turmasPorEixo[eixo].push(turma);
    });
    
    const eixoProfessor = usuario?.eixo || null;
    const ordemEixos = Object.keys(turmasPorEixo).sort((a, b) => {
        if (a === eixoProfessor) return -1;
        if (b === eixoProfessor) return 1;
        return a.localeCompare(b, 'pt-BR');
    });
    
    ordemEixos.forEach(eixo => {
        const turmasDoEixo = turmasPorEixo[eixo];
        if (turmasDoEixo.length === 0) return;
        
        const eixoLabel = eixo === 'sem-eixo' 
            ? '📁 Sem Eixo Definido' 
            : (eixo === eixoProfessor ? `⭐ ${eixo.toUpperCase()} (SEU EIXO)` : `📚 ${eixo.toUpperCase()}`);
        
        const optgroup = document.createElement('optgroup');
        optgroup.label = eixoLabel;
        
        turmasDoEixo.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        
        turmasDoEixo.forEach(turma => {
            const option = document.createElement('option');
            option.value = turma.id || turma._id;
            
            const nomeTurma = turma.nome || 'Turma sem nome';
            const disciplina = turma.disciplina || '';
            const totalAlunos = turma.totalAlunos || 0;
            
            option.textContent = `📚 ${nomeTurma}${disciplina ? ` - ${disciplina}` : ''} (${totalAlunos} aluno${totalAlunos !== 1 ? 's' : ''})`;
            
            if (eixo === eixoProfessor) {
                option.style.fontWeight = 'bold';
                option.style.color = '#4f46e5';
            }
            
            optgroup.appendChild(option);
        });
        
        selectTurma.appendChild(optgroup);
    });
    
    selectTurma.disabled = false;
    console.log(`✅ Select de turmas populado: ${turmasProfessor.length} turma(s)`);
}

// ============================================
// EDITAR TURMA (PROFESSOR) - Marca a turma no Checkbox
// ============================================
window.editarTurma = function(turmaId) {
    console.log('✏️ Editando turma ID:', turmaId);
    
    // 🔥 NOVO: Salva o ID da turma que está sendo editada para pré-selecionar no checkbox
    window.turmaSelecionadaAnteriormente = turmaId;

    const turma = turmasProfessor.find(t => 
        t.id === turmaId || 
        t._id === turmaId || 
        String(t.id) === String(turmaId)
    );
    
    if (!turma) {
        console.error('❌ Turma não encontrada!');
        mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '❌ Turma não encontrada', 'error');
        return;
    }
    
    fecharModal('modalDetalhesTurma');
    
    let modal = document.getElementById('modalEditarTurma');
    if (!modal) {
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'modalEditarTurma';
        document.body.appendChild(modal);
    }
    
    const nomeAtual = turma.nome || '';
    const disciplinaAtual = turma.disciplina || '';
    const codigoAtual = turma.codigo || '';
    const descricaoAtual = turma.descricao || '';
    const ativaAtual = turma.ativa !== false;
    const eixoAtual = turma.eixo || '';
    
    let opcoesEixos = '<option value="">Selecione um eixo...</option>';
    if (eixosProfessorCache && eixosProfessorCache.length > 0) {
        eixosProfessorCache.forEach(eixo => {
            const selected = eixoAtual === eixo.nome ? 'selected' : '';
            opcoesEixos += `<option value="${eixo.nome}" ${selected}>${eixo.label || eixo.nome}</option>`;
        });
    } else {
        const eixosFallback = [
            { nome: 'natureza', label: '🔬 Natureza e Matemática' },
            { nome: 'humanas', label: '🏛️ Humanas' },
            { nome: 'linguagens', label: '🎭 Linguagens' },
            { nome: 'desenvolvimento', label: '💻 Desenvolvimento de Sistemas' },
            { nome: 'redes', label: '🌐 Redes de Computadores' },
            { nome: 'gestao', label: '📊 Gestão e Negócios' },
            { nome: 'producao', label: '🎬 Produção Cultural e Design' },
            { nome: 'turismo', label: '✈️ Turismo, Hospitalidade e Lazer' },
            { nome: 'ambiente', label: '🌱 Ambiente e Saúde' }
        ];
        
        eixosFallback.forEach(eixo => {
            const selected = eixoAtual === eixo.nome ? 'selected' : '';
            opcoesEixos += `<option value="${eixo.nome}" ${selected}>${eixo.label}</option>`;
        });
    }
    
    modal.innerHTML = `
        <div class="modal-content" style="background: white; border-radius: 24px; max-width: 600px; width: 100%; max-height: 90vh; overflow-y: auto; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); animation: modalSlideIn 0.3s ease-out;">
            <div style="background: linear-gradient(135deg, #f59e0b, #d97706); padding: 25px; border-radius: 24px 24px 0 0; color: white; position: sticky; top: 0; z-index: 10;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div style="display: flex; align-items: center; gap: 15px;">
                        <div style="width: 50px; height: 50px; background: rgba(255,255,255,0.2); border-radius: 15px; display: flex; align-items: center; justify-content: center; font-size: 24px;">
                            <i class="fas fa-edit"></i>
                        </div>
                        <div>
                            <h2 style="margin: 0; font-size: 1.3rem; font-weight: 700;">Editar Turma</h2>
                            <p style="margin: 4px 0 0 0; opacity: 0.9; font-size: 0.85rem;">${turma.nome || 'Turma'}</p>
                        </div>
                    </div>
                    <button onclick="fecharModal('modalEditarTurma')" style="background: rgba(255,255,255,0.2); border: none; font-size: 1.5rem; cursor: pointer; color: white; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; border-radius: 12px; transition: all 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.2)'">&times;</button>
                </div>
            </div>
            
            <form id="formEditarTurma" style="padding: 25px;" onsubmit="event.preventDefault(); salvarEdicaoTurma('${turmaId}')">
                <div style="margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;"><i class="fas fa-tag" style="color: #f59e0b; margin-right: 6px;"></i> Nome da Turma <span style="color: #ef4444;">*</span></label>
                    <input type="text" id="editTurmaNome" value="${nomeAtual}" required style="width: 100%; padding: 14px 16px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 15px; transition: all 0.3s; box-sizing: border-box;" onfocus="this.style.borderColor='#f59e0b'; this.style.boxShadow='0 0 0 4px rgba(245,158,11,0.1)'" onblur="this.style.borderColor='#e5e7eb'; this.style.boxShadow='none'" placeholder="Ex: Turma A - 2024">
                </div>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                    <div>
                        <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;"><i class="fas fa-book" style="color: #f59e0b; margin-right: 6px;"></i> Disciplina <span style="color: #ef4444;">*</span></label>
                        <input type="text" id="editTurmaDisciplina" value="${disciplinaAtual}" required style="width: 100%; padding: 14px 16px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 15px; transition: all 0.3s; box-sizing: border-box;" onfocus="this.style.borderColor='#f59e0b'; this.style.boxShadow='0 0 0 4px rgba(245,158,11,0.1)'" onblur="this.style.borderColor='#e5e7eb'; this.style.boxShadow='none'" placeholder="Ex: Matemática">
                    </div>
                    <div>
                        <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;"><i class="fas fa-sitemap" style="color: #f59e0b; margin-right: 6px;"></i> Eixo <span style="color: #ef4444;">*</span></label>
                        <select id="editTurmaEixo" required style="width: 100%; padding: 14px 16px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 15px; transition: all 0.3s; box-sizing: border-box; background: white; cursor: pointer;" onfocus="this.style.borderColor='#f59e0b'; this.style.boxShadow='0 0 0 4px rgba(245,158,11,0.1)'" onblur="this.style.borderColor='#e5e7eb'; this.style.boxShadow='none'">${opcoesEixos}</select>
                    </div>
                </div>
                
                <div style="margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;"><i class="fas fa-hashtag" style="color: #f59e0b; margin-right: 6px;"></i> Código da Turma</label>
                    <input type="text" id="editTurmaCodigo" value="${codigoAtual}" style="width: 100%; padding: 14px 16px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 15px; transition: all 0.3s; box-sizing: border-box; font-family: monospace;" onfocus="this.style.borderColor='#f59e0b'; this.style.boxShadow='0 0 0 4px rgba(245,158,11,0.1)'" onblur="this.style.borderColor='#e5e7eb'; this.style.boxShadow='none'" placeholder="Ex: 101">
                </div>
                
                <div style="margin-bottom: 20px;">
                    <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.9rem;"><i class="fas fa-align-left" style="color: #f59e0b; margin-right: 6px;"></i> Descrição</label>
                    <textarea id="editTurmaDescricao" rows="3" style="width: 100%; padding: 14px 16px; border: 2px solid #e5e7eb; border-radius: 12px; font-size: 15px; transition: all 0.3s; box-sizing: border-box; resize: vertical; font-family: inherit;" onfocus="this.style.borderColor='#f59e0b'; this.style.boxShadow='0 0 0 4px rgba(245,158,11,0.1)'" onblur="this.style.borderColor='#e5e7eb'; this.style.boxShadow='none'" placeholder="Descrição da turma...">${descricaoAtual}</textarea>
                </div>
                
                <div style="background: #f9fafb; border-radius: 16px; padding: 18px; margin-bottom: 25px; border: 1px solid #e5e7eb;">
                    <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                        <input type="checkbox" id="editTurmaAtiva" ${ativaAtual ? 'checked' : ''} style="width: 22px; height: 22px; cursor: pointer; accent-color: #10b981;">
                        <div>
                            <div style="font-weight: 600; color: #1f2937; font-size: 0.95rem;">Turma Ativa</div>
                            <div style="font-size: 0.8rem; color: #6b7280; margin-top: 2px;">Turmas inativas não aparecem em novas provas</div>
                        </div>
                    </label>
                </div>
                
                <div style="display: flex; gap: 12px;">
                    <button type="submit" style="flex: 1; padding: 16px; background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; border-radius: 12px; font-weight: 600; font-size: 15px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 10px; transition: all 0.3s; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);" onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 6px 16px rgba(16, 185, 129, 0.4)'" onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 12px rgba(16, 185, 129, 0.3)'"><i class="fas fa-save"></i> Salvar Alterações</button>
                    <button type="button" onclick="fecharModal('modalEditarTurma')" style="flex: 1; padding: 16px; background: #6b7280; color: white; border: none; border-radius: 12px; font-weight: 600; font-size: 15px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 10px; transition: all 0.3s;" onmouseover="this.style.background='#4b5563'" onmouseout="this.style.background='#6b7280'"><i class="fas fa-times"></i> Cancelar</button>
                </div>
            </form>
        </div>
    `;
    
    if (!document.getElementById('modalAnimationStyle')) {
        const style = document.createElement('style');
        style.id = 'modalAnimationStyle';
        style.textContent = `
            @keyframes modalSlideIn {
                from { opacity: 0; transform: translateY(-20px) scale(0.98); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
        `;
        document.head.appendChild(style);
    }
    
    modal.style.display = 'flex';
};

// ============================================
// SALVAR EDIÇÃO DA TURMA
// ============================================
window.salvarEdicaoTurma = async function(turmaId) {
    console.log('💾 Salvando edição da turma:', turmaId);
    
    try {
        const nome = document.getElementById('editTurmaNome')?.value?.trim();
        const disciplina = document.getElementById('editTurmaDisciplina')?.value?.trim();
        const eixo = document.getElementById('editTurmaEixo')?.value;
        const codigo = document.getElementById('editTurmaCodigo')?.value?.trim();
        const descricao = document.getElementById('editTurmaDescricao')?.value?.trim();
        const ativa = document.getElementById('editTurmaAtiva')?.checked !== false;
        
        if (!nome) {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '⚠️ Nome da turma é obrigatório', 'info');
            document.getElementById('editTurmaNome')?.focus();
            return;
        }
        
        if (!disciplina) {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '⚠️ Disciplina é obrigatória', 'info');
            document.getElementById('editTurmaDisciplina')?.focus();
            return;
        }
        
        if (!eixo) {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '⚠️ Selecione um eixo', 'info');
            document.getElementById('editTurmaEixo')?.focus();
            return;
        }
        
        const btnSubmit = document.querySelector('#formEditarTurma button[type="submit"]');
        const originalText = btnSubmit.innerHTML;
        btnSubmit.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
        btnSubmit.disabled = true;
        
        const dados = { nome, disciplina, eixo, ativa };
        if (codigo) dados.codigo = codigo;
        if (descricao) dados.descricao = descricao;
        
        const token = localStorage.getItem('auth_token');
        
        const response = await fetch(`/api/turmas/${turmaId}`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(dados)
        });
        
        const data = await response.json();
        
        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '✅ Turma atualizada com sucesso!', 'success');
            fecharModal('modalEditarTurma');
            limparCacheTurmasProfessor();
            await carregarTurmasProfessor();
        } else {
            throw new Error(data.error || 'Erro ao salvar turma');
        }
        
    } catch (error) {
        console.error('❌ Erro ao salvar turma:', error);
        mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '❌ ' + error.message, 'error');
    } finally {
        const btnSubmit = document.querySelector('#formEditarTurma button[type="submit"]');
        if (btnSubmit) {
            btnSubmit.innerHTML = '<i class="fas fa-save"></i> Salvar Alterações';
            btnSubmit.disabled = false;
        }
    }
};

window.criarProvaParaTurma = function(turmaId) {
    fecharModal('modalDetalhesTurma');
    mostrarTab('nova-prova');
    setTimeout(() => {
        // 🔥 NOVO: Se a tela for de checkboxes, marca ele. Se for select (fallback), seleciona no select.
        window.turmaSelecionadaAnteriormente = turmaId;
        if (typeof atualizarSelectTurmas === 'function') {
            atualizarSelectTurmas(); // Redesenha os checkboxes já com a turma marcada
        }
    }, 500);
};

// ============================================
// ATUALIZAR SELECT DE TURMAS (AGORA COM CHECKBOXES)
// ============================================
function atualizarSelectTurmas() {
    const selectTurma = document.getElementById('turmaProva'); // Mantido para compatibilidade
    const containerCheckbox = document.getElementById('listaTurmasCheckbox');

    // Se o container de checkboxes existir no HTML, usa ele
    if (containerCheckbox) {
        containerCheckbox.innerHTML = '';

        if (!turmasProfessor || turmasProfessor.length === 0) {
            containerCheckbox.innerHTML = '<p style="color: #ef4444; font-size: 0.9rem; margin: 0;">⚠️ Nenhuma turma cadastrada.</p>';
            return;
        }

        // Agrupar por eixo
        const turmasPorEixo = {};
        turmasProfessor.forEach(turma => {
            const eixo = turma.eixo || 'sem-eixo';
            if (!turmasPorEixo[eixo]) turmasPorEixo[eixo] = [];
            turmasPorEixo[eixo].push(turma);
        });

        const eixoProfessor = usuario?.eixo || null;
        const ordemEixos = Object.keys(turmasPorEixo).sort((a, b) => {
            if (a === eixoProfessor) return -1;
            if (b === eixoProfessor) return 1;
            return a.localeCompare(b, 'pt-BR');
        });

        // Criar labels para cada eixo
        ordemEixos.forEach(eixo => {
            const turmasDoEixo = turmasPorEixo[eixo];
            if (turmasDoEixo.length === 0) return;

            const eixoLabel = eixo === 'sem-eixo' 
                ? '📁 Sem Eixo Definido' 
                : (eixo === eixoProfessor ? `⭐ ${eixo.toUpperCase()} (SEU EIXO)` : `📚 ${eixo.toUpperCase()}`);

            // Título do Eixo
            const tituloEixo = document.createElement('div');
            tituloEixo.style.cssText = 'font-size: 0.75rem; font-weight: 700; color: #6b7280; text-transform: uppercase; margin: 10px 0 5px 5px; width: 100%;';
            tituloEixo.textContent = eixoLabel;
            containerCheckbox.appendChild(tituloEixo);

            // Ordenar turmas dentro do eixo
            turmasDoEixo.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));

            turmasDoEixo.forEach(turma => {
                // Verifica se essa turma foi a selecionada para pré-marcar
                const isChecked = window.turmaSelecionadaAnteriormente === (turma.id || turma._id) ? 'checked' : '';
                const totalAlunos = turma.totalAlunos || 0;

                const label = document.createElement('label');
                label.style.cssText = 'display: flex; align-items: center; gap: 8px; background: white; padding: 8px 12px; border-radius: 8px; border: 1px solid #e5e7eb; cursor: pointer; font-size: 0.85rem; transition: all 0.2s;';
                label.innerHTML = `
                    <input type="checkbox" name="turmasSelecionadas" value="${turma.id || turma._id}" class="checkbox-turma" ${isChecked} style="width: 16px; height: 16px; cursor: pointer; accent-color: #4f46e5;">
                    <span>${turma.nome} <small style="color:#6b7280;">(${totalAlunos} aluno${totalAlunos !== 1 ? 's' : ''})</small></span>
                `;
                
                // Efeito de hover
                label.onmouseover = () => label.style.borderColor = '#4f46e5';
                label.onmouseout = () => label.style.borderColor = '#e5e7eb';

                containerCheckbox.appendChild(label);
            });
        });

        console.log(`✅ Checkboxes de turmas populados: ${turmasProfessor.length} turma(s)`);
        
        // Limpa a seleção anterior para não pré-marcar ao criar uma nova prova do zero
        window.turmaSelecionadaAnteriormente = null; 
        return; // Retorna para não executar o código do select antigo
    }

    // =========================================================
    // CÓDIGO ANTIGO (Fallback caso o HTML não tenha o container)
    // =========================================================
    if (!selectTurma) return;
    
    selectTurma.innerHTML = '<option value="">Selecione uma turma...</option>';
    
    if (!turmasProfessor || turmasProfessor.length === 0) {
        selectTurma.innerHTML += `<option value="" disabled>⚠️ Nenhuma turma disponível.</option>`;
        selectTurma.disabled = true;
        return;
    }
    
    const turmasPorEixo = {};
    turmasProfessor.forEach(turma => {
        const eixo = turma.eixo || 'sem-eixo';
        if (!turmasPorEixo[eixo]) turmasPorEixo[eixo] = [];
        turmasPorEixo[eixo].push(turma);
    });
    
    const eixoProfessor = usuario?.eixo || null;
    const ordemEixos = Object.keys(turmasPorEixo).sort((a, b) => {
        if (a === eixoProfessor) return -1;
        if (b === eixoProfessor) return 1;
        return a.localeCompare(b, 'pt-BR');
    });
    
    ordemEixos.forEach(eixo => {
        const turmasDoEixo = turmasPorEixo[eixo];
        if (turmasDoEixo.length === 0) return;
        
        const eixoLabel = eixo === 'sem-eixo' 
            ? '📁 Sem Eixo Definido' 
            : (eixo === eixoProfessor ? `⭐ ${eixo.toUpperCase()} (SEU EIXO)` : `📚 ${eixo.toUpperCase()}`);
        
        const optgroup = document.createElement('optgroup');
        optgroup.label = eixoLabel;
        
        turmasDoEixo.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        
        turmasDoEixo.forEach(turma => {
            const option = document.createElement('option');
            option.value = turma.id || turma._id;
            
            const nomeTurma = turma.nome || 'Turma sem nome';
            const disciplina = turma.disciplina || '';
            const totalAlunos = turma.totalAlunos || 0;
            
            option.textContent = `📚 ${nomeTurma}${disciplina ? ` - ${disciplina}` : ''} (${totalAlunos} aluno${totalAlunos !== 1 ? 's' : ''})`;
            
            if (eixo === eixoProfessor) {
                option.style.fontWeight = 'bold';
                option.style.color = '#4f46e5';
            }
            
            optgroup.appendChild(option);
        });
        
        selectTurma.appendChild(optgroup);
    });
    
    selectTurma.disabled = false;
    console.log(`✅ Select de turmas populado: ${turmasProfessor.length} turma(s)`);
}

// ============================================
// ATUALIZAR LISTA DE TURMAS
// ============================================
function atualizarListaTurmas() {
    const listaTurmas = document.getElementById('listaTurmas');
    const heroTotalAlunos = document.getElementById('heroTotalAlunos');
    const heroTurmasAtivas = document.getElementById('heroTurmasAtivas');
    const heroTotalTurmas = document.getElementById('heroTotalTurmas');
    
    if (!listaTurmas) return;
    
    // ========== ESTADO VAZIO ==========
    if (!turmasProfessor || turmasProfessor.length === 0) {
        listaTurmas.innerHTML = `
            <div style="
                background: white;
                border-radius: 24px;
                padding: 60px 30px;
                text-align: center;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.05);
                border: 1px solid #f3f4f6;
                width: 100%;
                box-sizing: border-box;
            ">
                <div style="
                    width: 80px;
                    height: 80px;
                    background: linear-gradient(135deg, #f3f4f6, #e5e7eb);
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin: 0 auto 20px;
                    font-size: 32px;
                    color: #9ca3af;
                ">
                    <i class="fas fa-school"></i>
                </div>
                <h3 style="color: #1f2937; font-size: 1.5rem; margin-bottom: 10px;">
                    Nenhuma turma criada
                </h3>
                <p style="color: #6b7280; max-width: 400px; margin: 0 auto 20px;">
                    Você ainda não criou nenhuma turma. Crie sua primeira turma na aba "Nova Turma".
                </p>
                <button onclick="mostrarTab('nova-turma')" style="
                    padding: 12px 24px;
                    background: linear-gradient(135deg, #8b5cf6, #6d28d9);
                    color: white;
                    border: none;
                    border-radius: 12px;
                    font-weight: 600;
                    font-size: 1rem;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    transition: all 0.3s;
                    box-shadow: 0 4px 6px rgba(139, 92, 246, 0.2);
                ">
                    <i class="fas fa-plus-circle"></i> Criar Primeira Turma
                </button>
            </div>
        `;
        
        if (heroTotalAlunos) heroTotalAlunos.textContent = '0';
        if (heroTurmasAtivas) heroTurmasAtivas.textContent = '0';
        if (heroTotalTurmas) heroTotalTurmas.textContent = '0';
        return;
    }
    
    // ========== ESTATÍSTICAS DO HERO ==========
    // 🔥 USA DIRETAMENTE OS CAMPOS DO BACKEND (sem recalcular)
    const totalAlunos = turmasProfessor.reduce((sum, turma) => 
        sum + (turma.totalAlunos || 0), 0);
    
    const turmasAtivas = turmasProfessor.filter(t => t.ativa !== false).length;
    
    // 🔥 O BACKEND JÁ ENVIA ESSE CAMPO CALCULADO!
    const totalAlunosComAcessibilidade = turmasProfessor.reduce((sum, turma) => 
        sum + (turma.alunosComAcessibilidade || 0), 0);
    
    console.log('📊 Estatísticas (todas do backend):', {
        totalTurmas: turmasProfessor.length,
        turmasAtivas,
        totalAlunos,
        totalAlunosComAcessibilidade
    });
    
    if (heroTotalAlunos) heroTotalAlunos.textContent = totalAlunos;
    if (heroTurmasAtivas) heroTurmasAtivas.textContent = turmasAtivas;
    if (heroTotalTurmas) heroTotalTurmas.textContent = turmasProfessor.length;
    
    // ========== RENDERIZAR CARDS ==========
    listaTurmas.innerHTML = `
        <div class="turmas-grid">
            ${turmasProfessor.map((turma) => {
                // 🔥 TODOS esses valores vêm do BACKEND
                const eixoCor = turma.eixo?.cor || '#667eea';
                const eixoLabel = turma.eixo?.label || turma.eixo?.nome || turma.eixo || 'Geral';
                const eixoIcone = turma.eixo?.icone || 'fa-graduation-cap';
                const eixoBg = `${eixoCor}20`;
                
                const totalAlunosCard = turma.totalAlunos || 0;
                const totalProvasCard = turma.totalProvas || 0;
                const alunosComAcessibilidadeCard = turma.alunosComAcessibilidade || 0;
                const ativa = turma.ativa !== false;
                
                const dataCriacao = turma.dataCriacao 
                    ? new Date(turma.dataCriacao).toLocaleDateString('pt-BR') 
                    : 'Data não disponível';
                
                // Professor (vem como objeto ou string do backend)
                let professorNome = 'Não atribuído';
                if (turma.professor) {
                    professorNome = typeof turma.professor === 'object' 
                        ? (turma.professor.nome || 'Não atribuído')
                        : turma.professor;
                } else if (turma.professorId) {
                    professorNome = typeof turma.professorId === 'object'
                        ? (turma.professorId.nome || 'Não atribuído')
                        : turma.professorId;
                }
                
                // Fallback para eixo sem objeto (turma.eixo = "desenvolvimento")
                let eixoNomeFinal = typeof turma.eixo === 'object' 
                    ? turma.eixo.nome 
                    : turma.eixo;
                
                return `
                    <div class="turma-card" style="
                        background: white;
                        border-radius: 12px;
                        overflow: hidden;
                        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.08);
                        border-left: 4px solid ${eixoCor};
                        transition: all 0.3s;
                        width: 100%;
                        box-sizing: border-box;
                    ">
                        <div style="padding: 20px;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 15px;">
                                <div style="flex: 1;">
                                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
                                        <span style="
                                            background: ${eixoBg};
                                            color: ${eixoCor};
                                            padding: 4px 12px;
                                            border-radius: 30px;
                                            font-size: 0.75rem;
                                            font-weight: 600;
                                            border: 1px solid ${eixoCor}30;
                                        ">
                                            <i class="fas ${eixoIcone}"></i> ${eixoLabel}
                                        </span>
                                        <span style="
                                            padding: 4px 12px;
                                            border-radius: 30px;
                                            font-size: 0.75rem;
                                            font-weight: 600;
                                            background: ${ativa ? '#d1fae5' : '#fee2e2'};
                                            color: ${ativa ? '#065f46' : '#991b1b'};
                                            display: inline-flex;
                                            align-items: center;
                                            gap: 4px;
                                        ">
                                            <i class="fas fa-${ativa ? 'check-circle' : 'times-circle'}"></i>
                                            ${ativa ? 'Ativa' : 'Inativa'}
                                        </span>
                                    </div>
                                    <h3 style="margin: 0; font-size: 1.2rem; font-weight: 600; color: #1f2937; word-break: break-word;">
                                        ${turma.nome}
                                    </h3>
                                    <p style="margin: 5px 0 0 0; color: #6b7280; font-size: 0.9rem; word-break: break-word;">
                                        ${turma.disciplina || 'Sem disciplina'}
                                    </p>
                                </div>
                                <div style="
                                    background: #f3f4f6;
                                    padding: 6px 12px;
                                    border-radius: 6px;
                                    font-family: 'Monaco', monospace;
                                    font-weight: 600;
                                    color: ${eixoCor};
                                    font-size: 0.85rem;
                                    flex-shrink: 0;
                                ">
                                    <i class="fas fa-hashtag" style="font-size: 0.8rem; opacity: 0.5;"></i> ${turma.codigo || 'N/A'}
                                </div>
                            </div>
                            
                            ${turma.descricao ? `
                                <div style="
                                    margin-top: 15px;
                                    padding: 12px;
                                    background: #f9fafb;
                                    border-radius: 8px;
                                    border-left: 3px solid ${eixoCor};
                                ">
                                    <p style="margin: 0; color: #4b5563; font-size: 0.9rem; line-height: 1.5;">
                                        ${turma.descricao}
                                    </p>
                                </div>
                            ` : ''}
                            
                            <div style="
                                display: flex;
                                gap: 15px;
                                margin-top: 15px;
                                font-size: 0.9rem;
                                color: #6b7280;
                                flex-wrap: wrap;
                            ">
                                <div style="display: flex; align-items: center; gap: 5px;">
                                    <i class="fas fa-users" style="color: ${eixoCor};"></i>
                                    <span><strong>${totalAlunosCard}</strong> alunos</span>
                                </div>
                                
                                <div style="display: flex; align-items: center; gap: 5px;">
                                    <i class="fas fa-file-alt" style="color: ${eixoCor};"></i>
                                    <span><strong>${totalProvasCard}</strong> provas</span>
                                </div>
                                
                                ${alunosComAcessibilidadeCard > 0 ? `
                                    <div style="display: flex; align-items: center; gap: 5px;">
                                        <i class="fas fa-wheelchair" style="color: #3b82f6;"></i>
                                        <span><strong>${alunosComAcessibilidadeCard}</strong> acess.</span>
                                    </div>
                                ` : ''}
                                
                                <div style="display: flex; align-items: center; gap: 5px;">
                                    <i class="fas fa-calendar" style="color: ${eixoCor};"></i>
                                    <span>${dataCriacao}</span>
                                </div>
                            </div>
                        </div>
                        
                        <div style="
                            display: flex;
                            gap: 8px;
                            padding: 15px 20px;
                            background: #f9fafb;
                            border-top: 1px solid #e5e7eb;
                        ">
                            <button onclick="verTurma('${turma.id}')" style="
                                flex: 1;
                                padding: 10px;
                                background: white;
                                color: ${eixoCor};
                                border: 1px solid ${eixoCor}30;
                                border-radius: 8px;
                                cursor: pointer;
                                font-weight: 600;
                                font-size: 0.9rem;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                gap: 5px;
                                transition: all 0.2s;
                            "
                            onmouseover="this.style.background='${eixoCor}10'; this.style.borderColor='${eixoCor}'"
                            onmouseout="this.style.background='white'; this.style.borderColor='${eixoCor}30'">
                                <i class="fas fa-eye"></i> Detalhes
                            </button>
                            
                            <button onclick="editarTurma('${turma.id}')" style="
                                padding: 10px 15px;
                                background: #fef3c7;
                                color: #92400e;
                                border: none;
                                border-radius: 8px;
                                cursor: pointer;
                                font-weight: 600;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                gap: 5px;
                                transition: all 0.2s;
                            "
                            onmouseover="this.style.background='#fde68a'; this.style.color='#78350f'"
                            onmouseout="this.style.background='#fef3c7'; this.style.color='#92400e'"
                            title="Editar turma">
                                <i class="fas fa-edit"></i>
                            </button>
                            
                            <button onclick="solicitarExclusaoTurma('${turma.id}', '${turma.nome.replace(/'/g, "\\'")}')" style="
                                padding: 10px 15px;
                                background: #fee2e2;
                                color: #dc2626;
                                border: none;
                                border-radius: 8px;
                                cursor: pointer;
                                font-weight: 600;
                                display: flex;
                                align-items: center;
                                justify-content: center;
                                transition: all 0.2s;
                            "
                            onmouseover="this.style.background='#fecaca'; this.style.color='#b91c1c'"
                            onmouseout="this.style.background='#fee2e2'; this.style.color='#dc2626'"
                            title="Excluir turma">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;
    
    console.log(`✅ ${turmasProfessor.length} turmas renderizadas`);
    console.log(`   Total de alunos com acessibilidade: ${totalAlunosComAcessibilidade}`);
}

function atualizarEstatisticasTurmas() {
    try {
        const totalTurmas = turmasProfessor.length;
        const totalAlunos = turmasProfessor.reduce((sum, turma) => sum + (turma.totalAlunos || 0), 0);
        const totalProvas = turmasProfessor.reduce((sum, turma) => sum + (turma.totalProvas || 0), 0);
        const turmasAtivas = turmasProfessor.filter(t => t.ativa !== false).length;
        const mediaAlunos = totalTurmas > 0 ? Math.round(totalAlunos / totalTurmas) : 0;
        
        console.log('📊 Atualizando estatísticas:', {
            totalTurmas,
            totalAlunos,
            totalProvas,
            turmasAtivas,
            mediaAlunos
        });
        
        const headerTotalTurmas = document.getElementById('totalTurmas');
        const headerTotalAlunos = document.getElementById('totalAlunos');
        
        if (headerTotalTurmas) headerTotalTurmas.textContent = totalTurmas;
        if (headerTotalAlunos) headerTotalAlunos.textContent = totalAlunos;
        
        const statTurmasAtivasEl = document.getElementById('statTurmasAtivas');
        const statTotalProvasEl = document.getElementById('statTotalProvas');
        const statMediaAlunosEl = document.getElementById('statMediaAlunos');
        const turmaStatsEl = document.getElementById('turmaStats');
        
        if (statTurmasAtivasEl) statTurmasAtivasEl.textContent = turmasAtivas;
        if (statTotalProvasEl) statTotalProvasEl.textContent = totalProvas;
        if (statMediaAlunosEl) statMediaAlunosEl.textContent = mediaAlunos;
        
        if (turmaStatsEl) {
            turmaStatsEl.style.display = totalTurmas > 0 ? 'flex' : 'none';
        }
        
    } catch (error) {
        console.error('❌ Erro em atualizarEstatisticasTurmas:', error);
    }
}

async function criarNovaTurma(dadosTurma) {
    try {
        const token = localStorage.getItem('auth_token');
        
        console.log('🏫 Criando nova turma:', dadosTurma);
        
        const response = await fetch('/api/turmas', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dadosTurma)
        });
        
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error || `Erro HTTP ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            return { 
                success: true, 
                data: data,
                mensagem: '✅ Turma criada com sucesso!' 
            };
        } else {
            throw new Error(data.error || 'Erro desconhecido');
        }
        
    } catch (error) {
        console.error('Erro ao criar turma:', error);
        return { 
            success: false, 
            error: '❌ Erro ao criar turma: ' + error.message 
        };
    }
}

// ============================================================================
// 🗑️ EXCLUSÃO DE TURMA — PROFESSOR
// ===========================================================================
async function excluirTurma(turmaId) {
    try {
        const token = localStorage.getItem('auth_token');

        console.log('🗑️ Solicitando exclusão da turma:', turmaId);

        // ====================================================================
        // 1️⃣ BUSCAR DADOS DA TURMA
        // ====================================================================
        let turma = null;

        try {
            const turmaResponse = await fetch(`/api/turmas/${turmaId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            const turmaData = await turmaResponse.json();

            if (turmaResponse.ok && turmaData.success && turmaData.turma) {
                turma = turmaData.turma;
            }
        } catch (fetchErr) {
            console.warn('⚠️ Não foi possível buscar detalhes da turma:', fetchErr.message);
        }

        if (!turma) {
            const turmaDoCache = (window.turmasProfessorCache?.dados || [])
                .find(t => (t.id || t._id) === turmaId);
            if (turmaDoCache) turma = turmaDoCache;
        }

        if (!turma) {
            turma = { id: turmaId, nome: '(turma)', codigo: '—', totalAlunos: 0, totalProvas: 0 };
        }

        // ====================================================================
        // 2️⃣ MODAL DE CONFIRMAÇÃO
        // ====================================================================
        const confirmacao = await confirmarExclusaoComTextoProfessor(turma);
        if (!confirmacao) return { success: false, error: 'cancelado' };

        console.log('✅ Confirmação aceita');

        // ====================================================================
        // 3️⃣ DELETE
        // ====================================================================
        if (typeof window.showToast === 'function') {
            try { window.showToast('🗑️ Excluindo turma...', 'info'); } catch (e) {}
        }

        const response = await fetch(`/api/turmas/${turmaId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ confirmacao: confirmacao })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) throw new Error(data.error || `Erro HTTP ${response.status}`);
        if (!data.success) throw new Error(data.error || 'Erro desconhecido');

        // ====================================================================
        // 4️⃣ TOAST DE SUCESSO
        // ====================================================================
        const detalhes = data.detalhes || {};
        const partes = [];
        if (detalhes.alunosDesvinculados > 0) partes.push(`${detalhes.alunosDesvinculados} aluno(s)`);
        if (detalhes.provasRemovidas > 0) partes.push(`${detalhes.provasRemovidas} prova(s)`);

        const msg = partes.length > 0
            ? `✅ Turma excluída! (${partes.join(' • ')})`
            : '✅ Turma excluída!';

        if (typeof window.showToast === 'function') {
            try { window.showToast(msg, 'success'); } catch (e) {}
        }

        // ====================================================================
        // 5️⃣ FORÇAR LIMPEZA DO CACHE (ANTES de qualquer recarregamento)
        // ====================================================================
        console.log('🔄 Limpando cache de turmas...');

        // Limpa cache global
        if (window.turmasProfessorCache) {
            window.turmasProfessorCache.dados = [];
            window.turmasProfessorCache.timestamp = 0;
        }

        // Limpa variável `turmasProfessor` (array global)
        if (typeof turmasProfessor !== 'undefined' && Array.isArray(turmasProfessor)) {
            const antes = turmasProfessor.length;
            // Remove a turma do array LOCAL (sem esperar backend)
            for (let i = turmasProfessor.length - 1; i >= 0; i--) {
                const t = turmasProfessor[i];
                if ((t.id || t._id) === turmaId) {
                    turmasProfessor.splice(i, 1);
                }
            }
            console.log(`   Array local: ${antes} → ${turmasProfessor.length}`);
        }

        // ====================================================================
        // 6️⃣ REMOVER A TURMA DO DOM (SEM esperar requisição)
        // ====================================================================
        console.log('🎨 Removendo turma do DOM...');

        // Estratégia 1: procurar por data-turma-id ou data-id
        const seletores = [
            `[data-turma-id="${turmaId}"]`,
            `[data-id="${turmaId}"]`,
            `[data-turma="${turmaId}"]`
        ];

        let elementoRemovido = false;
        for (const sel of seletores) {
            const el = document.querySelector(sel);
            if (el) {
                el.remove();
                elementoRemovido = true;
                console.log(`   ✅ Removido do DOM via seletor: ${sel}`);
                break;
            }
        }

        // Estratégia 2: procurar dentro dos containers conhecidos
        if (!elementoRemovido) {
            const containers = [
                'listaTurmasProfessor',
                'turmasList',
                'listaTurmas',
                'gridTurmas',
                'tab-turmas',
                'turmas-container'
            ];

            for (const id of containers) {
                const container = document.getElementById(id);
                if (container) {
                    // Procura cards ou elementos que contenham o turmaId
                    const cards = container.querySelectorAll('[onclick*="' + turmaId + '"], .turma-card, [data-turma]');
                    cards.forEach(card => {
                        if (card.outerHTML.includes(turmaId)) {
                            card.remove();
                            elementoRemovido = true;
                            console.log(`   ✅ Removido do DOM via container #${id}`);
                        }
                    });
                }
            }
        }

        if (!elementoRemovido) {
            console.warn('   ⚠️ Não encontrei o elemento no DOM — vai depender do re-render');
        }

        // ====================================================================
        // 7️⃣ RECARREGAR DO BACKEND (garante que lista fique sincronizada)
        // ====================================================================
        console.log('🔄 Recarregando lista do backend...');

        if (typeof carregarTurmasProfessor === 'function') {
            try {
                await carregarTurmasProfessor();
                console.log('   ✅ Lista recarregada');
            } catch (reloadErr) {
                console.warn('   ⚠️ Erro ao recarregar lista:', reloadErr.message);
            }
        } else if (typeof carregarTurmas === 'function') {
            try {
                await carregarTurmas();
                console.log('   ✅ Lista recarregada (carregarTurmas)');
            } catch (reloadErr) {
                console.warn('   ⚠️ Erro ao recarregar lista:', reloadErr.message);
            }
        }

        // ====================================================================
        // 8️⃣ TAMBÉM ATUALIZA O SELECT DE FILTROS (se existir)
        // ====================================================================
        try {
            const selectTurma = document.getElementById('filtroTurmaProvas');
            if (selectTurma) {
                const options = selectTurma.querySelectorAll('option');
                options.forEach(opt => {
                    if (opt.value === turmaId) {
                        opt.remove();
                        console.log('   ✅ Removido do filtro de turmas');
                    }
                });
            }
        } catch (e) {}

        // ====================================================================
        // 9️⃣ ATUALIZA AS ESTATÍSTICAS (contadores no topo)
        // ====================================================================
        try {
            if (typeof atualizarEstatisticas === 'function') {
                atualizarEstatisticas();
            } else if (typeof atualizarEstatisticasProfessor === 'function') {
                atualizarEstatisticasProfessor();
            }
        } catch (e) {}

        return { success: true, mensagem: data.message, detalhes: data.detalhes };

    } catch (error) {
        console.error('❌ Erro ao excluir turma:', error);
        if (typeof window.showToast === 'function') {
            try { window.showToast('❌ ' + error.message, 'error'); } catch (e) {}
        } else {
            alert('Erro: ' + error.message);
        }
        return { success: false, error: error.message };
    }
}

// ============================================================================
// 🔧 COMPATIBILIDADE: função antiga agora chama a nova
// ============================================================================
function solicitarExclusaoTurma(turmaId, turmaNome) {
    console.log('🔄 solicitarExclusaoTurma() chamada — redirecionando para excluirTurma()');
    return excluirTurma(turmaId);
}

// ============================================================================
// MODAL DE CONFIRMAÇÃO COM DIGITAÇÃO OBRIGATÓRIA
// ============================================================================
function confirmarExclusaoComTextoProfessor(turma) {
    return new Promise((resolve) => {
        const totalAlunos = turma.totalAlunos || 0;
        const totalProvas = turma.totalProvas || 0;

        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.75); display: flex; align-items: center;
            justify-content: center; z-index: 999999; padding: 20px;
            box-sizing: border-box;
        `;

        modal.innerHTML = `
            <div style="
                background: white; border-radius: 16px; padding: 30px;
                max-width: 520px; width: 100%; box-shadow: 0 25px 80px rgba(0,0,0,0.4);
                max-height: 90vh; overflow-y: auto;
            ">
                <div style="text-align: center; margin-bottom: 20px;">
                    <div style="
                        width: 80px; height: 80px; margin: 0 auto 15px;
                        background: linear-gradient(135deg, #fee2e2, #fecaca);
                        border-radius: 50%; display: flex; align-items: center;
                        justify-content: center; font-size: 40px;
                    ">🗑️</div>
                    <h2 style="margin: 0 0 10px; color: #dc2626; font-size: 22px; font-weight: 700;">
                        Excluir Turma Permanentemente
                    </h2>
                    <p style="margin: 0; color: #6b7280; font-size: 14px;">
                        Esta ação <strong style="color: #dc2626;">não pode ser desfeita</strong>
                    </p>
                </div>

                <div style="
                    background: #fef2f2; border: 1px solid #fecaca;
                    border-radius: 10px; padding: 15px; margin-bottom: 20px;
                ">
                    <p style="margin: 0 0 10px; font-weight: 600; color: #991b1b; font-size: 14px;">
                        ⚠️ Você está prestes a excluir:
                    </p>
                    <p style="margin: 0 0 8px; color: #7f1d1d; font-size: 14px;">
                        <strong>Turma:</strong> ${turma.nome || '—'} (${turma.codigo || 'sem código'})
                    </p>
                    ${totalAlunos > 0 ? `<p style="margin: 0 0 8px; color: #7f1d1d; font-size: 14px;"><strong>👥 Alunos:</strong> ${totalAlunos} aluno(s) ficarão sem turma</p>` : ''}
                    ${totalProvas > 0 ? `<p style="margin: 0 0 8px; color: #7f1d1d; font-size: 14px;"><strong>📝 Provas:</strong> ${totalProvas} prova(s) serão excluídas</p>` : ''}
                    <p style="margin: 0; color: #7f1d1d; font-size: 14px;">
                        <strong>📊 Resultados:</strong> Serão removidos
                    </p>
                </div>

                <div style="margin-bottom: 20px;">
                    <label style="
                        display: block; margin-bottom: 8px;
                        font-weight: 600; color: #374151; font-size: 14px;
                    ">
                        Para confirmar, digite <span style="
                            color: #dc2626; font-family: monospace; font-weight: 700;
                            background: #fef2f2; padding: 2px 6px; border-radius: 4px;
                        ">EXCLUIR TURMA</span>:
                    </label>
                    <input type="text" id="input-confirmacao-prof"
                        placeholder="Digite aqui..."
                        autocomplete="off"
                        style="
                            width: 100%; padding: 12px 14px; border: 2px solid #e5e7eb;
                            border-radius: 8px; font-size: 15px; font-weight: 600;
                            text-transform: uppercase; font-family: monospace;
                            letter-spacing: 1px; box-sizing: border-box;
                            transition: border-color 0.2s;
                        ">
                    <p id="msg-validacao-prof" style="
                        margin: 8px 0 0; font-size: 13px; color: #6b7280;
                        min-height: 18px;
                    "></p>
                </div>

                <div style="display: flex; gap: 10px;">
                    <button id="btn-cancelar-prof" type="button" style="
                        flex: 1; padding: 14px; background: #f3f4f6;
                        color: #374151; border: none; border-radius: 10px;
                        font-size: 15px; font-weight: 600; cursor: pointer;
                    ">Cancelar</button>
                    <button id="btn-confirmar-prof" type="button" disabled style="
                        flex: 1; padding: 14px; background: #dc2626;
                        color: white; border: none; border-radius: 10px;
                        font-size: 15px; font-weight: 600; cursor: not-allowed;
                        opacity: 0.4;
                    ">Excluir</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // ⚠️ IMPORTANTE: pega os elementos DEPOIS do appendChild
        const input = modal.querySelector('#input-confirmacao-prof');
        const btnConfirmar = modal.querySelector('#btn-confirmar-prof');
        const btnCancelar = modal.querySelector('#btn-cancelar-prof');
        const msgValidacao = modal.querySelector('#msg-validacao-prof');

        // Foco via JS (não usar autofocus no HTML, que pode travar)
        setTimeout(() => {
            try { input.focus(); } catch (e) {}
        }, 50);

        // Validação em tempo real
        input.addEventListener('input', () => {
            const valor = input.value.trim().toUpperCase();
            const valido = valor === 'EXCLUIR TURMA';

            if (valido) {
                btnConfirmar.disabled = false;
                btnConfirmar.style.cursor = 'pointer';
                btnConfirmar.style.opacity = '1';
                msgValidacao.textContent = '✅ Confirmação correta';
                msgValidacao.style.color = '#16a34a';
                input.style.borderColor = '#16a34a';
            } else {
                btnConfirmar.disabled = true;
                btnConfirmar.style.cursor = 'not-allowed';
                btnConfirmar.style.opacity = '0.4';
                msgValidacao.textContent = valor.length > 0 ? '❌ Digite exatamente: EXCLUIR TURMA' : '';
                msgValidacao.style.color = valor.length > 0 ? '#dc2626' : '#6b7280';
                input.style.borderColor = valor.length > 0 ? '#dc2626' : '#e5e7eb';
            }
        });

        // Fechar modal
        const fechar = (resultado) => {
            try { modal.remove(); } catch (e) {}
            resolve(resultado);
        };

        btnConfirmar.addEventListener('click', () => {
            const valor = input.value.trim().toUpperCase();
            if (valor === 'EXCLUIR TURMA') fechar(valor);
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !btnConfirmar.disabled) {
                e.preventDefault();
                btnConfirmar.click();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                btnCancelar.click();
            }
        });

        btnCancelar.addEventListener('click', () => fechar(null));

        modal.addEventListener('click', (e) => {
            if (e.target === modal) fechar(null);
        });
    });
}

async function confirmarExclusaoTurma() {
    if (!turmaParaExcluir) {
        mostrarAlerta('mostrarAlertaGeralMinhasTurmas', '❌ Nenhuma turma selecionada para exclusão', 'error');
        fecharModal('modalExcluirTurma');
        return;
    }
    
    try {
        const token = localStorage.getItem('auth_token');
        const turmaId = turmaParaExcluir.id || turmaParaExcluir;
        const turmaNome = turmaParaExcluir.nome;
        
        document.getElementById('modalExcluirConteudo').innerHTML = `
            <div style="text-align: center; padding: 20px;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: #4f46e5; margin-bottom: 15px;"></i>
                <p>Excluindo turma...</p>
                <p style="font-size: 0.9rem; color: #6b7280;">Por favor, aguarde.</p>
            </div>
        `;
        
        const buttons = document.querySelectorAll('#modalExcluirTurma button');
        buttons.forEach(btn => btn.disabled = true);
        
        const response = await fetch(`/api/turmas/${turmaId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        let data;
        if (response.headers.get('content-type')?.includes('application/json')) {
            data = await response.json();
        } else {
            const text = await response.text();
            data = { success: response.ok, message: text || 'Turma excluída' };
        }
        
        if (data.success) {
            mostrarAlerta('mostrarAlertaGeralMinhasTurmas', `✅ ${data.message || 'Turma excluída com sucesso!'}`, 'success');
            
            turmasProfessor = turmasProfessor.filter(t => t.id !== turmaId);
            
            atualizarListaTurmas();
            atualizarEstatisticasTurmas();
            atualizarSelectTurmas();
            
            fecharModal('modalExcluirTurma');
            
        } else {
            throw new Error(data.error || data.message || `Erro ${response.status}: ${response.statusText}`);
        }
        
    } catch (error) {
        console.error('❌ Erro ao excluir turma:', error);
        
        document.getElementById('modalExcluirConteudo').innerHTML = `
            <div style="text-align: center; padding: 20px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 2rem; color: #ef4444; margin-bottom: 15px;"></i>
                <h3 style="color: #7f1d1d;">Erro ao excluir turma</h3>
                <p style="color: #6b7280;">${error.message}</p>
                <div style="display: flex; gap: 10px; justify-content: center; margin-top: 20px;">
                    <button onclick="confirmarExclusaoTurma()" style="padding: 10px 20px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                        Tentar novamente
                    </button>
                    <button onclick="fecharModal('modalExcluirTurma')" style="padding: 10px 20px; background: #6b7280; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                        Cancelar
                    </button>
                </div>
            </div>
        `;
    } finally {
        const buttons = document.querySelectorAll('#modalExcluirTurma button');
        buttons.forEach(btn => btn.disabled = false);
    }
}

window.solicitarExclusaoTurma = solicitarExclusaoTurma;

window.confirmarExclusaoTurma = confirmarExclusaoTurma;

document.addEventListener('DOMContentLoaded', function() {

    
    const formNovaTurma = document.getElementById('formNovaTurma');

    if (formNovaTurma) {
        formNovaTurma.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const nome = document.getElementById('nomeTurma').value.trim();
            const disciplina = document.getElementById('disciplinaTurma').value.trim();
            const eixo = document.getElementById('eixoTurma').value;
            const descricao = document.getElementById('descricaoTurma').value.trim();
            
            if (!nome) {
                mostrarAlerta('mostrarAlertaGeralTurma', '⚠️ Digite o nome da turma', 'info');
                document.getElementById('nomeTurma').focus();
                return;
            }
            
            if (!disciplina) {
                mostrarAlerta('mostrarAlertaGeralTurma', '⚠️ Digite a disciplina', 'info');
                document.getElementById('disciplinaTurma').focus();
                return;
            }
            
            const btn = document.getElementById('btnCriarTurma');
            const originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Criando turma...';
            btn.disabled = true;
            
            const dadosTurma = {
                nome: nome,
                disciplina: disciplina,
                eixo: eixo,
                descricao: descricao || undefined
            };
            
            const resultado = await criarNovaTurma(dadosTurma);
            
            btn.innerHTML = originalText;
            btn.disabled = false;
            
            if (resultado.success) {
                mostrarAlerta('mostrarAlertaGeralTurma', resultado.mensagem, 'success');
                formNovaTurma.reset();
                
                await carregarTurmasProfessor();
                
                setTimeout(() => {
                    document.querySelector('[onclick="mostrarTab(\'turmas\')"]').click();
                }, 1500);
            } else {
                mostrarAlerta('mostrarAlertaGeralTurma', resultado.error, 'error');
            }
        });
    }
});

window.solicitarExclusaoTurma = solicitarExclusaoTurma;

window.confirmarExclusaoTurma = confirmarExclusaoTurma;