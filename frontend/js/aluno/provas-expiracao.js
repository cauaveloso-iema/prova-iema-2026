// frontend/js/aluno/provas-expiracao.js (extraído de aluno.js)

// ============ VERIFICAR E CANCELAR PROVAS EXPIRADAS ============
async function verificarECancelarProvasExpiradas() {
    try {
        const token = localStorage.getItem('auth_token');
        const userData = localStorage.getItem('user_data');
        
        if (!token || !userData) return;
        
        const usuario = JSON.parse(userData);
        if (usuario.role !== 'aluno') return;
        
        const notificacoesExibidas = JSON.parse(localStorage.getItem('notificacoesCancelamentoExibidas') || '{}');
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas/pendentes`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        if (!data.success) return;
        
        const provasPendentes = data.provas || [];
        
        const agora = new Date();
        const ano = agora.getFullYear();
        const mes = String(agora.getMonth() + 1).padStart(2, '0');
        const dia = String(agora.getDate()).padStart(2, '0');
        
        let cancelouAlguma = false;
        
        for (const prova of provasPendentes) {
            if (prova.status === 'cancelada' || prova.status === 'finalizada') {
                console.log(`⏭️ Prova "${prova.titulo}" já está ${prova.status}`);
                continue;
            }
            
            if (prova.dataLimite) {
                const dataLimiteObj = new Date(prova.dataLimite);
                const dataLimiteFimDia = new Date(dataLimiteObj);
                dataLimiteFimDia.setHours(23, 59, 59, 999);
                
                if (agora > dataLimiteFimDia) {
                    console.log(`⚠️ Prova "${prova.titulo}" expirou (data limite)! Cancelando...`);
                    
                    const cancelResponse = await fetch(`${API_BASE_URL}/provas/${prova._id}/cancelar`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            motivo: 'Prazo de entrega expirado - Cancelamento automático',
                            estatisticas: {
                                dataExpiracao: dataLimiteObj.toISOString(),
                                dataCancelamento: agora.toISOString(),
                                motivo: 'prazo_expirado'
                            },
                            respostasAtuais: [],
                            tempoTotal: 0
                        })
                    });
                    
                    const cancelData = await cancelResponse.json();
                    
                    if (cancelData.success) {
                        cancelouAlguma = true;
                        console.log(`✅ Prova cancelada: ${cancelData.message}`);
                        
                        const chaveNotificacao = `notificacao_${prova._id}`;
                        if (!notificacoesExibidas[chaveNotificacao]) {
                            mostrarNotificacaoHorarioEncerrado(prova.titulo, 'data limite');
                            notificacoesExibidas[chaveNotificacao] = new Date().toLocaleString('pt-BR');
                            localStorage.setItem('notificacoesCancelamentoExibidas', JSON.stringify(notificacoesExibidas));
                        }
                    }
                    
                    continue;
                }
            }
            
            if (prova.horarioInicio && prova.horarioTermino) {
                const terminoProva = new Date(`${ano}-${mes}-${dia}T${prova.horarioTermino}:00`);
                
                if (agora > terminoProva) {
                    console.log(`🚫 Prova "${prova.titulo}" - horário encerrado às ${prova.horarioTermino}`);
                    
                    const cancelResponse = await fetch(`${API_BASE_URL}/provas/${prova._id}/cancelar`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            motivo: `Horário da prova encerrado às ${prova.horarioTermino}`,
                            estatisticas: {
                                horarioTermino: prova.horarioTermino,
                                dataCancelamento: agora.toISOString(),
                                motivo: 'horario_encerrado'
                            },
                            respostasAtuais: [],
                            tempoTotal: 0
                        })
                    });
                    
                    const cancelData = await cancelResponse.json();
                    
                    if (cancelData.success) {
                        cancelouAlguma = true;
                        console.log(`✅ Prova cancelada (horário): ${cancelData.message}`);
                        
                        const chaveNotificacao = `notificacao_${prova._id}`;
                        if (!notificacoesExibidas[chaveNotificacao]) {
                            mostrarNotificacaoHorarioEncerrado(prova.titulo, prova.horarioTermino);
                            notificacoesExibidas[chaveNotificacao] = new Date().toLocaleString('pt-BR');
                            localStorage.setItem('notificacoesCancelamentoExibidas', JSON.stringify(notificacoesExibidas));
                        }
                    }
                }
            }
        }
        
        if (cancelouAlguma) {
            console.log('🔄 Recarregando listas após cancelamentos...');
            await carregarProvasPendentes();
            await carregarProvasConcluidas();
        }
        
    } catch (error) {
        console.error('Erro ao verificar provas expiradas:', error);
    }
}

// ============ FUNÇÃO PARA LIMPAR REGISTROS ANTIGOS ============
function limparRegistrosCancelamentoAntigos() {
    const notificacoes = JSON.parse(localStorage.getItem('notificacoesCancelamentoExibidas') || '{}');
    const umMesAtras = new Date();
    umMesAtras.setMonth(umMesAtras.getMonth() - 1);
    
    let mudou = false;
    
    Object.keys(notificacoes).forEach(chave => {
        const dataStr = notificacoes[chave];
        const data = new Date(dataStr.split(' ')[0].split('/').reverse().join('-'));
        
        if (!isNaN(data.getTime()) && data < umMesAtras) {
            delete notificacoes[chave];
            mudou = true;
        }
    });
    
    if (mudou) {
        localStorage.setItem('notificacoesCancelamentoExibidas', JSON.stringify(notificacoes));
        console.log('🧹 Registros antigos de cancelamento limpos');
    }
}

// ============ NOTIFICAÇÃO DE HORÁRIO ENCERRADO ============
function mostrarNotificacaoHorarioEncerrado(tituloProva, horarioTermino) {
    const notificacao = document.createElement('div');
    notificacao.style.cssText = `
        position: fixed;
        top: 80px;
        right: 20px;
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: white;
        padding: 15px 25px;
        border-radius: 12px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        z-index: 9999;
        display: flex;
        align-items: center;
        gap: 15px;
        animation: slideInRight 0.3s ease;
        max-width: 400px;
        border-left: 4px solid #fff;
    `;
    
    notificacao.innerHTML = `
        <div style="background: rgba(255,255,255,0.2); width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center;">
            <i class="fas fa-clock" style="font-size: 1.2rem;"></i>
        </div>
        <div style="flex: 1;">
            <strong style="font-size: 1rem; display: block; margin-bottom: 5px;">⏰ Horário Encerrado</strong>
            <p style="margin: 0; font-size: 0.9rem; opacity: 0.9;">
                A prova "${tituloProva.length > 50 ? tituloProva.substring(0, 47) + '...' : tituloProva}" 
                foi cancelada porque o horário terminou às ${horarioTermino}.
            </p>
        </div>
        <button onclick="this.parentElement.remove()" style="background: none; border: none; color: white; font-size: 1.2rem; cursor: pointer; opacity: 0.7;">&times;</button>
    `;
    
    document.body.appendChild(notificacao);
    
    setTimeout(() => {
        if (notificacao.parentNode) {
            notificacao.style.animation = 'slideOutRight 0.3s ease';
            setTimeout(() => notificacao.remove(), 300);
        }
    }, 8000);
}

// ============ FUNÇÃO PARA VERIFICAR PROVAS CANCELADAS NÃO NOTIFICADAS ============
async function verificarProvasCanceladasNaoNotificadas() {
    try {
        const token = localStorage.getItem('auth_token');
        const userData = localStorage.getItem('user_data');
        
        if (!token || !userData) return;
        
        const usuario = JSON.parse(userData);
        if (usuario.role !== 'aluno') return;
        
        console.log('🔍 Verificando provas canceladas não notificadas...');
        
        const notificacoesExibidas = JSON.parse(localStorage.getItem('notificacoesCancelamentoExibidas') || '{}');
        
        const response = await fetch(`${API_BASE_URL}/aluno/provas`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        const data = await response.json();
        if (!data.success) return;
        
        const todasProvas = data.provas || [];
        const provasCanceladas = todasProvas.filter(p => 
            p.cancelada === true || 
            p.status === 'cancelada' || 
            p.motivoCancelamento
        );
        
        console.log(`📊 Encontradas ${provasCanceladas.length} provas canceladas`);
        
        let notificouAlguma = false;
        
        for (const prova of provasCanceladas) {
            const chaveNotificacao = `notificacao_${prova._id}`;
            
            if (notificacoesExibidas[chaveNotificacao]) {
                continue;
            }
            
            let motivo = 'prazo expirado';
            let horarioExibicao = 'data limite';
            
            if (prova.motivoCancelamento) {
                const motivoLower = prova.motivoCancelamento.toLowerCase();
                if (motivoLower.includes('horário') || motivoLower.includes('horario')) {
                    motivo = 'horário encerrado';
                    horarioExibicao = prova.horarioTermino || 'horário limite';
                }
            }
            
            console.log(`🔔 Primeira visualização da prova cancelada: "${prova.titulo}"`);
            
            mostrarNotificacaoHorarioEncerrado(prova.titulo, horarioExibicao);
            
            notificacoesExibidas[chaveNotificacao] = new Date().toLocaleString('pt-BR');
            localStorage.setItem('notificacoesCancelamentoExibidas', JSON.stringify(notificacoesExibidas));
            
            notificouAlguma = true;
        }
        
        if (notificouAlguma) {
            console.log('✅ Notificações de provas canceladas exibidas com sucesso!');
        }
        
    } catch (error) {
        console.error('❌ Erro ao verificar provas canceladas:', error);
    }
}

// Adicionar verificação periódica de provas expiradas
function iniciarVerificacaoPeriodica() {
    console.log('🔄 Iniciando verificações periódicas (data limite + horário)...');
    
    setInterval(() => {
        console.log('⏱️ Executando verificação de expiração...');
        verificarECancelarProvasExpiradas();
    }, 30000);
    
    setTimeout(() => {
        verificarECancelarProvasExpiradas();
    }, 3000);
    
    setInterval(() => {
        console.log('⏱️ Verificando provas canceladas não notificadas...');
        verificarProvasCanceladasNaoNotificadas();
    }, 300000);
}

// ============ ADICIONAR ANIMAÇÕES (se não existirem) ============
if (!document.querySelector('#animacoesNotificacoes')) {
    const animacoesStyle = document.createElement('style');
    animacoesStyle.id = 'animacoesNotificacoes';
    animacoesStyle.textContent = `
        @keyframes slideInRight {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOutRight {
            from { transform: translateX(0); opacity: 1; }
            to { transform: translateX(100%); opacity: 0; }
        }
    `;
    document.head.appendChild(animacoesStyle);
}

function verificarDatasProvasPendentes() {
    const hoje = new Date();
    
    provasPendentes.forEach(prova => {
        if (prova.dataLimite) {
            const dataLimite = new Date(prova.dataLimite);
            
            const dataLimiteFimDia = new Date(dataLimite);
            dataLimiteFimDia.setHours(23, 59, 59, 999);
            
            const diffMs = dataLimiteFimDia - hoje;
            const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24));
            
            console.log(`📅 Verificação: ${prova.titulo}`);
            console.log(`   Hoje: ${hoje.toISOString()}`);
            console.log(`   Limite original: ${dataLimite.toISOString()}`);
            console.log(`   Limite fim do dia: ${dataLimiteFimDia.toISOString()}`);
            console.log(`   Diferença em dias: ${diffDias}`);
            
            if (diffDias < 0) {
                console.log(`⚠️ Prova "${prova.titulo}" expirou (data limite: ${dataLimite.toLocaleDateString('pt-BR')})`);
            }
        }
    });
}

setInterval(verificarDatasProvasPendentes, 60000);
