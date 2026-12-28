// frontend/js/aluno/prova-iniciar.js (extraído de aluno.js)

// Ex.: 147 -> "2h 27min"
function tempoLegivel(min) {
    min = Math.max(0, Math.round(Number(min) || 0));
    const h = Math.floor(min / 60), m = min % 60;
    return h ? `${h}h${m ? ' ' + m + 'min' : ''}` : `${m} min`;
}

// ============ FUNÇÃO CORRIGIDA - selecionarProva ============
async function selecionarProva(provaId) {
    console.log('🎯 selecionarProva chamada com ID:', provaId);
    
    if (typeof provasPendentes === 'undefined') {
        console.error('❌ provasPendentes não está definida!');
        mostrarMensagemAluno('Erro: Lista de provas não carregada. Tente recarregar a página.', 'info');
        return;
    }
    
    provaSelecionada = provasPendentes.find(p => p._id === provaId || p.id === provaId);
    
    if (!provaSelecionada) {
        console.error('❌ Prova não encontrada. IDs disponíveis:', provasPendentes.map(p => p._id || p.id));
        mostrarMensagemAluno('Prova não encontrada', 'info');
        return;
    }
    
    console.log('✅ Prova encontrada:', provaSelecionada.titulo);
    console.log('   horarioInicio:', provaSelecionada.horarioInicio);
    console.log('   horarioTermino:', provaSelecionada.horarioTermino);
    
    try {
        const token = localStorage.getItem('auth_token');        
        const response = await fetch(`${API_BASE_URL}/provas/${provaId}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            
            if (data.success && data.prova) {
                const index = provasPendentes.findIndex(p => p._id === provaId || p.id === provaId);
                if (index !== -1) {
                    provasPendentes[index] = {
                        ...provasPendentes[index],
                        ...data.prova,
                        horarioInicio: data.prova.horarioInicio || provasPendentes[index].horarioInicio,
                        horarioTermino: data.prova.horarioTermino || provasPendentes[index].horarioTermino,
                        duracaoMinutos: data.prova.duracaoMinutos || provasPendentes[index].duracaoMinutos,
                        duracaoFormatada: data.prova.duracaoFormatada || provasPendentes[index].duracaoFormatada,
                        periodo: data.prova.periodo || provasPendentes[index].periodo || '1'
                    };
                    
                    provaSelecionada = provasPendentes[index];
                    
                    console.log('✅ Dados atualizados:', {
                        inicio: provaSelecionada.horarioInicio,
                        termino: provaSelecionada.horarioTermino,
                        periodo: provaSelecionada.periodo
                    });
                }
            }
        }
    } catch (error) {
        console.log('⚠️ Não foi possível buscar horários:', error.message);
    }
    
    if (provaSelecionada.horarioInicio && provaSelecionada.horarioTermino) {
        const agora = new Date();
        
        const ano = agora.getFullYear();
        const mes = String(agora.getMonth() + 1).padStart(2, '0');
        const dia = String(agora.getDate()).padStart(2, '0');
        
        const inicioProva = new Date(`${ano}-${mes}-${dia}T${provaSelecionada.horarioInicio}:00`);
        const terminoProva = new Date(`${ano}-${mes}-${dia}T${provaSelecionada.horarioTermino}:00`);
        
        console.log('📅 Verificando horário:');
        console.log('   Agora:', agora.toLocaleString('pt-BR'));
        console.log('   Início:', inicioProva.toLocaleString('pt-BR'));
        console.log('   Término:', terminoProva.toLocaleString('pt-BR'));
        
        if (agora < inicioProva) {
            const minutosRestantes = Math.floor((inicioProva - agora) / (1000 * 60));
            let mensagem = `Esta prova só estará disponível a partir das ${provaSelecionada.horarioInicio}`;
            
            if (minutosRestantes > 0) {
                if (minutosRestantes > 60) {
                    const horas = Math.floor(minutosRestantes / 60);
                    mensagem += ` (em ${tempoLegivel(minutosRestantes)})`;
                } else {
                    mensagem += ` (em ${minutosRestantes} minuto${minutosRestantes > 1 ? 's' : ''})`;
                }
            }
            
            mostrarMensagemAluno(mensagem, 'info');
            return;
        }
        
        if (agora > terminoProva) {
            mostrarMensagemAluno(`⏰ O horário para esta prova terminou às ${provaSelecionada.horarioTermino}`, 'info');
            return;
        }
        
        console.log('✅ Prova disponível! Pode iniciar.');
    }
    
    const hoje = new Date();
    const dataLimiteObj = provaSelecionada.dataLimite ? new Date(provaSelecionada.dataLimite) : null;
    
    if (dataLimiteObj && hoje > dataLimiteObj) {
        mostrarMensagemAluno('⚠️ Esta prova já passou do prazo de entrega. Você não pode mais realizá-la.', 'info');
        return;
    }
    
    const dataLimite = provaSelecionada.dataLimite ? 
        new Date(provaSelecionada.dataLimite).toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }) : 'Sem data limite';
    
    let mostrarMensagemAlunoaData = '';
    if (dataLimiteObj) {
        const hojeSemHora = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
        const dataLimiteSemHora = new Date(dataLimiteObj.getFullYear(), dataLimiteObj.getMonth(), dataLimiteObj.getDate());
        const diffMs = dataLimiteSemHora - hojeSemHora;
        const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        
        if (diffDias === 0) {
            mostrarMensagemAlunoaData = `<div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 10px; margin: 10px 0; border-radius: 4px;">
                <strong><i class="fas fa-exclamation-triangle"></i> ATENÇÃO:</strong> A data limite é <strong>HOJE!</strong>
            </div>`;
        }
    }
    
    const modalContent = `
        <h4>${provaSelecionada.titulo || 'Prova sem título'}</h4>
        ${mostrarMensagemAlunoaData}
        
        <div style="display: flex; justify-content: center; margin-bottom: 15px;">
            <span style="
                background: ${provaSelecionada.periodo === '1' ? '#10b98120' : 
                            provaSelecionada.periodo === '2' ? '#f59e0b20' : 
                            provaSelecionada.periodo === '3' ? '#8b5cf620' : 
                            provaSelecionada.periodo === '4' ? '#ef444420' : '#6b728020'};
                color: ${provaSelecionada.periodo === '1' ? '#10b981' : 
                        provaSelecionada.periodo === '2' ? '#f59e0b' : 
                        provaSelecionada.periodo === '3' ? '#8b5cf6' : 
                        provaSelecionada.periodo === '4' ? '#ef4444' : '#6b7280'};
                padding: 6px 20px;
                border-radius: 30px;
                font-size: 0.9rem;
                font-weight: 600;
                display: inline-flex;
                align-items: center;
                gap: 8px;
                border: 1px solid ${provaSelecionada.periodo === '1' ? '#10b98140' : 
                                    provaSelecionada.periodo === '2' ? '#f59e0b40' : 
                                    provaSelecionada.periodo === '3' ? '#8b5cf640' : 
                                    provaSelecionada.periodo === '4' ? '#ef444440' : '#6b728040'};
            ">
                <i class="fas fa-calendar-week"></i>
                ${provaSelecionada.periodo ? provaSelecionada.periodo + 'º Período' : '1º Período'}
            </span>
        </div>
        
        ${provaSelecionada.horarioInicio && provaSelecionada.horarioTermino ? `
            <div style="background: linear-gradient(135deg, #f0f9ff, #e0f2fe); padding: 15px; border-radius: 8px; margin: 15px 0; border: 1px solid #bae6fd;">
                <p style="margin: 0 0 10px 0; color: #0369a1; font-weight: bold; display: flex; align-items: center; gap: 8px;">
                    <i class="far fa-clock"></i> 
                    Horário da Prova
                </p>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                    <div style="text-align: center;">
                        <div style="font-size: 0.85rem; color: #6b7280; margin-bottom: 5px;">Início</div>
                        <div style="font-size: 1.2rem; font-weight: bold; color: #10b981;">
                            ${provaSelecionada.horarioInicio}
                        </div>
                    </div>
                    <div style="text-align: center;">
                        <div style="font-size: 0.85rem; color: #6b7280; margin-bottom: 5px;">Término</div>
                        <div style="font-size: 1.2rem; font-weight: bold; color: #ef4444;">
                            ${provaSelecionada.horarioTermino}
                        </div>
                    </div>
                </div>
                <div style="text-align: center; margin-top: 10px;">
                    <div style="font-size: 0.85rem; color: #6b7280; margin-bottom: 5px;">Duração Total</div>
                    <div style="font-size: 1.3rem; font-weight: bold; color: #4f46e5;">
                        ${tempoLegivel(provaSelecionada.duracaoMinutos || 60)}
                    </div>
                </div>
            </div>
        ` : `
            <div style="background: linear-gradient(135deg, #fef3c7, #fde68a); padding: 15px; border-radius: 8px; margin: 15px 0; border: 1px solid #fbbf24;">
                <p style="margin: 0 0 10px 0; color: #92400e; font-weight: bold; display: flex; align-items: center; gap: 8px;">
                    <i class="far fa-clock"></i> 
                    Horário da Prova
                </p>
                <div style="text-align: center; padding: 10px;">
                    <div style="font-size: 1.1rem; font-weight: bold; color: #92400e;">
                        ⏰ Horário Flexível
                    </div>
                    <p style="color: #92400e; margin: 10px 0 0 0; font-size: 0.95rem;">
                        Esta prova pode ser realizada a qualquer momento até a data limite.
                    </p>
                </div>
            </div>
        `}
        
        <p><strong>Conteúdo:</strong> ${provaSelecionada.conteudo || 'Não especificado'}</p>
        
        <div style="background: #f9fafb; padding: 15px; border-radius: 8px; margin: 15px 0;">
            <p><i class="fas fa-info-circle"></i> <strong>Informações da Prova:</strong></p>
            <ul style="margin: 10px 0 0 0; padding-left: 20px;">
                <li><strong>Quantidade de questões:</strong> ${provaSelecionada.quantidadeQuestoes || '?'}</li>
                <li><strong>Turma:</strong> ${provaSelecionada.turma?.nome || provaSelecionada.turma?.disciplina || 'Não especificada'}</li>
                <li><strong>Professor:</strong> ${provaSelecionada.professor?.nome || provaSelecionada.professor || 'Não especificado'}</li>
                <li><strong>Data limite:</strong> ${dataLimite}</li>
                ${provaSelecionada.dificuldade ? `<li><strong>Dificuldade:</strong> ${provaSelecionada.dificuldade === 'facil' ? 'Fácil' : provaSelecionada.dificuldade === 'media' ? 'Média' : 'Difícil'}</li>` : ''}
                <li><strong><i class="fas fa-calendar-week"></i> Período:</strong> 
                    ${provaSelecionada.periodo ? provaSelecionada.periodo + 'º Período' : '1º Período'}
                </li>
            </ul>
        </div>
        
        <p><i class="fas fa-exclamation-triangle"></i> <strong>Atenção:</strong></p>
        <ul style="margin: 10px 0 0 0; padding-left: 20px; color: #6b7280;">
            <li>A prova começará assim que você clicar em "Iniciar Prova"</li>
            <li>O tempo será contado a partir do horário de início da prova</li>
            <li>Não recarregue a página durante a prova</li>
            <li><strong>No celular ou tablet, sair da tela da prova (outro app, tela inicial ou bloqueio) zera a nota</strong></li>
            <li>Após finalizar, não será possível retornar</li>
            <li>Certifique-se que a localização esteja habilitada para validar o acesso</li>
            ${mostrarMensagemAlunoaData ? '<li><strong>Esta prova precisa ser entregue HOJE!</strong></li>' : ''}
            ${provaSelecionada.horarioInicio ? 
                `<li><strong>Horário específico:</strong> Esta prova só pode ser realizada das <strong>${provaSelecionada.horarioInicio}</strong> às <strong>${provaSelecionada.horarioTermino}</strong> (${tempoLegivel(provaSelecionada.duracaoMinutos || 60)})</li>` : 
                ''}
        </ul>
    `;
    
    const modal = document.getElementById('modalIniciarProva');
    if (modal) {
        document.getElementById('modalProvaInfo').innerHTML = modalContent;
        mostrarModal('modalIniciarProva');
    } else {
        console.error('❌ Modal não encontrado');
    }
}

// Função para iniciar prova selecionada (chamada pelo modal)
async function iniciarProvaSelecionada() {
    if (!provaSelecionada) {
        mostrarMensagemAluno('Nenhuma prova selecionada', 'info');
        return;
    }
    
    console.log('🔄 Iniciando prova selecionada:', provaSelecionada._id);
    
    fecharModal('modalIniciarProva');
    
    iniciarProva(provaSelecionada._id);
}

// Mudar de página derruba a tela cheia. Por isso, a validação e a prova
// abrem num quadro por cima da área do aluno.
function abrirEmTelaCheia(url) {
    if (!document.documentElement.requestFullscreen) {
        window.location.href = url; // navegador sem tela cheia (ex.: iPhone)
        return;
    }
    const quadro = document.createElement('iframe');
    quadro.id = 'telaProva';
    quadro.title = 'Prova';
    quadro.allow = 'camera; geolocation; fullscreen';
    quadro.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483647;background:#fff';
    quadro.addEventListener('load', () => {
        let destino;
        try { destino = quadro.contentWindow.location; destino.pathname; } catch (_) { window.location.href = url; return; }
        // Terminou, cancelou ou saiu: volta à navegação normal
        if (!/(validar-face-prova|realizar-prova)/.test(destino.pathname)) window.location.replace(destino.href);
        else quadro.contentWindow.focus();
    });
    // Se o aluno sair da tela cheia, avisa a prova para registrar
    let cheia = document.fullscreenElement === document.documentElement;
    document.addEventListener('fullscreenchange', () => {
        const pagina = quadro.contentWindow;
        if (!document.fullscreenElement && cheia && pagina.location.pathname.includes('realizar-prova')) {
            pagina.document.dispatchEvent(new Event('fullscreenchange'));
        }
        cheia = document.fullscreenElement === document.documentElement;
    });
    quadro.src = url;
    document.body.appendChild(quadro);
}

// ============ FUNÇÃO PARA INICIAR PROVA ============
async function iniciarProva(provaId) {
    console.log('🚀 Iniciando prova com ID:', provaId);
    
    try {
        const token = localStorage.getItem('auth_token');
        if (!token) {
            mostrarMensagemAluno('Você precisa estar logado para acessar a prova', 'info');
            window.location.href = '/login.html';
            return;
        }
        
        const userData = localStorage.getItem('user_data');
        if (!userData) {
            mostrarMensagemAluno('Dados do usuário não encontrados', 'info');
            window.location.href = '/login.html';
            return;
        }
        
        const usuario = JSON.parse(userData);
        if (usuario.role !== 'aluno') {
            mostrarMensagemAluno('Apenas alunos podem acessar provas', 'info');
            window.location.href = usuario.role === 'professor' ? '/index.html' : '/login.html';
            return;
        }
        
        mostrarLoading('Preparando acesso à prova...');
        
        const acessoResponse = await fetch(`${API_BASE_URL}/provas/${provaId}/acesso`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        const acessoData = await acessoResponse.json();
        
        if (!acessoResponse.ok || !acessoData.success) {
            throw new Error(acessoData.error || 'Erro ao acessar a prova');
        }
        
        if (!acessoData.provaToken) {
            throw new Error('Token de acesso não gerado');
        }
        
        const exigeFaceId = acessoData.exigirFaceId === true;
        console.log('🔐 API exige Face ID para esta prova?', exigeFaceId ? 'SIM ✅' : 'NÃO ❌');
        
        if (exigeFaceId) {
            console.log('🔍 Verificando Face ID do aluno...');
            
            const faceResponse = await fetch(`/api/auth/verificar-face/${usuario.id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const faceData = await faceResponse.json();
            esconderLoading();
            
            if (!faceData.success) {
                console.error('❌ Erro ao verificar face:', faceData.error);
                mostrarMensagemAluno('Erro ao verificar cadastro facial. Tente novamente.', 'info');
                return;
            }
            
            if (!faceData.temFace) {
                console.log('⚠️ Usuário sem Face ID cadastrada');
                const confirmar = await confirm('📸 Esta prova exige validação facial. Você precisa cadastrar sua Face ID antes de acessar. Deseja cadastrar agora?');
                if (confirmar) {
                    window.location.href = '/capturar-face.html';
                }
                return;
            }
            
            console.log('✅ Face ID encontrada! Redirecionando para validação facial...');
            
            localStorage.setItem('provaToken_temp', acessoData.provaToken);
            localStorage.setItem('provaId_temp', provaId);
            if (acessoData.prova) {
                localStorage.setItem('provaData_temp', JSON.stringify(acessoData.prova));
            }
            
            abrirEmTelaCheia(`/validar-face-prova.html?provaId=${provaId}`);
            return;
        }
        
        console.log('✅ Face ID NÃO exigido - Redirecionando direto para a prova');
        
        localStorage.setItem('provaToken', acessoData.provaToken);
        localStorage.setItem('provaAtual', provaId);
        if (acessoData.prova) {
            localStorage.setItem('provaData', JSON.stringify(acessoData.prova));
        }
        
        esconderLoading();
        // Sem validação facial: a tela cheia entra já
        await document.documentElement.requestFullscreen?.().catch(() => {});
        abrirEmTelaCheia(`/realizar-prova.html?token=${acessoData.provaToken}`);
        
    } catch (error) {
        console.error('❌ Erro ao iniciar prova:', error);
        esconderLoading();
        
        localStorage.removeItem('provaToken_temp');
        localStorage.removeItem('provaData_temp');
        localStorage.removeItem('provaId_temp');
        
        let mensagem = 'Erro ao acessar a prova. ';
        
        if (error.message.includes('401') || error.message.includes('token')) {
            mensagem += 'Sua sessão expirou. Faça login novamente.';
            localStorage.clear();
            setTimeout(() => {
                window.location.href = '/login.html';
            }, 2000);
        } else if (error.message.includes('403')) {
            mensagem += 'Você não tem permissão para acessar esta prova.';
        } else if (error.message.includes('404')) {
            mensagem += 'Prova não encontrada.';
        } else if (error.message.includes('já realizou')) {
            mensagem += 'Você já completou esta prova.';
        } else if (error.message.includes('data limite')) {
            mensagem += 'O prazo para esta prova já expirou.';
        } else {
            mensagem += error.message || 'Tente novamente.';
        }
        
        mostrarMensagemAluno(mensagem, 'info');
    }
}

// Ver resultado da prova
function verResultado(provaId) {
    console.log('🔍 Prova ID recebido:', provaId);
    
    if (!provaId || provaId === 'undefined' || provaId === 'null') {
        mostrarMensagemAluno('Erro: ID da prova não encontrado. Tente recarregar a página.', 'info');
        return;
    }
    
    if (provaId.length !== 24 || !/^[0-9a-fA-F]{24}$/.test(provaId)) {
        console.error('❌ ID da prova inválido:', provaId);
        mostrarMensagemAluno('ID da prova inválido. Contate o administrador.', 'info');
        return;
    }
    
    const token = localStorage.getItem('auth_token');
    
    fetch(`${API_BASE_URL}/aluno/provas/${provaId}/resultado`, {
        headers: {
            'Authorization': `Bearer ${token}`
        }
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            if (data.status === 'corrigida' && data.nota !== null) {
                window.location.href = `resultado-aluno.html?provaId=${provaId}`;
            } else if (data.status === 'pendente') {
                mostrarMensagemAluno('⌛ Sua prova ainda está sendo corrigida pelo professor. Você receberá uma notificação quando a correção estiver disponível.', 'info');
            } else {
                mostrarMensagemAluno('ℹ️ ' + (data.mensagem || 'Status da prova não disponível.'));
            }
        } else {
            mostrarMensagemAluno('❌ ' + data.error, 'info');
        }
    })
    .catch(error => {
        console.error('Erro ao verificar status:', error);
        mostrarMensagemAluno('Erro ao verificar status da prova. Tente novamente.', 'info');
    });
}

// Função para verificar atualizações de status periodicamente
function verificarAtualizacoesStatus() {
    if (!usuario || usuario.role !== 'aluno') return;
    
    const token = localStorage.getItem('auth_token');
    if (!token) return;
    
    setInterval(() => {
        fetch(`${API_BASE_URL}/aluno/provas`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const provasAtualizadas = data.provas || [];
                const temNovaCorrecao = provasAtualizadas.some(p => 
                    (p.status === 'concluida' && p.nota !== null) || 
                    p.status === 'concluida'
                );
                
                if (temNovaCorrecao) {
                    console.log('🔄 Nova correção disponível, atualizando lista...');
                    carregarProvasConcluidas();
                    
                    if (!document.hidden) {
                        console.log('📬 Nova correção disponível!');
                    }
                }
            }
        })
        .catch(error => console.error('Erro ao verificar atualizações:', error));
    }, 30000);
}