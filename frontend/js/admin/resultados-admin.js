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

// ============================================================================
// MÓDULO RESULTADOS ADMIN
// Arquivo: frontend/js/admin/resultados-admin.js
// ============================================================================  

(function () {
    'use strict';

// PDF dentro do aplicativo: gera o arquivo e baixa (mesmo caminho do backup)
window.baixarPdfApp = function (html, nome) {
    const deitado = /@page\s*\{[^}]*landscape/i.test(html);
    const largura = deitado ? 1123 : 794;
    const aviso = document.createElement('div');
    aviso.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f1535;color:#fff;padding:14px;border-radius:10px;text-align:center';
    aviso.textContent = 'Preparando o download...';
    const quadro = document.createElement('iframe');
    quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + largura + 'px;height:1123px;border:0';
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
            html2canvas: { scale: 1.5, useCORS: true, windowWidth: largura },
            jsPDF: { unit: 'mm', format: 'a4', orientation: deitado ? 'landscape' : 'portrait' },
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

    const ResultadosAdminModule = {          
        
        // ============================================================================
        // MÓDULO DE RESULTADOS - ADMIN (VERSÃO CORRIGIDA)
        // ============================================================================

        // ============ LOAD RESULTADOS (VERSÃO CORRIGIDA COM NOTAS MANUAIS) ============
        async loadResultados() {
            const contentArea = document.getElementById('contentArea');
            
            contentArea.innerHTML = `
                <div class="loading-spinner">
                    <div class="spinner"></div>
                    <p>Carregando resultados...</p>
                </div>
                <style>
                    .loading-spinner { text-align: center; padding: 60px; background: white; border-radius: 12px; }
                    .spinner { width: 40px; height: 40px; border: 4px solid #f3f3f3; border-top: 4px solid #0d6efd; border-radius: 50%; margin: 0 auto 15px; animation: spin 1s linear infinite; }
                    @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                </style>
            `;

            try {
                const token = localStorage.getItem('auth_token');
                
                // 🔥 BUSCAR RESULTADOS DA COLEÇÃO PROVAREALIZADA (QUE TEM NOTAS MANUAIS)
                const response = await fetch('/api/admin/todos-resultados', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                const data = await response.json();
                
                console.log('📊 Todos os resultados (incluindo notas manuais):', data);

                if (!data.success) {
                    throw new Error(data.error || 'Erro ao carregar resultados');
                }

                if (!data.resultados || data.resultados.length === 0) {
                    contentArea.innerHTML = this.renderSemResultados();
                    return;
                }

                // 🔥 PROCESSAR RESULTADOS CORRETAMENTE
                const resultados = data.resultados.map(r => ({
                    id: r.id || r._id,
                    alunoId: r.alunoId,
                    alunoNome: r.alunoNome || 'Aluno',
                    interrupcoes: r.interrupcoes,
                    alunoEmail: r.alunoEmail || '',
                    alunoMatricula: r.alunoMatricula || '',
                    alunoTurma: r.alunoTurma || '',
                    provaId: r.provaId,
                    provaTitulo: r.provaTitulo || 'Prova',
                    // 🆕 usados pelos filtros (se a API não mandar, vêm da lista de provas)
                    professorId: r.professorId || (r.professor && (r.professor._id || r.professor.id)) || (r.prova && (r.prova.professorId || r.prova.criadoPor)) || '',
                    professorNome: r.professorNome || (r.professor && r.professor.nome) || (r.prova && (r.prova.professorNome || (r.prova.professor && r.prova.professor.nome))) || '',
                    disciplina: r.disciplina || r.provaDisciplina || (r.prova && r.prova.disciplina) || '',
                    prova: r.prova && typeof r.prova === 'object' ? r.prova : undefined,
                    dataRealizacao: r.dataRealizacao || r.createdAt,
                    // 🔥 NOTA AUTOMÁTICA (online)
                    notaAutomatica: r.notaAutomatica !== undefined ? r.notaAutomatica : r.nota,
                    notaAutomaticaLiberada: r.notaAutomaticaLiberada !== undefined ? r.notaAutomaticaLiberada : r.notaLiberada,
                    // 🔥 NOTA MANUAL (impressa)
                    notaManual: r.notaManual,
                    notaManualLiberada: r.notaManualLiberada,
                    notaManualObservacao: r.notaManualObservacao,
                    notaManualData: r.notaManualData,
                    notaManualAtribuidaPor: r.notaManualAtribuidaPor,
                    // 🔥 NOTA FINAL (manual tem prioridade)
                    nota: r.notaManual !== null && r.notaManual !== undefined ? r.notaManual : r.nota,
                    notaLiberada: r.notaManualLiberada || r.notaLiberada,
                    tipoNota: r.tipoNota || (r.notaManual !== null ? 'manual' : 'automatica'),
                    acertos: r.acertos || 0,
                    total: r.total || 0,
                    tempoGasto: r.tempoGasto || 0,
                    status: r.status || (r.nota !== null ? (r.nota >= 7 ? 'aprovado' : 'reprovado') : 'pendente'),
                    cancelada: r.cancelada || false,
                    motivoCancelamento: r.motivoCancelamento,
                    resultadoDetalhado: r.resultadoDetalhado || [],
                    resultadoDetalhadoManual: r.resultadoDetalhadoManual || [],
                    estruturaProva: r.estruturaProva || null,
                    resumoCorrecao: r.resumoCorrecao || null,
                    origem: r.origem,
                    _manualSemRespostas: false,
                    observacoes: r.observacoes || '',
                    createdAt: r.createdAt
                }));

                // 🔥 Prova impressa: registros antigos guardavam o detalhe MC "em branco" (correto=false).
                // Isso zerava os acertos na visualização/edição. Ignora esse detalhe vazio e usa os acertos salvos.
                resultados.forEach(res => {
                    if (res.tipoNota !== 'manual') return;
                    const det = Array.isArray(res.resultadoDetalhado) ? res.resultadoDetalhado : [];
                    const mcDet = det.filter(d => d && d.tipo !== 'discursiva');
                    const semRespostas = mcDet.length > 0 && mcDet.every(d => (d.respostaAluno === null || d.respostaAluno === undefined || d.respostaAluno === '') && d.correto !== true);
                    if (!semRespostas) return;
                    res._manualSemRespostas = true;
                    res.resultadoDetalhado = det.filter(d => d && d.tipo === 'discursiva');
                    const rcOld = res.resumoCorrecao || {};
                    res.resumoCorrecao = Object.assign({}, rcOld, {
                        mcComDetalhe: 0,
                        mcAcertos: res.acertos > 0 ? res.acertos : null
                    });
                });

                console.log('📊 Resultados processados:', {
                    total: resultados.length,
                    comNotaManual: resultados.filter(r => r.tipoNota === 'manual').length,
                    comNotaAutomatica: resultados.filter(r => r.tipoNota === 'automatica').length
                });

                // 🆕 Completa professor/disciplina/turma (para os filtros)
                await this.rfPrepararDados(resultados);

                // Calcular estatísticas
                const aprovados = resultados.filter(r => r.nota && r.nota >= 7 && !r.cancelada).length;
                const reprovados = resultados.filter(r => r.nota && r.nota < 7 && !r.cancelada).length;
                const pendentes = resultados.filter(r => r.nota === null || r.nota === undefined).length;
                const cancelados = resultados.filter(r => r.cancelada).length;
                const notasValidas = resultados.filter(r => r.nota !== null && r.nota !== undefined && !r.cancelada).map(r => r.nota);
                const mediaGeral = notasValidas.length > 0 ? (notasValidas.reduce((a,b) => a+b,0) / notasValidas.length).toFixed(2) : '0.00';
                const taxaAprovacao = notasValidas.length > 0 ? ((aprovados / notasValidas.length) * 100).toFixed(1) : '0.0';
                
                // Total de alunos e provas únicos
                const totalAlunos = new Set(resultados.map(r => r.alunoId)).size;
                const totalProvas = new Set(resultados.map(r => r.provaId)).size;

                const estatisticas = {
                    totalResultados: resultados.length,
                    totalAlunos,
                    totalProvas,
                    aprovados,
                    reprovados,
                    pendentes,
                    cancelados,
                    mediaGeral,
                    taxaAprovacao,
                    notasManuais: resultados.filter(r => r.tipoNota === 'manual').length,
                    notasAutomaticas: resultados.filter(r => r.tipoNota === 'automatica').length
                };

                // Armazenar dados
                this.resultadosCompletos = resultados;
                this.resultadosFiltrados = resultados;
                this.paginaAtual = 1;
                this.itensPorPagina = 15;

                // Preparar dados para gráficos
                const dadosGraficos = this.prepararDadosGraficos(resultados);

                // Renderizar a página
                contentArea.innerHTML = this.renderResultadosCompleto(resultados, estatisticas);

                // Renderizar tabela e gráficos
                setTimeout(() => {
                    const tbody = document.getElementById('tabelaResultadosBody');
                    if (tbody) {
                        tbody.innerHTML = this.gerarLinhasResultados(resultados);
                        console.log('✅ Tabela de resultados renderizada com notas manuais');
                    }
                    
                    this.inicializarGraficosResultados(dadosGraficos);
                    this.configurarEventosResultados();
                    this.filtrarTabelaResultados();   // 🆕 aplica filtros salvos, atualiza tabela e cards
                }, 100);

            } catch (error) {
                console.error('❌ Erro ao carregar resultados:', error);
                contentArea.innerHTML = this.renderErro(error.message);
            }
        },

        processarResultadosReais(dashboardData, provasData, alunosData, resultadosAPI) {
            const resultados = [];
            const alunosMap = new Map();
            const provasMap = new Map();
            
            // Mapear alunos com dados COMPLETOS
            if (alunosData?.success && alunosData.usuarios) {
                alunosData.usuarios.forEach(aluno => {
                    alunosMap.set(aluno._id, {
                        id: aluno._id,
                        nome: aluno.nome || 'Aluno',
                        email: aluno.email || '',
                        matricula: aluno.matricula || '',
                        turma: aluno.turma || '',
                        curso: aluno.curso || ''
                    });
                });
            }

            // Mapear provas
            if (provasData?.success && provasData.provas) {
                provasData.provas.forEach(prova => {
                    provasMap.set(prova.id, {
                        id: prova.id,
                        titulo: prova.titulo || 'Prova',
                        disciplina: prova.disciplina || '',
                        turma: prova.turma?.nome || ''
                    });
                });
            }

            // 1. Processar resultados da API de resultados (dados mais completos)
            if (resultadosAPI?.success && resultadosAPI.resultados) {
                resultadosAPI.resultados.forEach(r => {
                    const aluno = alunosMap.get(r.alunoId) || {};
                    const prova = provasMap.get(r.provaId) || {};
                    
                    // Determinar status baseado na nota
                    let status = 'pendente';
                    if (r.nota !== null && r.nota !== undefined) {
                        status = r.nota >= 7 ? 'aprovado' : 'reprovado';
                    }
                    
                    resultados.push({
                        id: r.id || r._id || `res-${Date.now()}-${Math.random()}`,
                        tipo: 'individual',
                        alunoId: r.alunoId,
                        alunoNome: r.alunoNome || aluno.nome || 'Aluno',
                        interrupcoes: r.interrupcoes,
                        alunoEmail: r.alunoEmail || aluno.email || '',
                        alunoMatricula: aluno.matricula || '',
                        alunoTurma: r.turmaNome || prova.turma || aluno.turma || '',
                        alunoCurso: aluno.curso || '',
                        provaId: r.provaId,
                        provaTitulo: r.provaTitulo || prova.titulo || 'Prova',
                        dataRealizacao: r.dataEntrega || r.dataRealizacao || r.createdAt,
                        nota: r.nota !== undefined ? parseFloat(r.nota) : null,
                        acertos: r.acertos || 0,
                        total: r.total || 0,
                        tempoGasto: r.tempoGasto || 0,
                        status: status,
                        resultadoDetalhado: r.resultadoDetalhado || [],
                        observacoes: r.observacoes || '',
                        corrigidoPor: r.corrigidoPor || null,
                        dataCorrecao: r.dataCorrecao || null
                    });
                });
            }

            // 2. Processar atividades do dashboard (para complementar)
            if (dashboardData?.data?.atividadesRecentes) {
                dashboardData.data.atividadesRecentes.forEach(ativ => {
                    if (ativ.tipo === 'resultado') {
                        // Verificar se já existe este resultado
                        const existe = resultados.some(r => 
                            r.alunoNome === ativ.usuario && 
                            r.provaTitulo === ativ.prova &&
                            new Date(r.dataRealizacao).toDateString() === new Date(ativ.data).toDateString()
                        );

                        if (!existe) {
                            const aluno = alunosMap.get(ativ.usuarioId) || {};
                            
                            // Determinar status baseado na nota
                            let status = 'pendente';
                            if (ativ.nota !== null && ativ.nota !== undefined) {
                                status = ativ.nota >= 7 ? 'aprovado' : 'reprovado';
                            }
                            
                            resultados.push({
                                id: ativ.id || `ativ-${Date.now()}-${Math.random()}`,
                                tipo: 'individual',
                                alunoId: ativ.usuarioId,
                                alunoNome: ativ.usuario || aluno.nome || 'Aluno',
                                alunoEmail: aluno.email || '',
                                alunoMatricula: aluno.matricula || '',
                                alunoTurma: aluno.turma || '',
                                alunoCurso: aluno.curso || '',
                                provaId: ativ.provaId,
                                provaTitulo: ativ.prova || 'Prova',
                                dataRealizacao: ativ.data,
                                nota: ativ.nota !== undefined ? parseFloat(ativ.nota) : null,
                                acertos: ativ.acertos || 0,
                                total: ativ.total || 0,
                                tempoGasto: ativ.tempoGasto || 0,
                                status: status,
                                acao: ativ.acao || 'finalizou a prova',
                                resultadoDetalhado: ativ.resultadoDetalhado || [],
                                observacoes: ativ.observacoes || ''
                            });
                        }
                    }
                });
            }

            // Ordenar por data (mais recentes primeiro)
            return resultados.sort((a, b) => new Date(b.dataRealizacao) - new Date(a.dataRealizacao));
        },

        calcularEstatisticasReais(resultados) {
            const individuais = resultados.filter(r => r.tipo === 'individual');
            
            let somaNotas = 0;
            let totalNotas = 0;
            let aprovados = 0;
            let reprovados = 0;
            let pendentes = 0;
            const notas = [];
            const tempos = [];
            
            individuais.forEach(r => {
                if (r.nota !== null && r.nota !== undefined) {
                    somaNotas += r.nota;
                    totalNotas++;
                    notas.push(r.nota);
                    if (r.nota >= 7) {
                        aprovados++;
                    } else {
                        reprovados++;
                    }
                } else {
                    pendentes++;
                }
                if (r.tempoGasto) {
                    tempos.push(r.tempoGasto);
                }
            });

            // Calcular mediana das notas
            const notasOrdenadas = [...notas].sort((a, b) => a - b);
            const mediana = notasOrdenadas.length > 0 
                ? notasOrdenadas.length % 2 === 0
                    ? (notasOrdenadas[notasOrdenadas.length/2 - 1] + notasOrdenadas[notasOrdenadas.length/2]) / 2
                    : notasOrdenadas[Math.floor(notasOrdenadas.length/2)]
                : 0;

            // Calcular tempo médio
            const tempoMedio = tempos.length > 0 
                ? tempos.reduce((a, b) => a + b, 0) / tempos.length 
                : 0;

            return {
                totalResultados: individuais.length,
                totalAlunos: new Set(individuais.map(r => r.alunoId)).size,
                totalProvas: new Set(individuais.map(r => r.provaId)).size,
                mediaGeral: totalNotas > 0 ? (somaNotas / totalNotas).toFixed(2) : '0.00',
                mediana: mediana.toFixed(2),
                tempoMedio: Math.round(tempoMedio / 60),
                aprovados,
                reprovados,
                pendentes,
                taxaAprovacao: totalNotas > 0 ? ((aprovados / totalNotas) * 100).toFixed(1) : '0.0',
                maiorNota: notas.length > 0 ? Math.max(...notas).toFixed(2) : '0.00',
                menorNota: notas.length > 0 ? Math.min(...notas).toFixed(2) : '0.00'
            };
        },

        prepararDadosGraficos(resultados) {
            // Resultados por prova
            const provasMap = new Map();
            resultados.forEach(r => {
                if (!provasMap.has(r.provaTitulo)) {
                    provasMap.set(r.provaTitulo, 0);
                }
                provasMap.set(r.provaTitulo, provasMap.get(r.provaTitulo) + 1);
            });

            const provasArray = Array.from(provasMap.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8);

            // Resultados por dia (últimos 7 dias)
            const ultimos7Dias = [];
            const hoje = new Date();
            for (let i = 6; i >= 0; i--) {
                const data = new Date(hoje);
                data.setDate(data.getDate() - i);
                ultimos7Dias.push(data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
            }

            const resultadosPorDia = Array(7).fill(0);
            resultados.forEach(r => {
                const dataR = new Date(r.dataRealizacao);
                const diffDias = Math.floor((hoje - dataR) / (1000 * 60 * 60 * 24));
                if (diffDias >= 0 && diffDias < 7) {
                    resultadosPorDia[6 - diffDias]++;
                }
            });

            return {
                provas: {
                    labels: provasArray.map(p => p[0].length > 20 ? p[0].substring(0, 17) + '...' : p[0]),
                    dados: provasArray.map(p => p[1])
                },
                evolucao: {
                    labels: ultimos7Dias,
                    dados: resultadosPorDia
                }
            };
        },

        renderResultadosCompleto(resultados, estatisticas) {
            return `
                <div class="resultados-container">
                    <!-- HEADER PROFISSIONAL -->
                    <div class="resultados-header">
                        <div class="header-left">
                            <i class="fas fa-chart-line"></i>
                            <div>
                                <h2>Gestão de Resultados</h2>
                                <p>${resultados.length} ${resultados.length === 1 ? 'resultado encontrado' : 'resultados encontrados'}</p>
                            </div>
                        </div>
                        <div class="header-actions">
                            <button class="btn-header" onclick="admin.exportarResultadosPDF()" title="Exportar PDF">
                                <i class="fas fa-file-pdf"></i> PDF
                            </button>
                            <button class="btn-header" onclick="admin.exportarResultadosCSV()" title="Exportar CSV">
                                <i class="fas fa-file-csv"></i> CSV
                            </button>
                            <!-- 🔥 NOVO BOTÃO -->
                            <button class="btn-header" style="background: #10b981; color: white; border: none;" 
                                    onclick="admin.liberarTodasNotas()" title="Liberar todas as notas pendentes">
                                <i class="fas fa-lock-open"></i> Liberar Todas
                            </button>
                            <button class="btn-header refresh" onclick="admin.loadResultados()" title="Atualizar">
                                <i class="fas fa-sync-alt"></i> Atualizar
                            </button>
                        </div>
                    </div>

                    <!-- CARDS DE ESTATÍSTICAS AVANÇADAS -->
                    <div class="stats-grid">
                        <div class="stat-card primary" onclick="admin.filtrarPorStatusAdmin('todos')">
                            <div class="stat-icon">
                                <i class="fas fa-file-alt"></i>
                            </div>
                            <div class="stat-content">
                                <h3>Total de Resultados</h3>
                                <div class="stat-number">${estatisticas.totalResultados || estatisticas.total}</div>
                                <div class="stat-details">
                                    <span><i class="fas fa-users"></i> ${estatisticas.totalAlunos || 0} alunos</span>
                                    <span><i class="fas fa-tasks"></i> ${estatisticas.totalProvas || 0} provas</span>
                                </div>
                            </div>
                        </div>

                        <div class="stat-card success" onclick="admin.filtrarPorStatusAdmin('aprovado')">
                            <div class="stat-icon">
                                <i class="fas fa-check-circle"></i>
                            </div>
                            <div class="stat-content">
                                <h3>Aprovados</h3>
                                <div class="stat-number">${estatisticas.aprovados || 0}</div>
                                <div class="stat-details">
                                    <span><i class="fas fa-percent"></i> ${estatisticas.taxaAprovacao || 0}%</span>
                                </div>
                            </div>
                        </div>

                        <div class="stat-card danger" onclick="admin.filtrarPorStatusAdmin('reprovado')">
                            <div class="stat-icon">
                                <i class="fas fa-times-circle"></i>
                            </div>
                            <div class="stat-content">
                                <h3>Reprovados</h3>
                                <div class="stat-number">${estatisticas.reprovados || 0}</div>
                                <div class="stat-details">
                                    <span><i class="fas fa-chart-line"></i> Média: ${estatisticas.mediaGeral || 0}</span>
                                </div>
                            </div>
                        </div>

                        <div class="stat-card warning" onclick="admin.filtrarPorStatusAdmin('pendente')">
                            <div class="stat-icon">
                                <i class="fas fa-clock"></i>
                            </div>
                            <div class="stat-content">
                                <h3>Pendentes</h3>
                                <div class="stat-number">${estatisticas.pendentes || 0}</div>
                                <div class="stat-details">
                                    <span><i class="fas fa-hourglass-half"></i> aguardando correção</span>
                                </div>
                            </div>
                        </div>

                        <!-- 🔥 NOVO CARD PARA CANCELADAS -->
                        <div class="stat-card" style="background: white; border-radius: 16px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); display: flex; align-items: center; gap: 20px; cursor: pointer;" onclick="admin.filtrarPorStatusAdmin('cancelado')">
                            <div class="stat-icon" style="width: 60px; height: 60px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 24px; color: white; background: linear-gradient(135deg, #dc2626, #b91c1c);">
                                <i class="fas fa-ban"></i>
                            </div>
                            <div class="stat-content">
                                <h3 style="font-size: 14px; color: #6c757d; margin-bottom: 5px;">Canceladas</h3>
                                <div class="stat-number" style="font-size: 28px; font-weight: 700; color: #1f2937; line-height: 1.2;">${estatisticas.canceladas || 0}</div>
                                <div class="stat-details" style="display: flex; gap: 12px; margin-top: 5px; font-size: 12px; color: #6c757d;">
                                    <span><i class="fas fa-user-slash"></i> violações</span>
                                    <span><i class="fas fa-clock"></i> prazos</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- GRÁFICOS (MANTIDO IGUAL) -->
                    <div class="charts-row">
                        <div class="chart-card">
                            <h3><i class="fas fa-chart-bar"></i> Resultados por Prova</h3>
                            <canvas id="graficoProvas" style="width: 100%; height: 250px;"></canvas>
                        </div>
                        <div class="chart-card">
                            <h3><i class="fas fa-chart-line"></i> Atividades nos Últimos 7 Dias</h3>
                            <canvas id="graficoEvolucao" style="width: 100%; height: 250px;"></canvas>
                        </div>
                    </div>

                    <!-- 🆕 FILTROS AVANÇADOS (professor, turma, prova, disciplina, datas, nota...) -->
                    ${this.rfRenderFiltros()}

                    <!-- TABELA DE RESULTADOS COM AÇÕES (MESMO ESTILO) -->
                    <div class="table-container" style="background: white; border-radius: 16px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                        <div class="table-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                            <h3 style="margin: 0; font-size: 16px; color: #495057;"><i class="fas fa-list"></i> Lista de Resultados</h3>
                            <div class="table-info" style="color: #6c757d; font-size: 13px;">
                                <span id="resultadosCount">${resultados.length}</span> registros
                                <span id="statusTotal" style="margin-left: 15px; padding: 3px 10px; background: #f3f4f6; border-radius: 20px; font-size: 0.8rem;">
                                    📊 Total: ${resultados.length}
                                </span>
                            </div>
                        </div>
                        <div class="table-responsive" style="overflow-x: auto;">
                            <table class="data-table" style="width: 100%; border-collapse: collapse;">
                                <thead>
                                    <tr>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Aluno</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Email</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Prova</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Turma</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Data</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Nota</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Acertos</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Tempo</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6;">Status</th>
                                        <th style="background: #f8f9fa; padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #495057; border-bottom: 2px solid #dee2e6; width: 120px;">Ações</th>
                                    </tr>
                                </thead>
                                <tbody id="tabelaResultadosBody"></tbody>
                            </table>
                        </div>
                        
                        <!-- PAGINAÇÃO (MESMO ESTILO) -->
                        <div class="pagination-container" id="paginacao" style="display: flex; justify-content: center; align-items: center; gap: 15px; margin-top: 20px; padding-top: 20px; border-top: 1px solid #e9ecef;">
                            <button class="btn-pagination" onclick="admin.paginaAnterior()" id="btnAnterior" disabled style="padding: 8px 16px; border: 1px solid #dee2e6; background: white; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px; font-size: 13px;">
                                <i class="fas fa-chevron-left"></i> Anterior
                            </button>
                            <span class="page-info" id="pageInfo" style="font-size: 13px; color: #6c757d;">Página 1 de 1</span>
                            <button class="btn-pagination" onclick="admin.proximaPagina()" id="btnProxima" disabled style="padding: 8px 16px; border: 1px solid #dee2e6; background: white; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 5px; font-size: 13px;">
                                Próxima <i class="fas fa-chevron-right"></i>
                            </button>
                        </div>
                    </div>
                </div>

                <style>
                    .resultados-container {
                        padding: 20px;
                        max-width: 1400px;
                        margin: 0 auto;
                        font-family: 'Inter', -apple-system, sans-serif;
                    }

                    .resultados-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 25px;
                        background: white;
                        padding: 20px 25px;
                        border-radius: 16px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                    }

                    .header-left {
                        display: flex;
                        align-items: center;
                        gap: 15px;
                    }

                    .header-left i {
                        font-size: 32px;
                        color: #0d6efd;
                        background: #e7f3ff;
                        padding: 12px;
                        border-radius: 12px;
                    }

                    .header-left h2 {
                        margin: 0;
                        font-size: 20px;
                        color: #212529;
                    }

                    .header-left p {
                        margin: 5px 0 0;
                        color: #6c757d;
                        font-size: 13px;
                    }

                    .header-actions {
                        display: flex;
                        gap: 10px;
                    }

                    .btn-header {
                        padding: 8px 16px;
                        border: 1px solid #dee2e6;
                        background: white;
                        border-radius: 8px;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        font-size: 13px;
                        transition: all 0.3s;
                    }

                    .btn-header:hover {
                        background: #f8f9fa;
                        border-color: #0d6efd;
                        color: #0d6efd;
                    }

                    .btn-header.refresh {
                        background: #0d6efd;
                        border-color: #0d6efd;
                        color: white;
                    }

                    .btn-header.refresh:hover {
                        background: #0b5ed7;
                    }

                    .stats-grid {
                        display: grid;
                        grid-template-columns: repeat(4, 1fr);
                        gap: 20px;
                        margin-bottom: 25px;
                    }

                    .stat-card {
                        background: white;
                        border-radius: 16px;
                        padding: 20px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                        display: flex;
                        align-items: center;
                        gap: 20px;
                        transition: all 0.3s;
                        cursor: pointer;
                    }

                    .stat-card:hover {
                        transform: translateY(-4px);
                        box-shadow: 0 8px 16px rgba(0,0,0,0.1);
                    }

                    .stat-card.primary .stat-icon { background: linear-gradient(135deg, #0d6efd, #0b5ed7); }
                    .stat-card.success .stat-icon { background: linear-gradient(135deg, #198754, #157347); }
                    .stat-card.danger .stat-icon { background: linear-gradient(135deg, #dc3545, #bb2d3b); }
                    .stat-card.warning .stat-icon { background: linear-gradient(135deg, #ffc107, #ffb300); }

                    .stat-icon {
                        width: 60px;
                        height: 60px;
                        border-radius: 16px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-size: 28px;
                        color: white;
                    }

                    .stat-content h3 {
                        font-size: 14px;
                        color: #6c757d;
                        margin-bottom: 5px;
                    }

                    .stat-number {
                        font-size: 28px;
                        font-weight: 700;
                        color: #212529;
                        line-height: 1.2;
                    }

                    .stat-details {
                        display: flex;
                        gap: 12px;
                        margin-top: 5px;
                        font-size: 12px;
                        color: #6c757d;
                    }

                    .charts-row {
                        display: grid;
                        grid-template-columns: repeat(2, 1fr);
                        gap: 20px;
                        margin-bottom: 25px;
                    }

                    .chart-card {
                        background: white;
                        border-radius: 16px;
                        padding: 20px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                    }

                    .chart-card h3 {
                        margin: 0 0 15px;
                        font-size: 16px;
                        color: #495057;
                        display: flex;
                        align-items: center;
                        gap: 8px;
                    }

                    .filters-card {
                        background: white;
                        border-radius: 16px;
                        padding: 20px;
                        margin-bottom: 25px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                    }

                    .filters-row {
                        display: flex;
                        gap: 15px;
                        flex-wrap: wrap;
                        align-items: flex-end;
                    }

                    .filter-group {
                        flex: 1;
                        min-width: 150px;
                    }

                    .filter-group label {
                        display: block;
                        font-size: 12px;
                        color: #6c757d;
                        margin-bottom: 5px;
                    }

                    .filter-input, .filter-select {
                        width: 100%;
                        padding: 8px 12px;
                        border: 1px solid #dee2e6;
                        border-radius: 8px;
                        font-size: 13px;
                        transition: all 0.3s;
                    }

                    .filter-input:focus, .filter-select:focus {
                        outline: none;
                        border-color: #0d6efd;
                        box-shadow: 0 0 0 3px rgba(13,110,253,0.1);
                    }

                    .btn-clear-filters {
                        padding: 8px 16px;
                        background: #6c757d;
                        color: white;
                        border: none;
                        border-radius: 8px;
                        cursor: pointer;
                        font-size: 13px;
                        display: flex;
                        align-items: center;
                        gap: 5px;
                        height: 38px;
                    }

                    .btn-clear-filters:hover {
                        background: #5a6268;
                    }

                    .table-container {
                        background: white;
                        border-radius: 16px;
                        padding: 20px;
                        box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                    }

                    .table-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 15px;
                    }

                    .table-header h3 {
                        margin: 0;
                        font-size: 16px;
                        color: #495057;
                    }

                    .table-info {
                        color: #6c757d;
                        font-size: 13px;
                    }

                    .data-table {
                        width: 100%;
                        border-collapse: collapse;
                    }

                    .data-table th {
                        background: #f8f9fa;
                        padding: 12px 16px;
                        text-align: left;
                        font-size: 13px;
                        font-weight: 600;
                        color: #495057;
                        border-bottom: 2px solid #dee2e6;
                    }

                    .data-table td {
                        padding: 12px 16px;
                        border-bottom: 1px solid #e9ecef;
                        font-size: 13px;
                        vertical-align: middle;
                    }

                    .data-table tr:hover td {
                        background: #f8f9fa;
                    }

                    .status-badge {
                        padding: 4px 10px;
                        border-radius: 30px;
                        font-size: 11px;
                        font-weight: 600;
                        display: inline-block;
                    }

                    .status-aprovado {
                        background: #d4edda;
                        color: #155724;
                    }

                    .status-reprovado {
                        background: #f8d7da;
                        color: #721c24;
                    }

                    .status-pendente {
                        background: #fff3cd;
                        color: #856404;
                    }

                    .nota-alta {
                        color: #28a745;
                        font-weight: 600;
                    }

                    .nota-baixa {
                        color: #dc3545;
                        font-weight: 600;
                    }

                    .action-buttons {
                        display: flex;
                        gap: 5px;
                    }

                    .btn-icon {
                        width: 32px;
                        height: 32px;
                        border: none;
                        border-radius: 6px;
                        background: transparent;
                        color: #6c757d;
                        cursor: pointer;
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        transition: all 0.2s;
                    }

                    .btn-icon:hover {
                        background: #e9ecef;
                        color: #0d6efd;
                    }

                    .btn-icon.edit:hover {
                        color: #ffc107;
                    }

                    .btn-icon.delete:hover {
                        color: #dc3545;
                    }

                    .pagination-container {
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        gap: 15px;
                        margin-top: 20px;
                        padding-top: 20px;
                        border-top: 1px solid #e9ecef;
                    }

                    .btn-pagination {
                        padding: 8px 16px;
                        border: 1px solid #dee2e6;
                        background: white;
                        border-radius: 6px;
                        cursor: pointer;
                        display: flex;
                        align-items: center;
                        gap: 5px;
                        font-size: 13px;
                        transition: all 0.3s;
                    }

                    .btn-pagination:hover:not(:disabled) {
                        background: #e9ecef;
                        border-color: #0d6efd;
                        color: #0d6efd;
                    }

                    .btn-pagination:disabled {
                        opacity: 0.5;
                        cursor: not-allowed;
                    }

                    .page-info {
                        font-size: 13px;
                        color: #6c757d;
                    }

                    @media (max-width: 1200px) {
                        .stats-grid {
                            grid-template-columns: repeat(2, 1fr);
                        }
                    }

                    @media (max-width: 768px) {
                        .stats-grid {
                            grid-template-columns: 1fr;
                        }
                        .charts-row {
                            grid-template-columns: 1fr;
                        }
                        .filters-row {
                            flex-direction: column;
                        }
                        .filter-group {
                            width: 100%;
                        }
                        .resultados-header {
                            flex-direction: column;
                            gap: 15px;
                            align-items: flex-start;
                        }
                    }

                    .badge-alimentar {
                        display: inline-block;
                        padding: 2px 8px;
                        border-radius: 20px;
                        font-size: 10px;
                        font-weight: 600;
                        margin-left: 5px;
                    }
                    .badge-alimentar.sempre {
                        background: #d1fae5;
                        color: #065f46;
                    }
                    .badge-alimentar.as_vezes {
                        background: #fef3c7;
                        color: #92400e;
                    }
                    .badge-alimentar.nunca {
                        background: #fee2e2;
                        color: #991b1b;
                    }
                    
                    /* No seu CSS, adicione estes estilos */
                    .badge-manual {
                        background: #f59e0b;
                        color: white;
                        padding: 2px 6px;
                        border-radius: 4px;
                        font-size: 10px;
                        margin-left: 5px;
                        display: inline-flex;
                        align-items: center;
                        gap: 3px;
                    }

                    .badge-automatica {
                        background: #10b981;
                        color: white;
                        padding: 2px 6px;
                        border-radius: 4px;
                        font-size: 10px;
                        margin-left: 5px;
                        display: inline-flex;
                        align-items: center;
                        gap: 3px;
                    }

                    .status-cancelado {
                        background: #fee2e2;
                        color: #991b1b;
                    }

                    .status-pendente {
                        background: #fff3cd;
                        color: #856404;
                    }

                    .status-aprovado {
                        background: #d4edda;
                        color: #155724;
                    }

                    .status-reprovado {
                        background: #f8d7da;
                        color: #721c24;
                    }

                    .nota-alta {
                        color: #28a745;
                        font-weight: bold;
                    }

                    .nota-baixa {
                        color: #dc3545;
                        font-weight: bold;
                    }
                </style>
            `;
        },

        // ============ VER DETALHES DE CANCELAMENTO (APENAS PARA CANCELADOS) ============
        async verDetalhesCancelamento(resultadoId) {
            try {
                console.log('🔍 Buscando detalhes de cancelamento para:', resultadoId);
                
                const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
                
                if (!resultado) {
                    this.showToast('❌ Resultado não encontrado', 'error');
                    return;
                }

                // 🔥 VERIFICAR SE É CANCELADO
                const isCancelada = (resultado.nota === 0 && resultado.status === 'pendente') || 
                                    resultado.cancelada === true || 
                                    resultado.motivoCancelamento;

                if (!isCancelada) {
                    this.showToast('❌ Este resultado não foi cancelado', 'error');
                    return;
                }

                this.showToast('🔄 Carregando detalhes do cancelamento...', 'info');
                
                const token = localStorage.getItem('auth_token');
                
                // Tentar buscar da API
                try {
                    const response = await fetch(`/api/admin/resultados/${resultadoId}/cancelamento`, {
                        headers: { 
                            'Authorization': `Bearer ${token}`,
                            'Accept': 'application/json'
                        }
                    });
                    
                    if (response.ok) {
                        const data = await response.json();
                        if (data.success) {
                            this.mostrarModalCancelamento(data);
                            return;
                        }
                    }
                } catch (apiError) {
                    console.log('⚠️ API falhou, usando dados locais:', apiError.message);
                }
                
                // Fallback com dados locais
                const motivo = resultado.motivoCancelamento || '';
                const motivoLower = motivo.toLowerCase();
                
                const palavrasViolacao = [
                    'violação', 'violacao', 'violou', 'viola', 'multiplas', 'múltiplas',
                    'regras', 'monitoramento', 'trapaça', 'trapaca', 'fraude',
                    'atalho', 'f5', 'refresh', 'recarregar', 'saiu'
                ];

                const isViolacao = palavrasViolacao.some(palavra => motivoLower.includes(palavra)) ||
                                resultado.flagViolacao === true;

                const dadosCancelamento = {
                    success: true,
                    tipoCancelamento: isViolacao ? 'violacao' : 'prazo',
                    prova: {
                        titulo: resultado.provaTitulo || 'Prova'
                    },
                    aluno: {
                        nome: resultado.alunoNome || 'Aluno',
                        email: resultado.alunoEmail || '',
                        matricula: resultado.alunoMatricula || ''
                    },
                    cancelamento: {
                        data: resultado.dataRealizacao || resultado.createdAt || new Date().toISOString(),
                        motivo: resultado.motivoCancelamento || 'Prazo de entrega expirado',
                        nota: resultado.nota || 0,
                        tempoGasto: resultado.tempoGasto || 0
                    },
                    estatisticas: resultado.estatisticasCancelamento || {
                        avisos: isViolacao ? 3 : 0,
                        tentativasAtalho: isViolacao ? 2 : 0,
                        capturasTela: 0,
                        tempoFora: 0
                    }
                };

                this.mostrarModalCancelamento(dadosCancelamento);

            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ Erro ao carregar detalhes do cancelamento', 'error');
            }
        },

        // ============ MOSTRAR MODAL DE CANCELAMENTO ============
        mostrarModalCancelamento(dados) {
            const modalBody = document.getElementById('modalBody');
            const modalTitle = document.getElementById('modalTitle');
            const modalSaveBtn = document.getElementById('modalSaveBtn');
            
            if (!modalBody || !modalTitle) return;
            
            const tipo = dados.tipoCancelamento || 'prazo';
            const config = {
                'violacao': { 
                    cor: '#dc2626', 
                    corFundo: '#fee2e2', 
                    icone: 'user-slash', 
                    titulo: 'CANCELADA - VIOLAÇÃO DAS REGRAS' 
                },
                'prazo': { 
                    cor: '#f59e0b', 
                    corFundo: '#fef3c7', 
                    icone: 'clock', 
                    titulo: 'CANCELADA - PRAZO EXPIRADO' 
                },
                'outro': { 
                    cor: '#6b7280', 
                    corFundo: '#f3f4f6', 
                    icone: 'ban', 
                    titulo: 'CANCELADA' 
                }
            }[tipo] || config.prazo;
            
            const dataCancelamento = new Date(dados.cancelamento.data);
            const dataFormatada = dataCancelamento.toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
            
            // Gerar HTML das estatísticas
            let estatisticasHtml = '';
            if (dados.estatisticas) {
                const stats = dados.estatisticas;
                estatisticasHtml = Object.entries(stats)
                    .filter(([_, v]) => v !== undefined && v !== null && v !== 0)
                    .map(([k, v]) => {
                        let label = k;
                        if (k === 'avisos') label = 'Avisos';
                        if (k === 'tentativasAtalho') label = 'Tentativas de atalho';
                        if (k === 'capturasTela') label = 'Capturas de tela';
                        if (k === 'tempoFora') label = 'Tempo fora da página (s)';
                        if (k === 'timestamp') return '';
                        
                        return `
                            <div style="margin: 8px 0; display: flex; justify-content: space-between; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px;">
                                <span style="color: #4b5563;">${label}:</span>
                                <span style="font-weight: 600; color: ${config.cor};">${v}</span>
                            </div>
                        `;
                    }).join('');
            }
            
            modalBody.innerHTML = `
                <div style="padding: 20px; max-height: 70vh; overflow-y: auto;">
                    <!-- Header com ícone -->
                    <div style="text-align: center; margin-bottom: 20px;">
                        <div style="
                            width: 70px;
                            height: 70px;
                            background: ${config.corFundo};
                            border-radius: 50%;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            margin: 0 auto 15px;
                            border: 3px solid ${config.cor};
                        ">
                            <i class="fas fa-${config.icone}" style="font-size: 30px; color: ${config.cor};"></i>
                        </div>
                        <h2 style="color: ${config.cor}; margin: 0; font-size: 1.5rem;">${config.titulo}</h2>
                    </div>
                    
                    <!-- Informações principais -->
                    <div style="background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 1px solid #e5e7eb;">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div>
                                <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">Prova</div>
                                <div style="font-weight: 600; color: #1f2937;">${dados.prova.titulo || 'Não identificada'}</div>
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">Aluno</div>
                                <div style="font-weight: 600; color: #1f2937;">${dados.aluno.nome || 'Não identificado'}</div>
                                ${dados.aluno.matricula ? `<div style="font-size: 11px; color: #6b7280;">Mat: ${dados.aluno.matricula}</div>` : ''}
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">Data do cancelamento</div>
                                <div style="font-weight: 600; color: #1f2937;">${dataFormatada}</div>
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">Nota atribuída</div>
                                <div style="font-weight: 600; color: ${config.cor};">${dados.cancelamento.nota?.toFixed(2) || '0.00'}</div>
                            </div>
                        </div>
                        
                        <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #e5e7eb;">
                            <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">Motivo do cancelamento</div>
                            <div style="background: white; padding: 12px; border-radius: 8px; border: 1px solid #e5e7eb; color: #374151;">
                                "${dados.cancelamento.motivo || 'Motivo não especificado'}"
                            </div>
                            ${dados.cancelamento.tempoGasto ? `
                                <div style="margin-top: 10px; font-size: 12px; color: #6b7280;">
                                    <i class="fas fa-clock"></i> Tempo gasto: ${Math.round(dados.cancelamento.tempoGasto / 60)} minutos
                                </div>
                            ` : ''}
                        </div>
                    </div>
                    
                    <!-- Estatísticas (se houver) -->
                    ${estatisticasHtml ? `
                        <div style="background: #f8fafc; border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 1px solid #e5e7eb;">
                            <h4 style="margin: 0 0 15px 0; color: #374151; display: flex; align-items: center; gap: 8px;">
                                <i class="fas fa-chart-bar" style="color: ${config.cor};"></i>
                                Estatísticas do Monitoramento
                            </h4>
                            ${estatisticasHtml}
                        </div>
                    ` : ''}
                    
                    <!-- Informação do professor -->
                    <div style="background: #f0f9ff; border-radius: 12px; padding: 15px; border-left: 4px solid #3b82f6;">
                        <div style="display: flex; align-items: center; gap: 10px; color: #1e40af;">
                            <i class="fas fa-info-circle"></i>
                            <span style="font-weight: 500;">Professor notificado automaticamente</span>
                        </div>
                        ${dados.professor ? `
                            <p style="margin: 8px 0 0 0; color: #2563eb; font-size: 0.9rem;">
                                <strong>${dados.professor.nome}</strong> (${dados.professor.email})
                            </p>
                        ` : `
                            <p style="margin: 8px 0 0 0; color: #2563eb; font-size: 0.9rem;">
                                O professor responsável foi notificado sobre este cancelamento.
                            </p>
                        `}
                    </div>
                    
                    <!-- Timestamp -->
                    <div style="margin-top: 15px; text-align: right; font-size: 10px; color: #9ca3af;">
                        <i class="fas fa-clock"></i> ${new Date(dados.timestamp || new Date()).toLocaleString('pt-BR')}
                    </div>
                </div>
            `;
            
            modalTitle.innerHTML = `<i class="fas fa-info-circle" style="color: ${config.cor};"></i> Detalhes do Cancelamento`;
            
            // 🔥 GARANTIR QUE O BOTÃO FECHAR FUNCIONE
            if (modalSaveBtn) {
                modalSaveBtn.style.display = 'none';
            }
            
            // Garantir que o botão de fechar do modal funciona
            const closeBtn = document.querySelector('#modal .modal-close');
            if (closeBtn) {
                // Remover listeners antigos
                const newCloseBtn = closeBtn.cloneNode(true);
                closeBtn.parentNode.replaceChild(newCloseBtn, closeBtn);
                
                newCloseBtn.onclick = () => this.closeModal();
            }
            
            // Garantir que clicar fora fecha o modal
            const modal = document.getElementById('modal');
            if (modal) {
                // Remover listeners antigos
                const newModal = modal.cloneNode(true);
                modal.parentNode.replaceChild(newModal, modal);
                
                newModal.onclick = (e) => {
                    if (e.target === newModal) {
                        this.closeModal();
                    }
                };
            }
            
            this.openModal();
        },

        // ============ VER RESULTADO DETALHADO (COM SUPORTE A DISCURSIVAS) ============
        async verResultadoDetalhado(resultadoId) {
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) {
                this.showToast('❌ Resultado não encontrado', 'error');
                return;
            }

            console.log('📝 Dados completos do resultado:', resultado);

            const isCancelada = resultado.cancelada === true;
            if (isCancelada) {
                this.showToast('ℹ️ Este resultado foi cancelado. Use o ícone de informações para ver detalhes.', 'info');
                return;
            }

            const modalBody = document.getElementById('modalBody');
            const modalTitle = document.getElementById('modalTitle');
            const modalSaveBtn = document.getElementById('modalSaveBtn');

            if (!modalBody || !modalTitle) return;

            const dataRealizacao = resultado.dataRealizacao || resultado.createdAt;
            const data = dataRealizacao ? new Date(dataRealizacao).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            }) : 'Data não disponível';


            // Status
            let statusClass = '', statusText = '', statusColor = '', statusIcon = '';
            const notaValida = resultado.nota !== null && resultado.nota !== undefined;
            const notaVisivel = notaValida && resultado.notaLiberada;

            if (!notaVisivel) {
                statusClass = 'status-pendente';
                statusText = notaValida ? 'Aguardando Liberação' : 'Aguardando Correção';
                statusColor = '#ffc107';
                statusIcon = '⏳ ';
            } else if (resultado.nota >= 7) {
                statusClass = 'status-aprovado';
                statusText = 'Aprovado';
                statusColor = '#28a745';
                statusIcon = '✅ ';
            } else {
                statusClass = 'status-reprovado';
                statusText = 'Reprovado';
                statusColor = '#dc3545';
                statusIcon = '❌ ';
            }

            // ============ 🆕 SEPARA MC E DISCURSIVAS ============
            const detalhes = resultado.resultadoDetalhado || [];
            const questoesMC = detalhes.filter(d => !this.rdEhDiscursiva(d));
            const questoesDisc = await this.rdObterDiscursivas(resultado);

            // 🆕 Contagens reais (MC pelo detalhe; discursivas pelas correções)
            const estrutura = resultado.estruturaProva || null;
            const isManual = resultado.tipoNota === 'manual';
            const mcTotal = estrutura ? estrutura.totalMC : (questoesMC.length || resultado.total || 0);
            let mcAcertos = null;
            if (questoesMC.length) {
                mcAcertos = questoesMC.filter(q => q.correto === true).length;
            } else if (resultado.resumoCorrecao && resultado.resumoCorrecao.mcAcertos != null) {
                mcAcertos = resultado.resumoCorrecao.mcAcertos;
            } else if (resultado.acertos > 0) {
                mcAcertos = Math.min(resultado.acertos, mcTotal || resultado.acertos);
            } else if (!isManual) {
                mcAcertos = 0;
            }
            const mcAcertosTxt = mcAcertos === null ? '–' : mcAcertos;
            const percentual = (mcTotal > 0 && mcAcertos !== null) ? ((mcAcertos / mcTotal) * 100).toFixed(1) : '–';
            const semDetalheMC = mcTotal > 0 && questoesMC.length === 0;
            const discCorrigidas = questoesDisc.filter(d => d.corrigida === true).length;
            const discPendentesVer = questoesDisc.filter(d => d.corrigida !== true && String(d.respostaTexto || '').trim()).length;
            const discPtsMax = questoesDisc.reduce((s, d) => s + (Number(d.pontuacaoMaxima) || 10), 0);
            const discPtsObtidos = questoesDisc.reduce((s, d) => s + (d.corrigida ? (Number(d.pontuacaoObtida) || 0) : 0), 0);
            const fmtPts = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');
            const temDiscursivas = questoesDisc.length > 0;

            const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const escapeAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '&#10;');

            // ============ 🆕 RENDER: MC ============
            let mcHtml = '';
            if (questoesMC.length > 0) {
                mcHtml = `
                    <div style="margin-top: 20px;">
                        <h4 style="margin: 0 0 15px; font-size: 15px; color: #495057; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-list-ul" style="color: #667eea;"></i>
                            Questões de Múltipla Escolha (${questoesMC.length})
                        </h4>
                        ${questoesMC.map((q) => {
                            const correto = q.correto === true;
                            const respostaAluno = q.respostaAluno ?? 'Não respondida';
                            const respostaCorreta = q.respostaCorreta ?? '?';
                            const corIdx = typeof respostaCorreta === 'number' ? respostaCorreta : null;
                            const letraCorreta = corIdx !== null ? String.fromCharCode(65 + corIdx) : respostaCorreta;
                            return `
                                <div style="background: ${correto ? '#ecfdf5' : '#fef2f2'}; padding: 14px; border-radius: 8px; margin-bottom: 10px; border-left: 4px solid ${correto ? '#10b981' : '#ef4444'};">
                                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                                        <strong style="color: #1f2937;">Q${q.questaoNumero || '?'}</strong>
                                        <span style="color: ${correto ? '#059669' : '#dc2626'}; font-weight: 600; font-size: 13px;">
                                            ${correto ? '✓ Correta' : '✗ Incorreta'}
                                        </span>
                                    </div>
                                    <div style="margin: 6px 0; font-size: 14px; color: #374151; line-height: 1.5;">${this.rdHtmlRico(q.pergunta)}</div>
                                    <div style="margin-top: 8px; font-size: 13px;">
                                        <p style="margin: 3px 0;"><strong>Resposta do aluno:</strong> <span style="color: ${correto ? '#059669' : '#dc2626'};">${esc(respostaAluno)}</span></p>
                                        <p style="margin: 3px 0;"><strong>Correta:</strong> <span style="color: #059669;">${esc(letraCorreta)}</span></p>
                                        ${q.explicacao ? `
                                            <div style="margin-top: 8px; padding: 8px 10px; background: #f8fafc; border-radius: 6px; color: #4b5563; font-size: 12px;">
                                                <i class="fas fa-lightbulb" style="color: #f59e0b;"></i> ${this.rdHtmlRico(q.explicacao)}
                                            </div>
                                        ` : ''}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `;
            }

            // ============ 🆕 RENDER: DISCURSIVAS ============
            let discHtml = '';
            if (temDiscursivas) {
                discHtml = `
                    <div style="margin-top: 20px;">
                        <h4 style="margin: 0 0 15px; font-size: 15px; color: #92400e; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-pen-fancy"></i>
                            Questões Discursivas (${questoesDisc.length})
                        </h4>
                        ${questoesDisc.map((q) => {
                            const respostaTexto = q.respostaTexto || '';
                            const temResposta = respostaTexto && respostaTexto.trim() !== '';
                            const corrigida = q.corrigida === true;
                            const pts = q.pontuacaoObtida;
                            const ptsMax = q.pontuacaoMaxima || 10;
                            const chaves = q.palavrasChave || [];

                            // Status visual
                            let statusBadge = '';
                            if (!temResposta && !corrigida) {
                                statusBadge = isManual
                                    ? `<span style="background:#f1f5f9;color:#334155;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;"><i class="fas fa-print"></i> Prova impressa</span>`
                                    : `<span style="background:#f3f4f6;color:#6b7280;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                                    <i class="fas fa-minus-circle"></i> Sem resposta
                                </span>`;
                            } else if (corrigida) {
                                statusBadge = `<span style="background:#d1fae5;color:#065f46;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                                    <i class="fas fa-check-circle"></i> Corrigida
                                </span>`;
                            } else {
                                statusBadge = `<span style="background:#fef3c7;color:#92400e;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                                    <i class="fas fa-clock"></i> Aguardando correção
                                </span>`;
                            }

                            return `
                                <div style="background: #fffbeb; padding: 16px; border-radius: 10px; margin-bottom: 12px; border-left: 4px solid #f59e0b;">
                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; flex-wrap: wrap; gap: 8px;">
                                        <strong style="color: #1f2937; font-size: 15px;">Q${q.questaoNumero || '?'}</strong>
                                        <div style="display: flex; gap: 6px; align-items: center;">
                                            ${statusBadge}
                                            ${corrigida ? `
                                                <span style="background:#e0e7ff;color:#1e3a8a;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                                                    ${pts ?? 0} / ${ptsMax} pts
                                                </span>
                                            ` : `
                                                <span style="background:#e0e7ff;color:#1e3a8a;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                                                    Vale ${ptsMax} pts
                                                </span>
                                            `}
                                        </div>
                                    </div>

                                    <div style="margin: 6px 0 12px; font-size: 14px; color: #374151; line-height: 1.5; font-weight: 500;">${this.rdHtmlRico(q.pergunta)}</div>

                                    <div style="margin-top: 10px;">
                                        <div style="font-size: 12px; font-weight: 600; color: #6b7280; margin-bottom: 6px;">
                                            <i class="fas fa-user-edit"></i> Resposta do aluno:
                                        </div>
                                        <div style="background: ${temResposta ? 'white' : '#f9fafb'}; padding: 12px 14px; border-radius: 8px; border: 1px solid ${temResposta ? '#e5e7eb' : '#d1d5db'}; min-height: 60px; font-size: 13px; color: ${temResposta ? '#1f2937' : '#9ca3af'}; line-height: 1.6; white-space: pre-wrap; word-break: break-word; ${!temResposta ? 'font-style: italic;' : ''}">
                                            ${temResposta ? esc(respostaTexto) : (isManual ? '🖨️ Resposta feita na prova impressa' : '⚠️ Não respondida')}
                                        </div>
                                    </div>

                                    ${q.respostaEsperada ? `
                                        <details style="margin-top: 12px;">
                                            <summary style="cursor: pointer; color: #1e3a8a; font-weight: 600; font-size: 12px; padding: 6px 0; user-select: none;">
                                                <i class="fas fa-check-double"></i> Ver gabarito esperado
                                            </summary>
                                            <div style="margin-top: 8px; padding: 12px; background: #eff6ff; border-radius: 8px; border: 1px solid #bfdbfe; font-size: 13px; color: #1e3a8a; line-height: 1.6;">
                                                ${this.rdHtmlRico(q.respostaEsperada)}
                                            </div>
                                        </details>
                                    ` : ''}

                                    ${chaves.length > 0 ? `
                                        <div style="margin-top: 10px;">
                                            <span style="font-size: 11px; font-weight: 600; color: #6b7280;">Palavras-chave:</span>
                                            <div style="margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px;">
                                                ${chaves.map(p => `
                                                    <span style="background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 500;">
                                                        ${esc(p)}
                                                    </span>
                                                `).join('')}
                                            </div>
                                        </div>
                                    ` : ''}

                                    ${corrigida && q.observacaoProfessor ? `
                                        <div style="margin-top: 10px; padding: 10px 12px; background: #eff6ff; border-radius: 8px; border-left: 3px solid #3b82f6; font-size: 12px; color: #1e40af;">
                                            <strong><i class="fas fa-comment-alt"></i> Observação do professor:</strong>
                                            <div style="margin-top: 4px;">${esc(q.observacaoProfessor)}</div>
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}

                        ${!questoesDisc.some(d => d.corrigida) ? `
                            <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 14px; margin-top: 10px; display: flex; gap: 10px; align-items: flex-start;">
                                <i class="fas fa-info-circle" style="color: #3b82f6; font-size: 18px; margin-top: 2px;"></i>
                                <div style="font-size: 13px; color: #1e40af;">
                                    <strong>Correção pendente.</strong> As questões discursivas acima ainda não foram corrigidas manualmente. A nota final será atualizada após a correção.
                                </div>
                            </div>
                        ` : ''}
                    </div>
                `;
            }

            // ============ HTML FINAL ============
            modalBody.innerHTML = `
                <div style="padding: 25px; max-height: 75vh; overflow-y: auto;">
                    <!-- Cabeçalho -->
                    <div style="text-align: center; margin-bottom: 25px;">
                        <div style="width: 100px; height: 100px; background: linear-gradient(135deg, #667eea, #764ba2); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 15px; box-shadow: 0 4px 10px rgba(102,126,234,0.3);">
                            <span style="font-size: 40px; color: white; font-weight: bold;">
                                ${resultado.alunoNome ? resultado.alunoNome.charAt(0).toUpperCase() : 'A'}
                            </span>
                        </div>
                        <h2 style="margin: 0; color: #1f2937; font-size: 24px;">${esc(resultado.alunoNome || 'Aluno')}</h2>
                        <p style="color: #6b7280; margin: 5px 0;">
                            <i class="fas fa-envelope"></i> ${esc(resultado.alunoEmail || 'Email não cadastrado')}
                        </p>
                        <p style="color: #6b7280; font-size: 13px; margin: 5px 0;">
                            <i class="fas fa-id-card"></i> ${esc(resultado.alunoMatricula || 'Sem matrícula')} •
                            <i class="fas fa-school"></i> ${esc(resultado.alunoTurma || 'Sem turma')}
                        </p>
                        <div style="margin-top: 10px;">
                            <span style="display: inline-block; padding: 6px 15px; border-radius: 30px; font-size: 13px; font-weight: 600; background: ${statusClass === 'status-aprovado' ? '#d4edda' : statusClass === 'status-reprovado' ? '#f8d7da' : '#fff3cd'}; color: ${statusColor}; border: 1px solid ${statusColor}40;">
                                ${statusIcon}${statusText}
                            </span>
                        </div>
                    </div>

                    <!-- Informações da prova -->
                    <div style="background: linear-gradient(135deg, #f8fafc, #f1f5f9); border-radius: 12px; padding: 20px; margin-bottom: 20px; border: 1px solid #e2e8f0;">
                        <h3 style="margin: 0 0 15px; font-size: 16px; color: #334155; display: flex; align-items: center; gap: 8px;">
                            <i class="fas fa-file-alt" style="color: #667eea;"></i> Informações da Prova
                        </h3>
                        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
                            <div>
                                <div style="font-size: 12px; color: #64748b; margin-bottom: 4px;">Prova</div>
                                <div style="font-size: 16px; font-weight: 600; color: #1e293b;">${esc(resultado.provaTitulo || 'Prova')}</div>
                            </div>
                            <div>
                                <div style="font-size: 12px; color: #64748b; margin-bottom: 4px;">Data de Realização</div>
                                <div style="font-size: 14px; color: #334155;">${data}</div>
                            </div>
                        </div>
                    </div>

                    <!-- Cards de nota -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 15px; margin-bottom: 20px;">
                        <div style="text-align: center; background: #f8fafc; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
                            <div style="font-size: 32px; font-weight: 700; color: ${notaVisivel ? (resultado.nota >= 7 ? '#10b981' : '#ef4444') : '#94a3b8'};">
                                ${notaVisivel ? Number(resultado.nota).toFixed(2) : '-'}
                            </div>
                            <div style="font-size: 12px; color: #64748b; margin-top: 5px;">Nota Final</div>
                        </div>
                        <div style="text-align: center; background: #f8fafc; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
                            <div style="font-size: 32px; font-weight: 700; color: #1e293b;">${mcAcertosTxt}/${mcTotal}</div>
                            <div style="font-size: 12px; color: #64748b; margin-top: 5px;">Acertos MC • ${percentual}${percentual === '–' ? '' : '%'}</div>
                        </div>
                        ${temDiscursivas ? `
                        <div style="text-align: center; background: #fffbeb; padding: 20px; border-radius: 12px; border: 1px solid #fde68a;">
                            <div style="font-size: 32px; font-weight: 700; color: #92400e;">${discCorrigidas}/${questoesDisc.length}</div>
                            <div style="font-size: 12px; color: #92400e; margin-top: 5px;">Discursivas corrigidas • ${fmtPts(discPtsObtidos)}/${fmtPts(discPtsMax)} pts</div>
                        </div>
                        ` : ''}
                        <div style="text-align: center; background: #f8fafc; padding: 20px; border-radius: 12px; border: 1px solid #e2e8f0;">
                            <div style="font-size: 32px; font-weight: 700; color: #1e293b;">${resultado.tempoGasto ? Math.round(resultado.tempoGasto) : 0}</div>
                            <div style="font-size: 12px; color: #64748b; margin-top: 5px;">Tempo (min)</div>
                        </div>
                    </div>

                    ${temDiscursivas ? `
                        <div style="background: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 12px 14px; margin-bottom: 20px;">
                            <div style="display: flex; align-items: center; gap: 8px; color: #92400e; font-size: 13px;">
                                <i class="fas fa-pen-fancy"></i>
                                ${discPendentesVer > 0
                                    ? `<span><strong>${discPendentesVer} de ${questoesDisc.length} discursiva(s) aguardando correção manual.</strong></span>`
                                    : `<span><strong>Todas as ${questoesDisc.length} discursiva(s) corrigidas:</strong> ${fmtPts(discPtsObtidos)} de ${fmtPts(discPtsMax)} pts.</span>`}
                            </div>
                        </div>
                    ` : ''}

                    ${resultado.observacoes ? `
                        <div style="background: #fef9c3; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 15px; margin-bottom: 20px;">
                            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                                <i class="fas fa-pencil-alt" style="color: #f59e0b;"></i>
                                <span style="font-weight: 600; color: #92400e;">Observações do Professor</span>
                            </div>
                            <p style="margin: 0; color: #78350f; font-size: 14px;">${esc(resultado.observacoes)}</p>
                        </div>
                    ` : ''}

                    ${semDetalheMC ? `
                        <div style="background: #f1f5f9; border-left: 4px solid #64748b; border-radius: 8px; padding: 12px 14px; margin-top: 20px; font-size: 13px; color: #334155;">
                            <i class="fas fa-print"></i>
                            <strong>Esta prova tem ${mcTotal} questão(ões) de múltipla escolha${estrutura && estrutura.totalDiscursivas ? ` e ${estrutura.totalDiscursivas} discursiva(s)` : ''}.</strong>
                            ${isManual
                                ? 'A nota foi lançada manualmente (prova impressa) sem registrar a alternativa marcada em cada questão.'
                                : 'O detalhe por questão de múltipla escolha não foi registrado neste resultado.'}
                        </div>
                    ` : ''}
                    ${mcHtml}
                    ${discHtml}

                    <div style="margin-top: 20px; text-align: right; font-size: 11px; color: #94a3b8;">
                        <i class="fas fa-database"></i> ID: ${resultado.id}
                    </div>
                </div>
            `;

            modalTitle.innerHTML = '<i class="fas fa-eye" style="color: #667eea;"></i> Detalhes do Resultado';

            if (modalSaveBtn) modalSaveBtn.style.display = 'none';

            this.configurarFechamentoModal();
            this.openModal();
        },

        // ============================================================================
        // 🆕 DISCURSIVAS NO OBSERVAR / EDITAR
        // Junta o que veio em resultadoDetalhado com a rota oficial de discursivas
        // (GET /api/admin/resultados/:provaId/aluno/:alunoId/discursivas), que monta
        // tudo a partir das questões da prova + respostas + correções salvas.
        // ============================================================================
        // 🆕 Renderiza enunciado/gabarito vindos do editor rico (HTML) com segurança.
        // Texto puro é escapado; HTML passa por uma limpeza (sem scripts/eventos).
        rdHtmlRico(valor) {
            const s = String(valor ?? '');
            if (!/<[a-z][\s\S]*>/i.test(s)) {
                return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
            }
            const tpl = document.createElement('template');
            tpl.innerHTML = s;
            const proibidas = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'];
            tpl.content.querySelectorAll('*').forEach(el => {
                if (proibidas.includes(el.tagName)) { el.remove(); return; }
                [...el.attributes].forEach(a => {
                    const n = a.name.toLowerCase();
                    const v = String(a.value || '').trim().toLowerCase();
                    if (n.startsWith('on') ||
                        ((n === 'href' || n === 'src' || n === 'xlink:href') && v.startsWith('javascript:')) ||
                        (n === 'style' && /expression|javascript:/.test(v))) {
                        el.removeAttribute(a.name);
                    }
                });
                if (el.tagName === 'IMG') { el.style.maxWidth = '100%'; el.style.height = 'auto'; }
            });
            return tpl.innerHTML;
        },

        rdEhDiscursiva(d) {
            if (!d) return false;
            if (d.tipo === 'discursiva') return true;
            if (d.tipo) return false;
            const semOpcoes = !(Array.isArray(d.opcoes) && d.opcoes.length);
            return semOpcoes && d.respostaCorreta === undefined &&
                (d.respostaTexto !== undefined || d.respostaEsperada !== undefined || d.pontuacaoMaxima !== undefined);
        },

        async rdObterDiscursivas(resultado) {
            if (!resultado) return [];

            const doDetalhe = (resultado.resultadoDetalhado || [])
                .filter(d => this.rdEhDiscursiva(d))
                .map(d => ({
                    ...d,
                    tipo: 'discursiva',
                    questaoIndex: d.questaoIndex != null ? Number(d.questaoIndex) : (Number(d.questaoNumero) || 1) - 1,
                    respostaTexto: d.respostaTexto != null
                        ? String(d.respostaTexto)
                        : (typeof d.respostaAluno === 'string' ? d.respostaAluno : '')
                }));

            let lista = doDetalhe;
            resultado._discResultadoId = resultado.id;

            if (resultado.provaId && resultado.alunoId) {
                try {
                    const token = localStorage.getItem('auth_token');
                    const resp = await fetch(
                        `/api/admin/resultados/${resultado.provaId}/aluno/${resultado.alunoId}/discursivas`,
                        { headers: { 'Authorization': `Bearer ${token}` } }
                    );
                    const ct = resp.headers.get('content-type') || '';
                    if (resp.ok && ct.includes('application/json')) {
                        const data = await resp.json();
                        if (data.success && Array.isArray(data.discursivas) && data.discursivas.length) {
                            const mapa = new Map(doDetalhe.map(d => [d.questaoIndex, d]));
                            lista = data.discursivas.map(api => {
                                const idx = Number(api.questaoIndex);
                                const det = mapa.get(idx) || {};
                                const textoApi = String(api.respostaTexto || '');
                                return {
                                    ...det,
                                    ...api,
                                    tipo: 'discursiva',
                                    questaoIndex: idx,
                                    questaoNumero: api.questaoNumero || idx + 1,
                                    respostaTexto: textoApi.trim() ? textoApi : (det.respostaTexto || ''),
                                    corrigida: api.corrigida === true || det.corrigida === true,
                                    pontuacaoObtida: api.corrigida ? api.pontuacaoObtida : (det.pontuacaoObtida ?? null),
                                    observacaoProfessor: api.observacaoProfessor || det.observacaoProfessor || ''
                                };
                            });
                            if (data.resultadoId) resultado._discResultadoId = data.resultadoId;
                        }
                    }
                } catch (e) {
                    console.warn('⚠️ Não foi possível buscar discursivas pela API, usando resultadoDetalhado:', e.message);
                }
            }

            return lista.sort((a, b) => a.questaoIndex - b.questaoIndex);
        },

        rdHtmlEditarDiscursivas(discursivas) {
            if (!Array.isArray(discursivas) || discursivas.length === 0) return '';
            const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

            const cards = discursivas.map(d => {
                const idx = d.questaoIndex;
                const max = Number(d.pontuacaoMaxima) || 10;
                const texto = String(d.respostaTexto || '');
                const temResposta = texto.trim() !== '';
                const corrigida = d.corrigida === true;
                const notaAtual = corrigida && d.pontuacaoObtida != null ? d.pontuacaoObtida : '';
                const obs = d.observacaoProfessor || '';
                const sugestao = d.sugestaoIA && d.sugestaoIA.pontuacao != null ? d.sugestaoIA.pontuacao : null;

                const badge = !temResposta
                    ? '<span style="background:#f3f4f6;color:#6b7280;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;"><i class="fas fa-minus-circle"></i> Sem resposta</span>'
                    : corrigida
                        ? '<span style="background:#d1fae5;color:#065f46;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;"><i class="fas fa-check-circle"></i> Corrigida</span>'
                        : '<span style="background:#fef3c7;color:#92400e;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;"><i class="fas fa-clock"></i> Aguardando correção</span>';

                return `
                    <div style="background:#fffbeb;padding:14px;border-radius:10px;margin-bottom:12px;border-left:4px solid #f59e0b;">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                            <strong style="color:#1f2937;">Q${d.questaoNumero || idx + 1}</strong>
                            <div style="display:flex;gap:6px;align-items:center;">
                                ${badge}
                                <span style="background:#e0e7ff;color:#1e3a8a;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">Vale ${max} pts</span>
                            </div>
                        </div>
                        <div style="margin:4px 0 10px;font-size:14px;color:#374151;line-height:1.5;font-weight:500;">${this.rdHtmlRico(d.pergunta)}</div>
                        <div style="font-size:12px;font-weight:600;color:#6b7280;margin-bottom:4px;"><i class="fas fa-user-edit"></i> Resposta do aluno:</div>
                        <div style="background:${temResposta ? 'white' : '#f9fafb'};padding:10px 12px;border-radius:8px;border:1px solid #e5e7eb;min-height:50px;font-size:13px;color:${temResposta ? '#1f2937' : '#9ca3af'};line-height:1.6;white-space:pre-wrap;word-break:break-word;${temResposta ? '' : 'font-style:italic;'}">${temResposta ? esc(texto) : '⚠️ Não respondida'}</div>
                        ${d.respostaEsperada ? `
                            <details style="margin-top:10px;">
                                <summary style="cursor:pointer;color:#1e3a8a;font-weight:600;font-size:12px;"><i class="fas fa-check-double"></i> Ver gabarito esperado</summary>
                                <div style="margin-top:6px;padding:10px;background:#eff6ff;border-radius:8px;border:1px solid #bfdbfe;font-size:13px;color:#1e3a8a;line-height:1.6;">${this.rdHtmlRico(d.respostaEsperada)}</div>
                            </details>
                        ` : ''}
                        <div style="display:grid;grid-template-columns:140px 1fr;gap:10px;margin-top:12px;">
                            <div>
                                <label style="display:block;margin-bottom:4px;font-weight:600;font-size:12px;">Nota (0 a ${max})</label>
                                <input type="number" min="0" max="${max}" step="0.1"
                                    data-edit-disc-index="${idx}" data-max="${max}" data-original="${notaAtual}"
                                    value="${notaAtual}" placeholder="${sugestao != null ? 'Sugestão: ' + sugestao : 'Pendente'}"
                                    style="width:100%;padding:8px;border:2px solid #fcd34d;border-radius:8px;">
                            </div>
                            <div>
                                <label style="display:block;margin-bottom:4px;font-weight:600;font-size:12px;">Observação (opcional)</label>
                                <textarea rows="2" data-edit-disc-obs="${idx}" data-original="${esc(obs)}"
                                    style="width:100%;padding:8px;border:2px solid #dee2e6;border-radius:8px;">${esc(obs)}</textarea>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div style="margin-bottom:20px;">
                    <h4 style="margin:0 0 8px;font-size:15px;color:#92400e;display:flex;align-items:center;gap:8px;">
                        <i class="fas fa-pen-fancy"></i> Questões Discursivas (${discursivas.length})
                    </h4>
                    <p style="margin:0 0 12px;font-size:12px;color:#6b7280;">
                        Deixe a nota em branco para manter a questão pendente. Ao salvar notas das discursivas, a nota final é recalculada automaticamente (MC + discursivas), a menos que você altere o campo "Nota" acima manualmente.
                    </p>
                    ${cards}
                </div>
            `;
        },

        rdColetarCorrecoesEdicao() {
            const correcoes = [];
            const inputs = document.querySelectorAll('[data-edit-disc-index]');
            for (const input of inputs) {
                const idx = Number(input.dataset.editDiscIndex);
                const max = Number(input.dataset.max) || 10;
                const raw = String(input.value ?? '').trim();
                const obsEl = document.querySelector(`[data-edit-disc-obs="${idx}"]`);
                const obs = obsEl ? obsEl.value.trim() : '';
                const obsOriginal = obsEl ? String(obsEl.dataset.original || '').trim() : '';

                if (raw === '') continue; // mantém pendente

                const nota = Number(raw.replace(',', '.'));
                if (isNaN(nota) || nota < 0 || nota > max) {
                    return { erro: `Nota da Q${idx + 1} deve estar entre 0 e ${max}` };
                }

                const original = String(input.dataset.original ?? '').trim();
                const mudouNota = original === '' || Math.abs(Number(original) - nota) > 0.0001;
                if (mudouNota || obs !== obsOriginal) {
                    correcoes.push({ questaoIndex: idx, nota, observacao: obs });
                }
            }
            return { correcoes };
        },

        async rdEnviarCorrecoes(resultadoId, correcoes) {
            const token = localStorage.getItem('auth_token');
            const response = await fetch(`/api/admin/resultados/${resultadoId}/discursivas`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({ correcoes })
            });
            const ct = response.headers.get('content-type') || '';
            if (!ct.includes('application/json')) {
                throw new Error(`Rota de discursivas não encontrada (${response.status})`);
            }
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.error || `Erro ${response.status}`);
            return data;
        },

        async editarResultado(resultadoId) {
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) return;

            // 🆕 Discursivas (vindas do detalhe + rota oficial de discursivas)
            const discursivasEdit = await this.rdObterDiscursivas(resultado);
            this._editOriginais = {
                total: parseInt((resultado.estruturaProva && resultado.estruturaProva.totalQuestoes) || resultado.total || 10),
                tempo: (Math.round((resultado.tempoGasto || 0) / 60) || 0) * 60,
                observacoes: resultado.observacoes || ''
            };

            const modalBody = document.getElementById('modalBody');
            modalBody.innerHTML = `
                <div style="padding: 25px;">
                    <h3 style="margin: 0 0 20px;">Editar Resultado - ${resultado.alunoNome}</h3>
                    
                    <div style="background: #f8f9fa; padding: 15px; border-radius: 10px; margin-bottom: 20px;">
                        <p><strong>Prova:</strong> ${resultado.provaTitulo}</p>
                        <p><strong>Data:</strong> ${new Date(resultado.dataRealizacao).toLocaleString('pt-BR')}</p>
                        <p><strong>Email:</strong> ${resultado.alunoEmail || 'Não cadastrado'}</p>
                    </div>

                    <div style="margin-bottom: 20px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">Nota (0-10)</label>
                        <input type="number" id="editNota" min="0" max="10" step="0.1" value="${resultado.nota || 0}" data-original="${resultado.nota || 0}" 
                            style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    </div>

                    <div style="margin-bottom: 20px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">Acertos</label>
                        <input type="number" id="editAcertos" data-original="${(resultado.resumoCorrecao && resultado.resumoCorrecao.mcAcertos != null) ? resultado.resumoCorrecao.mcAcertos : (resultado.acertos || 0)}" min="0" max="${(resultado.estruturaProva && resultado.estruturaProva.totalQuestoes) || resultado.total || 10}" value="${(resultado.resumoCorrecao && resultado.resumoCorrecao.mcAcertos != null) ? resultado.resumoCorrecao.mcAcertos : (resultado.acertos || 0)}" 
                            style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    </div>

                    <div style="margin-bottom: 20px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">Total de Questões</label>
                        <input type="number" id="editTotal" min="1" value="${(resultado.estruturaProva && resultado.estruturaProva.totalQuestoes) || resultado.total || 10}" 
                            style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    </div>

                    <div style="margin-bottom: 20px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">Tempo Gasto (minutos)</label>
                        <input type="number" id="editTempo" min="0" value="${Math.round(resultado.tempoGasto / 60) || 0}" 
                            style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">
                    </div>

                    <div style="margin-bottom: 20px;">
                        <label style="display: block; margin-bottom: 5px; font-weight: 600;">Observações</label>
                        <textarea id="editObservacoes" rows="3" style="width: 100%; padding: 10px; border: 2px solid #dee2e6; border-radius: 8px;">${resultado.observacoes || ''}</textarea>
                    </div>

                    ${this.rdHtmlEditarDiscursivas(discursivasEdit)}
                </div>
            `;

            document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Editar Resultado';
            this.configurarModal({ saveText: '💾 Salvar Alterações', onSave: () => this.salvarEdicaoResultado(resultadoId) });
            this.openModal();
        },

        // ============ CONFIGURAR FECHAMENTO DO MODAL (VERSÃO CORRIGIDA) ============
        configurarFechamentoModal() {
            // 🔥 NÃO RECRIAR OS ELEMENTOS! Apenas adicionar listeners se não existirem
            
            // Botão de fechar (X)
            const closeBtn = document.querySelector('#modal .modal-close');
            if (closeBtn) {
                // Remover listeners antigos de forma segura
                closeBtn.removeEventListener('click', this.closeModal);
                // Adicionar novo listener
                closeBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    this.closeModal();
                });
            }
            
            // Clique fora do modal
            const modal = document.getElementById('modal');
            if (modal) {
                // Remover listeners antigos
                modal.removeEventListener('click', this.closeModal);
                // Adicionar novo listener
                modal.addEventListener('click', (e) => {
                    if (e.target === modal) {
                        this.closeModal();
                    }
                });
            }
            
            // 🔥 IMPORTANTE: Impedir que cliques no conteúdo fechem o modal
            const modalContent = document.querySelector('#modal .modal-content');
            if (modalContent) {
                modalContent.removeEventListener('click', this.stopPropagation);
                modalContent.addEventListener('click', (e) => {
                    e.stopPropagation();
                });
            }
        },


        // ============ SALVAR EDIÇÃO DO RESULTADO (VERSÃO CORRIGIDA) ============

        async salvarEdicaoResultado(resultadoId) {
            try {
                const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
                if (!resultado) {
                    this.showToast('❌ Resultado não encontrado', 'error');
                    return;
                }

                // 🔥 VERIFICAR SE É CANCELADO
                const isCancelada = (resultado.nota === 0 && resultado.status === 'pendente') || 
                                    resultado.cancelada === true || 
                                    resultado.motivoCancelamento;

                if (isCancelada) {
                    this.showToast('❌ Resultados cancelados não podem ser editados', 'error');
                    return;
                }

                const novaNota = parseFloat(document.getElementById('editNota')?.value);
                const novoTotal = parseInt(document.getElementById('editTotal')?.value);
                const novoTempo = parseInt(document.getElementById('editTempo')?.value) * 60;
                const novasObservacoes = document.getElementById('editObservacoes')?.value;
                const liberarNota = document.getElementById('editLiberarNota')?.checked || true;

                // 🔥 CALCULAR ACERTOS BASEADO NA NOTA
                const novosAcertos = Math.round((novaNota / 10) * novoTotal);

                // Validações
                if (isNaN(novaNota) || novaNota < 0 || novaNota > 10) {
                    this.showToast('❌ Nota inválida. Deve ser entre 0 e 10', 'error');
                    return;
                }

                if (isNaN(novoTotal) || novoTotal < 1) {
                    this.showToast('❌ Total de questões inválido', 'error');
                    return;
                }

                // 🆕 DISCURSIVAS: salva as notas digitadas no modal (se houver)
                const coleta = this.rdColetarCorrecoesEdicao();
                if (coleta.erro) {
                    this.showToast('❌ ' + coleta.erro, 'error');
                    return;
                }

                const notaOriginal = parseFloat(document.getElementById('editNota')?.dataset.original);
                const notaAlteradaManual = isNaN(notaOriginal) || Math.abs(novaNota - notaOriginal) > 0.001;
                const orig = this._editOriginais || {};
                const outrosAlterados = notaAlteradaManual ||
                    novoTotal !== orig.total ||
                    novoTempo !== orig.tempo ||
                    (novasObservacoes || '') !== (orig.observacoes || '');

                let notaParaSalvar = novaNota;
                let discSalvas = null;

                if (coleta.correcoes.length > 0) {
                    this.showToast(`💾 Salvando ${coleta.correcoes.length} correção(ões) de discursivas...`, 'info');
                    discSalvas = await this.rdEnviarCorrecoes(resultado._discResultadoId || resultadoId, coleta.correcoes);

                    // Se o admin não mexeu na nota manualmente, usa a nota recalculada (MC + discursivas)
                    if (!notaAlteradaManual && discSalvas.notaFinal != null && !isNaN(Number(discSalvas.notaFinal))) {
                        notaParaSalvar = Number(discSalvas.notaFinal);
                    }

                    // Só mexeu nas discursivas: não precisa do PUT geral
                    if (!outrosAlterados) {
                        this.showToast(`✅ Discursivas salvas! Nota final: ${notaParaSalvar.toFixed(2)}`, 'success');
                        this.closeModal();
                        await this.loadResultados();
                        return;
                    }
                }

                // 🔥 ACERTOS: usa o valor digitado; só recalcula pela nota se o campo não foi mexido
                const acertosDigitado = parseInt(document.getElementById('editAcertos')?.value);
                const acertosOriginal = parseInt(document.getElementById('editAcertos')?.dataset.original);
                const acertosAlterado = !isNaN(acertosDigitado) && acertosDigitado !== acertosOriginal;
                let acertosParaEnviar = Math.round((notaParaSalvar / 10) * novoTotal);
                if (acertosAlterado) {
                    acertosParaEnviar = Math.max(0, Math.min(acertosDigitado, novoTotal));
                } else if (!notaAlteradaManual && !isNaN(acertosOriginal)) {
                    acertosParaEnviar = Math.max(0, Math.min(acertosOriginal, novoTotal));
                }

                // Verificar se é liberação ou edição
                const tipoAcao = (!resultado.notaLiberada && liberarNota) ? 'liberada' : 'editada';
                
                this.showToast('💾 Salvando alterações...', 'info');

                const token = localStorage.getItem('auth_token');
                
                // 🔥 ENVIAR PARA O BACKEND
                const response = await fetch(`/api/admin/resultados/${resultadoId}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        nota: notaParaSalvar,
                        acertos: acertosParaEnviar,
                        total: novoTotal,
                        tempoGasto: novoTempo,
                        observacoes: novasObservacoes,
                        notaLiberada: liberarNota
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || `Erro ${response.status}: ${response.statusText}`);
                }

                if (!data.success) {
                    throw new Error(data.error || 'Erro ao salvar no servidor');
                }

                // 🔥 BUSCAR RESULTADO ATUALIZADO DO SERVIDOR
                const responseAtualizado = await fetch(`/api/admin/todos-resultados`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const dataAtualizado = await responseAtualizado.json();
                
                if (dataAtualizado.success) {
                    this.resultadosCompletos = dataAtualizado.resultados;
                }

                // 🔥 VERIFICAR CONFIGURAÇÕES DE PUSH
                const configResponse = await fetch('/api/admin/configuracoes', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const configData = await configResponse.json();
                const pushAtivado = configData.configuracoes?.notificacoes?.push === true;
                
                // 🔥 ENVIAR PUSH SE ATIVADO E NOTA FOI LIBERADA
                if (pushAtivado && liberarNota && resultado.alunoId) {
                    const alunoNome = resultado.alunoNome || 'Aluno';
                    const provaTitulo = resultado.provaTitulo || 'Prova';
                    
                    const tituloPush = tipoAcao === 'liberada' 
                        ? '📊 Resultado Liberado!' 
                        : '✏️ Resultado Atualizado';
                    
                    const mensagemPush = tipoAcao === 'liberada'
                        ? `Sua nota em "${provaTitulo}" foi liberada: ${notaParaSalvar.toFixed(2)}`
                        : `Sua nota em "${provaTitulo}" foi atualizada para ${notaParaSalvar.toFixed(2)}`;
                    
                    await this.enviarPushParaUsuario(
                        resultado.alunoId,
                        tituloPush,
                        mensagemPush,
                        {
                            tipo: 'resultado',
                            acao: tipoAcao,
                            provaId: resultado.provaId,
                            nota: notaParaSalvar,
                            resultadoId: resultadoId
                        }
                    );
                }

                this.showToast('✅ Resultado atualizado com sucesso!', 'success');
                this.closeModal();

                // 🆕 Se salvou discursivas, recarrega tudo (nota e status mudaram)
                if (discSalvas) {
                    await this.loadResultados();
                    return;
                }

                // 🔥 ATUALIZAR A TABELA
                if (typeof this.filtrarTabelaResultados === 'function') {
                    this.filtrarTabelaResultados();
                }
                
                if (typeof this.atualizarContadoresCards === 'function') {
                    this.atualizarContadoresCards();
                }

            } catch (error) {
                console.error('❌ Erro ao salvar resultado:', error);
                this.showToast('❌ Erro: ' + error.message, 'error');
            }
        },

        async excluirResultado(resultadoId) {
            const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
            if (!resultado) return;

            const confirmar = await this.confirmar(
                '🗑️ Excluir Resultado',
                `Tem certeza que deseja excluir permanentemente o resultado de <strong>${resultado.alunoNome}</strong> na prova <strong>${resultado.provaTitulo}</strong>?<br><br>
                <span style="color: #dc3545;">⚠️ Esta ação excluirá de TODAS as coleções do banco!</span>`
            );

            if (!confirmar) return;

            try {
                this.showToast('🔄 Excluindo resultado...', 'info');

                const token = localStorage.getItem('auth_token');
                
                const response = await fetch(`/api/admin/resultados/${resultadoId}`, {
                    method: 'DELETE',
                    headers: { 
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                });

                const data = await response.json();

                if (data.success) {
                    // Recarregar completamente do servidor
                    await this.loadResultados();
                    
                    this.showToast(data.message || '✅ Registro excluído com sucesso!', 'success');
                } else {
                    throw new Error(data.error || 'Erro ao excluir do servidor');
                }

            } catch (error) {
                console.error('❌ Erro ao excluir resultado:', error);
                this.showToast('❌ Erro: ' + error.message, 'error');
            }
        },

        exportarResultadosPDF() {
            if (!this.resultadosFiltrados || this.resultadosFiltrados.length === 0) {
                this.showToast('❌ Nenhum resultado para exportar', 'error');
                return;
            }

            this.showToast('📄 Gerando relatório PDF...', 'info');

            try {
                // Criar uma nova janela para o relatório
                const printWindow = window.AppInventor ? null : window.open('', '_blank');
                
                if (!printWindow && !window.AppInventor) {
                    this.showToast('⚠️ Permita popups para gerar o PDF', 'warning');
                    return;
                }

                // Calcular estatísticas
                const totalResultados = this.resultadosFiltrados.length;
                const aprovados = this.resultadosFiltrados.filter(r => r.nota && r.nota >= 7).length;
                const reprovados = this.resultadosFiltrados.filter(r => r.nota && r.nota < 7).length;
                const pendentes = this.resultadosFiltrados.filter(r => !r.nota).length;
                const mediaGeral = this.resultadosFiltrados.filter(r => r.nota).reduce((acc, r) => acc + r.nota, 0) / (this.resultadosFiltrados.filter(r => r.nota).length || 1);
                
                const dataAtual = new Date().toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });

                // Criar o conteúdo HTML
                let htmlContent = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <title>Relatório de Resultados</title>
            <style>
                body {
                    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                    margin: 0;
                    padding: 20px;
                    background: #fff;
                    color: #333;
                }
                .header {
                    background: linear-gradient(135deg, #667eea, #764ba2);
                    color: white;
                    padding: 30px;
                    border-radius: 12px;
                    margin-bottom: 30px;
                }
                .header h1 {
                    margin: 0;
                    font-size: 28px;
                }
                .header p {
                    margin: 10px 0 0;
                    opacity: 0.9;
                }
                .stats-grid {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 20px;
                    margin-bottom: 30px;
                }
                .stat-card {
                    background: #f8f9fa;
                    padding: 20px;
                    border-radius: 12px;
                    border-left: 4px solid #667eea;
                }
                .stat-card .label {
                    font-size: 14px;
                    color: #6c757d;
                    margin-bottom: 5px;
                }
                .stat-card .value {
                    font-size: 28px;
                    font-weight: 600;
                    color: #333;
                }
                .stat-card .detail {
                    font-size: 12px;
                    color: #6c757d;
                    margin-top: 5px;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 20px;
                    font-size: 12px;
                }
                th {
                    background: #f1f3f5;
                    padding: 12px;
                    text-align: left;
                    font-weight: 600;
                    color: #495057;
                }
                td {
                    padding: 10px 12px;
                    border-bottom: 1px solid #e9ecef;
                }
                .status-aprovado {
                    background: #d4edda;
                    color: #155724;
                    padding: 4px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    display: inline-block;
                }
                .status-reprovado {
                    background: #f8d7da;
                    color: #721c24;
                    padding: 4px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    display: inline-block;
                }
                .status-pendente {
                    background: #fff3cd;
                    color: #856404;
                    padding: 4px 8px;
                    border-radius: 20px;
                    font-size: 11px;
                    font-weight: 600;
                    display: inline-block;
                }
                .footer {
                    margin-top: 30px;
                    text-align: center;
                    color: #6c757d;
                    font-size: 12px;
                    border-top: 1px solid #e9ecef;
                    padding-top: 20px;
                }
                @media print {
                    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>📊 Relatório de Resultados</h1>
                <p>Gerado em: ${dataAtual}</p>
                <p>Total de registros: ${this.resultadosFiltrados.length}</p>
                <p>Filtros aplicados: ${typeof this.rfDescreverFiltros === 'function' ? this.rfEsc(this.rfDescreverFiltros()) : 'Nenhum'}</p>
            </div>

            <div class="stats-grid">
                <div class="stat-card">
                    <div class="label">Total de Resultados</div>
                    <div class="value">${totalResultados}</div>
                </div>
                <div class="stat-card" style="border-left-color: #28a745;">
                    <div class="label">Aprovados</div>
                    <div class="value">${aprovados}</div>
                    <div class="detail">${((aprovados / (totalResultados || 1)) * 100).toFixed(1)}%</div>
                </div>
                <div class="stat-card" style="border-left-color: #dc3545;">
                    <div class="label">Reprovados</div>
                    <div class="value">${reprovados}</div>
                    <div class="detail">${((reprovados / (totalResultados || 1)) * 100).toFixed(1)}%</div>
                </div>
                <div class="stat-card" style="border-left-color: #ffc107;">
                    <div class="label">Média Geral</div>
                    <div class="value">${mediaGeral.toFixed(2)}</div>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th>Aluno</th>
                        <th>Email</th>
                        <th>Matrícula</th>
                        <th>Turma</th>
                        <th>Prova</th>
                        <th>Data</th>
                        <th>Nota</th>
                        <th>Acertos</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
        `;

                // Adicionar linhas da tabela
                this.resultadosFiltrados.slice(0, 100).forEach(r => {
                    const data = r.dataRealizacao ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR') : 'N/A';
                    const statusClass = r.nota ? (r.nota >= 7 ? 'status-aprovado' : 'status-reprovado') : 'status-pendente';
                    const statusText = r.nota ? (r.nota >= 7 ? 'Aprovado' : 'Reprovado') : 'Pendente';
                    
                    htmlContent += `
                    <tr>
                        <td>${r.alunoNome || ''}</td>
                        <td>${r.alunoEmail || ''}</td>
                        <td>${r.alunoMatricula || ''}</td>
                        <td>${r.alunoTurma || ''}</td>
                        <td>${r.provaTitulo || ''}</td>
                        <td>${data}</td>
                        <td style="font-weight: 600; color: ${r.nota ? (r.nota >= 7 ? '#28a745' : '#dc3545') : '#6c757d'};">${r.nota ? r.nota.toFixed(2) : '-'}</td>
                        <td>${r.acertos}/${r.total}</td>
                        <td><span class="${statusClass}">${statusText}</span></td>
                    </tr>
                    `;
                });

                if (this.resultadosFiltrados.length > 100) {
                    htmlContent += `<tr><td colspan="9" style="text-align: center; padding: 15px; color: #6c757d;">Mostrando 100 de ${this.resultadosFiltrados.length} resultados</td></tr>`;
                }

                htmlContent += `
                </tbody>
            </table>

            <div class="footer">
                <p>Relatório gerado automaticamente pelo EducaPleno</p>
            </div>
        </body>
        </html>
        `;

                if (window.AppInventor) {
                    window.baixarPdfApp(htmlContent, 'resultados_' + Date.now() + '.pdf');
                    return;
                }

                // Escrever na nova janela
                printWindow.document.write(htmlContent);
                printWindow.document.close();

                // Aguardar carregamento e chamar print
                setTimeout(() => {
                    printWindow.focus();
                    printWindow.print();
                }, 500);

                this.showToast('📄 Relatório gerado! Verifique a janela de impressão.', 'success');

            } catch (error) {
                console.error('❌ Erro ao gerar PDF:', error);
                this.showToast('❌ Erro ao gerar relatório PDF', 'error');
            }
        },

        exportarResultadosCSV() {
            if (!this.resultadosFiltrados || this.resultadosFiltrados.length === 0) {
                this.showToast('❌ Nenhum resultado para exportar', 'error');
                return;
            }

            try {
                // Mostrar toast de processo
                this.showToast('📥 Gerando arquivo CSV...', 'info');

                // Definir o cabeçalho do CSV
                const headers = [
                    'Aluno',
                    'Email',
                    'Matrícula',
                    'Turma',
                    'Prova',
                    'Professor',
                    'Disciplina',
                    'Data',
                    'Nota',
                    'Acertos',
                    'Total',
                    'Percentual',
                    'Tempo (min)',
                    'Status'
                ];

                // Construir o conteúdo do CSV
                let csvContent = headers.join(',') + '\n';

                this.resultadosFiltrados.forEach(r => {
                    const data = r.dataRealizacao ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR') : 'N/A';
                    const status = r.nota ? (r.nota >= 7 ? 'Aprovado' : 'Reprovado') : 'Pendente';
                    const percentual = r.total > 0 ? Math.round((r.acertos / r.total) * 100) : 0;
                    
                    // Escapar aspas duplas nos campos de texto
                    const alunoNome = (r.alunoNome || '').replace(/"/g, '""');
                    const alunoEmail = (r.alunoEmail || '').replace(/"/g, '""');
                    const alunoMatricula = (r.alunoMatricula || '').replace(/"/g, '""');
                    const alunoTurma = (r.alunoTurma || '').replace(/"/g, '""');
                    const provaTitulo = (r.provaTitulo || '').replace(/"/g, '""');
                    
                    const linha = [
                        `"${alunoNome}"`,
                        `"${alunoEmail}"`,
                        `"${alunoMatricula}"`,
                        `"${alunoTurma}"`,
                        `"${provaTitulo}"`,
                        `"${String(r.professorNome || '').replace(/"/g, '""')}"`,
                        `"${String(r.disciplina || '').replace(/"/g, '""')}"`,
                        `"${data}"`,
                        r.nota || '',
                        r.acertos,
                        r.total,
                        percentual,
                        Math.round(r.tempoGasto / 60) || 0,
                        `"${status}"`
                    ].join(',');
                    
                    csvContent += linha + '\n';
                });

                // Criar o blob com BOM para UTF-8
                const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
                
                // Criar URL do blob
                const url = window.URL.createObjectURL(blob);
                
                // Criar link de download
                const link = document.createElement('a');
                link.href = url;
                link.download = `resultados-${new Date().toISOString().slice(0, 10)}.csv`;
                link.style.display = 'none';
                
                // Adicionar ao DOM, clicar e remover
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Limpar a URL
                window.URL.revokeObjectURL(url);
                
                this.showToast('✅ Resultados exportados com sucesso!', 'success');
                
            } catch (error) {
                console.error('❌ Erro ao exportar CSV:', error);
                this.showToast('❌ Erro ao exportar resultados', 'error');
            }
        },

        // ============ GERAR LINHAS DA TABELA (MC + DISCURSIVAS) ============
        gerarLinhasResultados(resultados) {
            if (!resultados || resultados.length === 0) {
                return `
                    <tr>
                        <td colspan="10" style="text-align: center; padding: 40px;">
                            <i class="fas fa-chart-line" style="font-size: 2rem; color: #dee2e6; margin-bottom: 10px; display: block;"></i>
                            Nenhum resultado encontrado
                        </td>
                    </tr>
                `;
            }

            const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

            return resultados.map(r => {
                const isCancelada = r.cancelada === true;

                const notaExibida = r.tipoNota === 'manual' ? r.notaManual : r.notaAutomatica;
                const notaLiberada = r.tipoNota === 'manual' ? r.notaManualLiberada : r.notaLiberada;

                // 🆕 Contagem de discursivas
                const detalhes = r.resultadoDetalhado || [];
                const discursivas = detalhes.filter(d => d.tipo === 'discursiva');
                const temDiscursivas = discursivas.length > 0;
                const discPendentes = discursivas.filter(d => !d.corrigida).length;
                const discRespondidas = discursivas.filter(d => d.respostaTexto && String(d.respostaTexto).trim()).length;

                let statusClass = '', statusText = '', statusIcon = '';

                if (isCancelada) {
                    statusClass = 'status-cancelado';
                    statusText = 'Cancelada';
                    statusIcon = '🚫 ';
                } else if (temDiscursivas && discPendentes > 0) {
                    statusClass = 'status-pendente';
                    statusText = `Corrigir ${discPendentes} disc.`;
                    statusIcon = '📝 ';
                } else if (notaExibida === null || notaExibida === undefined || !notaLiberada) {
                    statusClass = 'status-pendente';
                    statusText = 'Aguardando Liberação';
                    statusIcon = '⏳ ';
                } else if (notaExibida >= 7) {
                    statusClass = 'status-aprovado';
                    statusText = 'Aprovado';
                    statusIcon = '✅ ';
                } else {
                    statusClass = 'status-reprovado';
                    statusText = 'Reprovado';
                    statusIcon = '❌ ';
                }

                // Badge de tipo de nota
                let tipoNotaBadge = '';
                if (r.tipoNota === 'manual') {
                    tipoNotaBadge = '<span class="badge-manual" style="background:#f59e0b;color:white;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:5px;"><i class="fas fa-print"></i> Manual</span>';
                } else if (r.tipoNota === 'automatica' && r.notaAutomatica !== null) {
                    tipoNotaBadge = '<span class="badge-automatica" style="background:#10b981;color:white;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:5px;"><i class="fas fa-laptop-code"></i> Online</span>';
                }

                // 🆕 Badge de discursivas
                let discBadge = '';
                if (temDiscursivas) {
                    if (discPendentes > 0) {
                        discBadge = `<span style="background:#fef3c7;color:#92400e;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:5px;display:inline-flex;align-items:center;gap:3px;"><i class="fas fa-pen-fancy"></i> ${discRespondidas}/${discursivas.length} disc.</span>`;
                    } else {
                        discBadge = `<span style="background:#d1fae5;color:#065f46;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:5px;display:inline-flex;align-items:center;gap:3px;"><i class="fas fa-check"></i> ${discursivas.length} disc. corrigida${discursivas.length > 1 ? 's' : ''}</span>`;
                    }
                }

                const notaExibir = (notaLiberada && notaExibida !== null) ? Number(notaExibida).toFixed(2) : '-';

                let notaClass = '';
                if (notaLiberada && notaExibida !== null && !isCancelada) {
                    notaClass = notaExibida >= 7 ? 'nota-alta' : 'nota-baixa';
                }

                const precisaLiberar = !isCancelada && notaExibida !== null && !notaLiberada;

                const data = r.dataRealizacao
                    ? new Date(r.dataRealizacao).toLocaleDateString('pt-BR')
                    : (r.createdAt ? new Date(r.createdAt).toLocaleDateString('pt-BR') : 'N/A');

                const rc = r.resumoCorrecao || null;
                const mcTotalLinha = (r.estruturaProva && r.estruturaProva.totalMC != null) ? r.estruturaProva.totalMC : (r.total || 0);
                const mcAcertosLinha = rc && rc.mcAcertos != null
                    ? rc.mcAcertos
                    : (r.acertos > 0 ? Math.min(r.acertos, mcTotalLinha || r.acertos) : (r.tipoNota === 'manual' ? null : 0));
                const percentual = (mcTotalLinha > 0 && mcAcertosLinha !== null) ? Math.round((mcAcertosLinha / mcTotalLinha) * 100) : null;

                return `
                    <tr>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">
                            <strong>${esc(r.alunoNome || 'N/A')}</strong>${seloInterrupcoes(r.interrupcoes)}
                            <div style="font-size: 11px; color: #6c757d;">${esc(r.alunoMatricula || '')}</div>
                        </td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle; color: #6c757d;">${esc(r.alunoEmail || '-')}</td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">
                            ${esc(r.provaTitulo || 'N/A')}
                            ${tipoNotaBadge}
                            ${discBadge}
                        </td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">${esc(r.alunoTurma || '-')}</td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">${data}</td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;" class="${notaClass}">
                            <strong>${notaExibir}</strong>
                            ${r.tipoNota === 'manual' ? '<span style="font-size: 10px; color: #f59e0b;"> (Manual)</span>' : ''}
                        </td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">
                            ${mcAcertosLinha === null ? '–' : mcAcertosLinha}/${mcTotalLinha}${r.estruturaProva ? ' <span style="color: #6c757d; font-size: 11px;">MC</span>' : ''}
                            ${percentual !== null ? `<span style="color: #6c757d; font-size: 11px;">(${percentual}%)</span>` : ''}
                        </td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">
                            ${this.formatarTempoResultado(r.tempoGasto, r.cancelada, r.status)}
                        </td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">
                            <span class="status-badge ${statusClass}" style="
                                display: inline-block;
                                padding: 4px 10px;
                                border-radius: 30px;
                                font-size: 11px;
                                font-weight: 600;
                                background: ${statusClass === 'status-cancelado' ? '#fee2e2' :
                                        statusClass === 'status-aprovado' ? '#d4edda' :
                                        statusClass === 'status-reprovado' ? '#f8d7da' : '#fff3cd'};
                                color: ${statusClass === 'status-cancelado' ? '#dc2626' :
                                        statusClass === 'status-aprovado' ? '#155724' :
                                        statusClass === 'status-reprovado' ? '#721c24' : '#856404'};
                            ">
                                ${statusIcon}${statusText}
                            </span>
                        </td>
                        <td style="padding: 12px 16px; border-bottom: 1px solid #e9ecef; font-size: 13px; vertical-align: middle;">
                            <div class="action-buttons" style="display: flex; gap: 5px; flex-wrap: wrap;">
                                <button class="btn-icon" onclick="admin.verResultadoDetalhado('${r.id}')" title="Ver detalhes">
                                    <i class="fas fa-eye"></i>
                                </button>

                                ${temDiscursivas && discPendentes > 0 ? `
                                    <button class="btn-icon" style="background:#f59e0b;color:white;"
                                            onclick="admin.abrirModalCorrigirDiscursivas('${r.provaId}','${r.alunoId}','${esc(r.alunoNome)}')"
                                            title="Corrigir discursivas">
                                        <i class="fas fa-pen-fancy"></i>
                                    </button>
                                ` : ''}

                                <button class="btn-icon edit" onclick="admin.editarResultado('${r.id}')" title="Editar">
                                    <i class="fas fa-edit"></i>
                                </button>

                                ${precisaLiberar ? `
                                    <button class="btn-icon" style="background: #10b981; color: white;"
                                            onclick="admin.liberarNota('${r.id}')"
                                            title="Liberar nota para o aluno">
                                        <i class="fas fa-lock-open"></i>
                                    </button>
                                ` : ''}

                                ${isCancelada ? `
                                    <button class="btn-icon warning" onclick="admin.verDetalhesCancelamento('${r.id}')"
                                            title="Ver detalhes do cancelamento" style="color: #f59e0b;">
                                        <i class="fas fa-info-circle"></i>
                                    </button>
                                ` : `
                                    <button class="btn-icon" onclick="admin.enviarLembrete('${r.id}')" title="Enviar lembrete">
                                        <i class="fas fa-bell"></i>
                                    </button>
                                `}

                                <button class="btn-icon danger" onclick="admin.excluirResultado('${r.id}')" title="Excluir">
                                    <i class="fas fa-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        },

        // ============ FORMATAR TEMPO DO RESULTADO (VERSÃO FINAL) ============
        formatarTempoResultado(tempoGasto, cancelada = false, status = '') {
            if (cancelada || status === 'cancelada') {
                return '<span style="color: #dc2626;"><i class="fas fa-ban"></i> Cancelada</span>';
            }
            
            if (!tempoGasto || tempoGasto <= 0) {
                return '<span style="color: #6b7280;">—</span>';
            }
            
            // 🔥 O VALOR JÁ ESTÁ EM MINUTOS!
            const minutos = Math.round(tempoGasto);
            
            // Formatação simples
            return `<span style="color: #1f2937;">${minutos} min</span>`;
        },

        renderTabelaResultados(resultados) {
            const tbody = document.getElementById('tabelaResultadosBody');
            if (!tbody) return;

            this.resultadosCompletos = resultados;
            this.paginaAtual = 1;
            this.itensPorPagina = 15;
            this.resultadosFiltrados = resultados;
            
            this.atualizarTabelaPaginada();
        },

        // ============ ATUALIZAR TABELA PAGINADA (VERSÃO CORRIGIDA - USA A FUNÇÃO PRINCIPAL) ============
        atualizarTabelaPaginada() {
            const tbody = document.getElementById('tabelaResultadosBody');
            if (!tbody || !this.resultadosFiltrados) return;

            const inicio = (this.paginaAtual - 1) * this.itensPorPagina;
            const fim = inicio + this.itensPorPagina;
            const paginaResultados = this.resultadosFiltrados.slice(inicio, fim);

            // 🔥 USAR A FUNÇÃO PRINCIPAL que já está corrigida
            tbody.innerHTML = this.gerarLinhasResultados(paginaResultados);

            // Atualizar paginação
            const totalPaginas = Math.ceil(this.resultadosFiltrados.length / this.itensPorPagina);
            const pageInfo = document.getElementById('pageInfo');
            const resultadosCount = document.getElementById('resultadosCount');
            const btnAnterior = document.getElementById('btnAnterior');
            const btnProxima = document.getElementById('btnProxima');
            
            if (pageInfo) pageInfo.textContent = `Página ${this.paginaAtual} de ${totalPaginas}`;
            if (resultadosCount) resultadosCount.textContent = this.resultadosFiltrados.length;
            
            if (btnAnterior) btnAnterior.disabled = this.paginaAtual === 1;
            if (btnProxima) btnProxima.disabled = this.paginaAtual === totalPaginas;
        },

                // ============================================================================
        // 🔓 FUNÇÃO: LIBERAR NOTA PARA O ALUNO (COM PUSH)
        // ============================================================================

        async liberarNota(resultadoId) {
            try {
                const resultado = this.resultadosCompletos?.find(r => r.id === resultadoId);
                if (!resultado) {
                    this.showToast('❌ Resultado não encontrado', 'error');
                    return;
                }

                const confirmar = await this.confirmar(
                    '✅ Liberar Nota',
                    `Deseja realmente liberar a nota <strong>${resultado.nota}</strong> para o aluno <strong>${resultado.alunoNome}</strong>?`
                );

                if (!confirmar) return;

                this.showToast('🔄 Liberando nota...', 'info');

                const token = localStorage.getItem('auth_token');
                
                // Buscar configurações
                const configResponse = await fetch('/api/admin/configuracoes', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                
                const configData = await configResponse.json();
                const pushAtivado = configData.configuracoes?.notificacoes?.push === true;
                
                // Atualizar resultado
                const response = await fetch(`/api/admin/resultados/${resultadoId}`, {
                    method: 'PUT',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        nota: resultado.nota,
                        acertos: resultado.acertos,
                        total: resultado.total,
                        tempoGasto: resultado.tempoGasto,
                        observacoes: resultado.observacoes,
                        notaLiberada: true
                    })
                });

                const data = await response.json();

                if (data.success) {
                    // Atualizar localmente
                    resultado.notaLiberada = true;
                    
                    this.showToast('✅ Nota liberada com sucesso!', 'success');
                    
                    // Enviar push se ativado
                    if (pushAtivado && resultado.alunoId) {
                        await this.enviarPushParaUsuario(
                            resultado.alunoId,
                            '📊 Resultado Liberado!',
                            `Sua nota em "${resultado.provaTitulo}" foi liberada: ${resultado.nota.toFixed(2)}`,
                            {
                                tipo: 'resultado_liberado',
                                provaId: resultado.provaId,
                                nota: resultado.nota
                            }
                        );
                    }
                    
                    // Recarregar a tabela
                    if (typeof this.filtrarTabelaResultados === 'function') {
                        this.filtrarTabelaResultados();
                    }
                    
                    if (typeof this.atualizarContadoresCards === 'function') {
                        this.atualizarContadoresCards();
                    }
                } else {
                    throw new Error(data.error || 'Erro ao liberar nota');
                }

            } catch (error) {
                console.error('❌ Erro:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        },

        // ============================================================================
        // 📢 FUNÇÃO: LIBERAR TODAS AS NOTAS PENDENTES (COM PUSH)
        // ============================================================================

        async liberarTodasNotas() {
            const pendentes = this.resultadosCompletos?.filter(r => 
                !((r.nota === 0 && r.status === 'pendente') || 
                r.cancelada === true || 
                r.motivoCancelamento) && 
                r.nota !== null && 
                r.notaLiberada === false
            );

            if (!pendentes || pendentes.length === 0) {
                this.showToast('ℹ️ Nenhuma nota pendente para liberar', 'info');
                return;
            }

            const confirmar = await this.confirmar(
                '📢 Liberar Todas as Notas',
                `Deseja liberar <strong>${pendentes.length} nota(s)</strong> pendente(s)?<br><br>
                Cada aluno receberá uma notificação.`
            );

            if (!confirmar) return;

            this.showToast(`🔄 Liberando ${pendentes.length} notas...`, 'info');

            // Buscar configurações de push
            const token = localStorage.getItem('auth_token');
            const configResponse = await fetch('/api/admin/configuracoes', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            
            const configData = await configResponse.json();
            const pushAtivado = configData.configuracoes?.notificacoes?.push === true;

            let sucessos = 0;
            let erros = 0;

            for (const resultado of pendentes) {
                try {
                    // Atualizar no backend
                    const response = await fetch(`/api/admin/resultados/${resultado.id}`, {
                        method: 'PUT',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            nota: resultado.nota,
                            acertos: resultado.acertos,
                            total: resultado.total,
                            tempoGasto: resultado.tempoGasto,
                            observacoes: resultado.observacoes,
                            notaLiberada: true
                        })
                    });

                    const data = await response.json();

                    if (data.success) {
                        resultado.notaLiberada = true;
                        sucessos++;
                        
                        // Enviar push se ativado
                        if (pushAtivado && resultado.alunoId) {
                            await this.enviarPushParaUsuario(
                                resultado.alunoId,
                                '📊 Resultado Liberado!',
                                `Sua nota em "${resultado.provaTitulo}" foi liberada: ${resultado.nota.toFixed(2)}`,
                                {
                                    tipo: 'resultado_liberado',
                                    provaId: resultado.provaId,
                                    nota: resultado.nota
                                }
                            );
                        }
                    } else {
                        erros++;
                    }
                } catch (error) {
                    console.error('Erro ao liberar:', error);
                    erros++;
                }
            }

            this.showToast(`✅ ${sucessos} notas liberadas, ${erros} erros`, 'success');
            
            if (typeof this.filtrarTabelaResultados === 'function') {
                this.filtrarTabelaResultados();
            }
            
            if (typeof this.atualizarContadoresCards === 'function') {
                this.atualizarContadoresCards();
            }
        },

        inicializarGraficosResultados(dadosGraficos) {
            if (!window.Chart) {
                console.warn('Chart.js não encontrado');
                return;
            }

            // Destruir gráficos existentes
            if (this.graficoProvas) this.graficoProvas.destroy();
            if (this.graficoEvolucao) this.graficoEvolucao.destroy();

            // Gráfico de Provas
            const ctxProvas = document.getElementById('graficoProvas')?.getContext('2d');
            if (ctxProvas && dadosGraficos.provas.labels.length > 0) {
                this.graficoProvas = new Chart(ctxProvas, {
                    type: 'bar',
                    data: {
                        labels: dadosGraficos.provas.labels,
                        datasets: [{
                            data: dadosGraficos.provas.dados,
                            backgroundColor: '#0d6efd',
                            borderRadius: 5
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { 
                            legend: { display: false },
                            tooltip: { backgroundColor: '#1e1e1e' }
                        },
                        scales: {
                            y: { 
                                beginAtZero: true,
                                ticks: { stepSize: 1 }
                            }
                        }
                    }
                });
            }

            // Gráfico de Evolução
            const ctxEvolucao = document.getElementById('graficoEvolucao')?.getContext('2d');
            if (ctxEvolucao) {
                this.graficoEvolucao = new Chart(ctxEvolucao, {
                    type: 'line',
                    data: {
                        labels: dadosGraficos.evolucao.labels,
                        datasets: [{
                            data: dadosGraficos.evolucao.dados,
                            borderColor: '#198754',
                            backgroundColor: 'rgba(25,135,84,0.1)',
                            borderWidth: 3,
                            tension: 0.4,
                            fill: true,
                            pointBackgroundColor: '#198754',
                            pointBorderColor: 'white',
                            pointBorderWidth: 2,
                            pointRadius: 4
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { 
                            legend: { display: false },
                            tooltip: { backgroundColor: '#1e1e1e' }
                        },
                        scales: {
                            y: { 
                                beginAtZero: true,
                                ticks: { stepSize: 1 }
                            }
                        }
                    }
                });
            }
        },








        paginaAnterior() {
            if (this.paginaAtual > 1) {
                this.paginaAtual--;
                this.atualizarTabelaPaginada();
            }
        },

        proximaPagina() {
            const totalPaginas = Math.ceil(this.resultadosFiltrados.length / this.itensPorPagina);
            if (this.paginaAtual < totalPaginas) {
                this.paginaAtual++;
                this.atualizarTabelaPaginada();
            }
        },

        // ============================================================================
        // 🆕 FILTROS AVANÇADOS DE RESULTADOS
        // Professor, turma, prova, disciplina, status, tipo de nota, liberação,
        // período (com datas), faixa de nota e ordenação. As listas se filtram entre si
        // (ex.: escolher um professor mostra só as turmas/provas dele) e os filtros
        // ficam salvos enquanto a aba do navegador estiver aberta.
        // ============================================================================

        rfEsc(t) {
            return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        },

        rfNorm(t) {
            return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
        },

        rfId(v) {
            if (!v) return '';
            if (typeof v === 'object') return String(v._id || v.id || '');
            return String(v);
        },

        // Lê professor/disciplina/turma de uma prova (aceita vários formatos de API)
        rfInfoProva(p) {
            if (!p || typeof p !== 'object') return {};
            const prof = p.professor || p.professorId || p.criadoPor || p.autor || p.usuario || null;
            const profObj = prof && typeof prof === 'object' ? prof : null;
            let turma = '';
            if (p.turma && typeof p.turma === 'object') turma = p.turma.nome || '';
            else if (p.turmaNome) turma = p.turmaNome;
            else if (Array.isArray(p.turmas)) turma = p.turmas.map(t => (t && typeof t === 'object') ? t.nome : '').filter(Boolean).join(', ');
            return {
                professorId: profObj ? this.rfId(profObj) : (typeof prof === 'string' ? prof : ''),
                professorNome: p.professorNome || (profObj && (profObj.nome || profObj.name)) || p.criadoPorNome || '',
                disciplina: p.disciplina && typeof p.disciplina === 'object' ? (p.disciplina.nome || '') : (p.disciplina || ''),
                turma
            };
        },

        // Busca a lista de provas UMA vez para descobrir o professor de cada prova
        // (só se os resultados não trouxerem essa informação)
        async rfCarregarProvas() {
            if (this.rfProvasMap) return this.rfProvasMap;
            const token = localStorage.getItem('auth_token');
            for (const url of ['/api/admin/provas', '/api/provas']) {
                try {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 4000);
                    const resp = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` }, signal: ctrl.signal });
                    clearTimeout(timer);
                    if (!resp.ok) continue;
                    const data = await resp.json();
                    const lista = Array.isArray(data) ? data
                        : (data.provas || (data.data && (data.data.provas || (Array.isArray(data.data) ? data.data : null))) || []);
                    if (!Array.isArray(lista) || lista.length === 0) continue;
                    const mapa = new Map();
                    lista.forEach(p => {
                        const info = this.rfInfoProva(p);
                        [p._id, p.id].filter(Boolean).forEach(id => mapa.set(String(id), info));
                    });
                    this.rfProvasMap = mapa;
                    return mapa;
                } catch (e) { /* tenta a próxima rota */ }
            }
            this.rfProvasMap = new Map();
            return this.rfProvasMap;
        },

        // Completa professor/disciplina/turma de cada resultado (não apaga o que já existe)
        rfAplicarEnriquecimento(lista) {
            if (!Array.isArray(lista)) return;
            const mapa = this.rfProvasMap || new Map();
            lista.forEach(r => {
                if (!r || r.__rfOk) return;
                if (r.professorId && typeof r.professorId === 'object') {
                    r.professorNome = r.professorNome || r.professorId.nome || '';
                    r.professorId = this.rfId(r.professorId);
                }
                const prova = r.prova && typeof r.prova === 'object' ? this.rfInfoProva(r.prova) : {};
                const daLista = mapa.get(this.rfId(r.provaId)) || {};
                r.professorNome = r.professorNome || prova.professorNome || daLista.professorNome || '';
                r.professorId = this.rfId(r.professorId) || prova.professorId || daLista.professorId || '';
                r.disciplina = r.disciplina || r.provaDisciplina || prova.disciplina || daLista.disciplina || '';
                r.alunoTurma = r.alunoTurma || r.turmaNome || prova.turma || daLista.turma || '';
                if (mapa.size || r.professorNome) r.__rfOk = true;
            });
        },

        async rfPrepararDados(lista) {
            // só busca a lista de provas se a API não mandou professor em nenhum resultado
            const faltaProfessor = !lista.some(r => r.professorNome);
            if (faltaProfessor) await this.rfCarregarProvas();
            this.rfAplicarEnriquecimento(lista);
        },

        // Situação ÚNICA usada pelos filtros E pelos cards (antes cada um contava de um jeito)
        rfStatusDe(r) {
            const cancelada = r.cancelada === true || !!r.motivoCancelamento || (r.nota === 0 && r.status === 'pendente');
            if (cancelada) return 'cancelado';
            const temNota = r.nota !== null && r.nota !== undefined && r.nota !== '';
            if (!temNota || r.notaLiberada === false) return 'pendente';
            return Number(r.nota) >= 7 ? 'aprovado' : 'reprovado';
        },

        rfChaves(r) {
            const provaId = this.rfId(r.provaId);
            return {
                professor: r.professorId || (r.professorNome ? 'nome:' + r.professorNome : ''),
                turma: r.alunoTurma || '',
                prova: provaId || (r.provaTitulo ? 'titulo:' + r.provaTitulo : ''),
                disciplina: r.disciplina || ''
            };
        },

        rfLerFiltros() {
            const v = (id) => { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
            return {
                busca: v('searchResultados'),
                professor: v('filtroProfessor'),
                turma: v('filtroTurma'),
                prova: v('filtroProva'),
                disciplina: v('filtroDisciplina'),
                status: v('filtroStatusAdmin') || 'todos',
                tipoNota: v('filtroTipoNota'),
                liberacao: v('filtroLiberacao'),
                periodo: v('filtroPeriodo') || 'todos',
                dataIni: v('filtroDataIni'),
                dataFim: v('filtroDataFim'),
                notaMin: v('filtroNotaMin'),
                notaMax: v('filtroNotaMax'),
                ordenacao: v('filtroOrdenacao') || 'data_desc'
            };
        },

        // ignorar: nome de um filtro que NÃO deve ser aplicado (para montar as listas e os cards)
        rfPassa(r, f, ignorar) {
            const k = this.rfChaves(r);
            if (ignorar !== 'professor' && f.professor && k.professor !== f.professor) return false;
            if (ignorar !== 'turma' && f.turma && k.turma !== f.turma) return false;
            if (ignorar !== 'prova' && f.prova && k.prova !== f.prova) return false;
            if (ignorar !== 'disciplina' && f.disciplina && k.disciplina !== f.disciplina) return false;
            if (ignorar !== 'status' && f.status && f.status !== 'todos' && this.rfStatusDe(r) !== f.status) return false;

            if (f.tipoNota) {
                const manual = r.tipoNota === 'manual' || (r.notaManual !== null && r.notaManual !== undefined);
                if (f.tipoNota === 'manual' && !manual) return false;
                if (f.tipoNota === 'automatica' && manual) return false;
            }
            if (f.liberacao) {
                const liberada = r.notaLiberada === true;
                if (f.liberacao === 'liberada' && !liberada) return false;
                if (f.liberacao === 'nao_liberada' && liberada) return false;
            }

            if (f.busca) {
                const termo = this.rfNorm(f.busca);
                const alvo = this.rfNorm([r.alunoNome, r.alunoEmail, r.alunoMatricula, r.alunoTurma, r.provaTitulo, r.professorNome, r.disciplina].join(' '));
                if (!termo.split(/\s+/).every(p => alvo.includes(p))) return false;
            }

            const data = new Date(r.dataRealizacao || r.createdAt);
            const dataOk = !isNaN(data);
            if (f.periodo && f.periodo !== 'todos') {
                if (!dataOk) return false;
                const agora = new Date();
                const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
                let inicio = null;
                if (f.periodo === 'hoje') inicio = hoje;
                else if (f.periodo === 'semana') inicio = new Date(hoje.getTime() - 6 * 86400000);
                else if (f.periodo === 'mes') inicio = new Date(hoje.getTime() - 29 * 86400000);
                else if (f.periodo === 'bimestre') inicio = new Date(hoje.getTime() - 59 * 86400000);
                else if (f.periodo === 'ano') inicio = new Date(agora.getFullYear(), 0, 1);
                if (inicio && data < inicio) return false;
            }
            if (f.dataIni) {
                const ini = new Date(f.dataIni + 'T00:00:00');
                if (!dataOk || data < ini) return false;
            }
            if (f.dataFim) {
                const fim = new Date(f.dataFim + 'T23:59:59');
                if (!dataOk || data > fim) return false;
            }

            if (f.notaMin !== '' || f.notaMax !== '') {
                const temNota = r.nota !== null && r.nota !== undefined && r.nota !== '';
                if (!temNota) return false;
                const n = Number(r.nota);
                if (f.notaMin !== '' && n < Number(f.notaMin)) return false;
                if (f.notaMax !== '' && n > Number(f.notaMax)) return false;
            }
            return true;
        },

        rfOrdenar(lista, ordem) {
            const txt = (a, b) => String(a || '').localeCompare(String(b || ''), 'pt-BR', { sensitivity: 'base' });
            const data = (r) => new Date(r.dataRealizacao || r.createdAt || 0).getTime() || 0;
            const nota = (r) => (r.nota === null || r.nota === undefined || r.nota === '') ? -1 : Number(r.nota);
            const regras = {
                data_desc: (a, b) => data(b) - data(a),
                data_asc: (a, b) => data(a) - data(b),
                nome_asc: (a, b) => txt(a.alunoNome, b.alunoNome),
                nome_desc: (a, b) => txt(b.alunoNome, a.alunoNome),
                nota_desc: (a, b) => nota(b) - nota(a),
                nota_asc: (a, b) => nota(a) - nota(b),
                prova_asc: (a, b) => txt(a.provaTitulo, b.provaTitulo) || txt(a.alunoNome, b.alunoNome),
                turma_asc: (a, b) => txt(a.alunoTurma, b.alunoTurma) || txt(a.alunoNome, b.alunoNome),
                professor_asc: (a, b) => txt(a.professorNome, b.professorNome) || txt(a.provaTitulo, b.provaTitulo)
            };
            return lista.slice().sort(regras[ordem] || regras.data_desc);
        },

        // HTML do bloco de filtros (entra no lugar do antigo "filters-card")
        rfRenderFiltros() {
            const sel = (id, icone, rotulo, opcoes, extra = '') => `
                <div class="rf-group" ${extra}>
                    <label for="${id}"><i class="fas ${icone}"></i> ${rotulo}</label>
                    <select id="${id}" class="rf-input">${opcoes}</select>
                </div>`;
            return `
            <div class="rf-card filters-card">
                <div class="rf-topo">
                    <div class="rf-titulo"><i class="fas fa-sliders-h"></i> Filtros
                        <span class="rf-contagem" id="rfContagem" hidden></span>
                    </div>
                    <div class="rf-resumo" id="rfResumo"></div>
                </div>

                <div class="rf-grid">
                    <div class="rf-group rf-busca">
                        <label for="searchResultados"><i class="fas fa-search"></i> Buscar</label>
                        <input type="search" id="searchResultados" class="rf-input" autocomplete="off"
                            placeholder="Aluno, matrícula, prova, professor...">
                    </div>
                    ${sel('filtroProfessor', 'fa-chalkboard-teacher', 'Professor', '<option value="">Todos os professores</option>')}
                    ${sel('filtroTurma', 'fa-users', 'Turma', '<option value="">Todas as turmas</option>')}
                    ${sel('filtroProva', 'fa-file-alt', 'Prova', '<option value="">Todas as provas</option>')}
                    ${sel('filtroStatusAdmin', 'fa-filter', 'Status', `
                        <option value="todos">Todos os status</option>
                        <option value="aprovado">✅ Aprovados (≥7)</option>
                        <option value="reprovado">❌ Reprovados (&lt;7)</option>
                        <option value="pendente">⏳ Aguardando correção/liberação</option>
                        <option value="cancelado">🚫 Cancelados</option>`)}
                    ${sel('filtroPeriodo', 'fa-calendar', 'Período', `
                        <option value="todos">Todo o período</option>
                        <option value="hoje">Hoje</option>
                        <option value="semana">Últimos 7 dias</option>
                        <option value="mes">Últimos 30 dias</option>
                        <option value="bimestre">Últimos 60 dias</option>
                        <option value="ano">Este ano</option>`)}
                    ${sel('filtroOrdenacao', 'fa-sort', 'Ordenar por', `
                        <option value="data_desc">Mais recentes</option>
                        <option value="data_asc">Mais antigos</option>
                        <option value="nome_asc">Aluno (A-Z)</option>
                        <option value="nome_desc">Aluno (Z-A)</option>
                        <option value="nota_desc">Maior nota</option>
                        <option value="nota_asc">Menor nota</option>
                        <option value="prova_asc">Prova (A-Z)</option>
                        <option value="turma_asc">Turma (A-Z)</option>
                        <option value="professor_asc">Professor (A-Z)</option>`)}
                </div>

                <div class="rf-mais" id="rfMais" hidden>
                    <div class="rf-grid">
                        ${sel('filtroDisciplina', 'fa-book', 'Disciplina', '<option value="">Todas as disciplinas</option>', 'id="rfGrupoDisciplina"')}
                        ${sel('filtroTipoNota', 'fa-pen', 'Tipo de nota', `
                            <option value="">Todas</option>
                            <option value="automatica">💻 Automática (online)</option>
                            <option value="manual">📝 Manual (impressa)</option>`)}
                        ${sel('filtroLiberacao', 'fa-lock-open', 'Liberação', `
                            <option value="">Todas</option>
                            <option value="liberada">🔓 Nota liberada</option>
                            <option value="nao_liberada">🔒 Não liberada</option>`)}
                        <div class="rf-group">
                            <label><i class="fas fa-calendar-alt"></i> Datas (de / até)</label>
                            <div class="rf-par">
                                <input type="date" id="filtroDataIni" class="rf-input" aria-label="Data inicial">
                                <input type="date" id="filtroDataFim" class="rf-input" aria-label="Data final">
                            </div>
                        </div>
                        <div class="rf-group">
                            <label><i class="fas fa-star-half-alt"></i> Nota (mín / máx)</label>
                            <div class="rf-par">
                                <input type="number" id="filtroNotaMin" class="rf-input" min="0" max="10" step="0.1" placeholder="0" inputmode="decimal" aria-label="Nota mínima">
                                <input type="number" id="filtroNotaMax" class="rf-input" min="0" max="10" step="0.1" placeholder="10" inputmode="decimal" aria-label="Nota máxima">
                            </div>
                        </div>
                    </div>
                </div>

                <div class="rf-rodape">
                    <div class="rf-chips" id="rfChips"></div>
                    <div class="rf-botoes">
                        <button type="button" class="rf-btn" id="rfBtnMais" aria-expanded="false" aria-controls="rfMais">
                            <i class="fas fa-plus"></i> <span>Mais filtros</span>
                        </button>
                        <button type="button" class="rf-btn rf-btn-limpar btn-clear-filters" id="rfBtnLimpar">
                            <i class="fas fa-eraser"></i> Limpar
                        </button>
                    </div>
                </div>
            </div>
            <style>
                .rf-card { background: #fff; border-radius: 16px; padding: 18px 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); margin-bottom: 20px; }
                .rf-topo { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
                .rf-titulo { font-weight: 600; color: #374151; font-size: 15px; display: flex; align-items: center; gap: 8px; }
                .rf-contagem { background: #4f46e5; color: #fff; border-radius: 999px; font-size: 11px; padding: 2px 8px; font-weight: 600; }
                .rf-resumo { font-size: 13px; color: #6b7280; }
                .rf-resumo strong { color: #111827; }
                .rf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
                .rf-busca { grid-column: span 2; }
                .rf-group { display: flex; flex-direction: column; min-width: 0; }
                .rf-group label { font-size: 12px; color: #6b7280; margin-bottom: 5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .rf-input { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid #dee2e6; border-radius: 8px; font-size: 13px; background: #fff; color: #111827; height: 38px; box-sizing: border-box; }
                .rf-input:focus { outline: none; border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99,102,241,0.15); }
                .rf-input.rf-ativo { border-color: #6366f1; background: #eef2ff; }
                .rf-input:disabled { background: #f3f4f6; color: #9ca3af; }
                .rf-par { display: flex; gap: 6px; }
                .rf-mais { margin-top: 12px; padding-top: 12px; border-top: 1px dashed #e5e7eb; }
                .rf-rodape { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
                .rf-chips { display: flex; flex-wrap: wrap; gap: 6px; min-height: 0; }
                .rf-chip { display: inline-flex; align-items: center; gap: 6px; background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; border-radius: 999px; padding: 4px 6px 4px 10px; font-size: 12px; max-width: 260px; }
                .rf-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                .rf-chip button { border: none; background: #c7d2fe; color: #3730a3; width: 20px; height: 20px; border-radius: 50%; cursor: pointer; font-size: 12px; line-height: 1; flex-shrink: 0; }
                .rf-chip button:hover { background: #a5b4fc; }
                .rf-botoes { display: flex; gap: 8px; margin-left: auto; }
                .rf-btn { padding: 8px 14px; background: #f3f4f6; color: #374151; border: 1px solid #e5e7eb; border-radius: 8px; cursor: pointer; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; height: 38px; white-space: nowrap; }
                .rf-btn:hover { background: #e5e7eb; }
                .rf-btn-limpar { background: #6c757d; color: #fff; border-color: #6c757d; }
                .rf-btn-limpar:hover { background: #5a6268; }
                @media (max-width: 600px) {
                    .rf-card { padding: 14px; }
                    .rf-grid { grid-template-columns: 1fr 1fr; gap: 10px; }
                    .rf-busca { grid-column: 1 / -1; }
                    .rf-input { font-size: 16px; height: 42px; } /* evita zoom no iPhone */
                    .rf-botoes { width: 100%; }
                    .rf-botoes .rf-btn { flex: 1; justify-content: center; height: 42px; }
                }
            </style>`;
        },

        // Monta as opções de professor/turma/prova/disciplina com a contagem de resultados.
        // Cada lista considera os OUTROS filtros (ex.: com um professor escolhido, só aparecem as turmas dele).
        rfAtualizarOpcoes(f) {
            const todos = this.resultadosCompletos || [];
            const campos = [
                { campo: 'professor', id: 'filtroProfessor', todos: 'Todos os professores', vazio: 'Sem dados de professor', rotulo: r => r.professorNome || 'Professor não identificado' },
                { campo: 'turma', id: 'filtroTurma', todos: 'Todas as turmas', vazio: 'Sem turmas', rotulo: r => r.alunoTurma },
                { campo: 'prova', id: 'filtroProva', todos: 'Todas as provas', vazio: 'Sem provas', rotulo: r => r.provaTitulo || 'Prova' },
                { campo: 'disciplina', id: 'filtroDisciplina', todos: 'Todas as disciplinas', vazio: 'Sem disciplinas', rotulo: r => r.disciplina }
            ];
            campos.forEach(c => {
                const select = document.getElementById(c.id);
                if (!select) return;
                const existe = todos.some(r => this.rfChaves(r)[c.campo]);
                const mapa = new Map();
                todos.forEach(r => {
                    const chave = this.rfChaves(r)[c.campo];
                    if (!chave) return;
                    if (!mapa.has(chave)) mapa.set(chave, { rotulo: c.rotulo(r) || chave, n: 0 });
                    if (this.rfPassa(r, f, c.campo)) mapa.get(chave).n++;
                });
                const atual = f[c.campo] || '';
                const itens = [...mapa.entries()]
                    .filter(([chave, info]) => info.n > 0 || chave === atual)
                    .sort((a, b) => a[1].rotulo.localeCompare(b[1].rotulo, 'pt-BR', { sensitivity: 'base' }));
                let html = `<option value="">${existe ? c.todos : c.vazio}</option>`;
                itens.forEach(([chave, info]) => {
                    html += `<option value="${this.rfEsc(chave)}"${chave === atual ? ' selected' : ''}>${this.rfEsc(info.rotulo)} (${info.n})</option>`;
                });
                select.innerHTML = html;
                select.value = atual;
                select.disabled = !existe;
                if (c.campo === 'disciplina') {
                    const grupo = document.getElementById('rfGrupoDisciplina');
                    if (grupo) grupo.style.display = existe ? '' : 'none';
                }
                if (c.campo === 'professor') {
                    select.title = existe ? '' : 'Os resultados não trazem o professor da prova';
                }
            });
        },

        rfRotulos() {
            return {
                busca: 'Busca', professor: 'Professor', turma: 'Turma', prova: 'Prova', disciplina: 'Disciplina',
                status: 'Status', tipoNota: 'Tipo de nota', liberacao: 'Liberação', periodo: 'Período',
                dataIni: 'De', dataFim: 'Até', notaMin: 'Nota mín.', notaMax: 'Nota máx.'
            };
        },

        // Texto legível de um filtro ativo (usa o texto da opção escolhida no select)
        rfTextoDe(campo, f) {
            const ids = {
                busca: 'searchResultados', professor: 'filtroProfessor', turma: 'filtroTurma', prova: 'filtroProva',
                disciplina: 'filtroDisciplina', status: 'filtroStatusAdmin', tipoNota: 'filtroTipoNota',
                liberacao: 'filtroLiberacao', periodo: 'filtroPeriodo', dataIni: 'filtroDataIni', dataFim: 'filtroDataFim',
                notaMin: 'filtroNotaMin', notaMax: 'filtroNotaMax'
            };
            const el = document.getElementById(ids[campo]);
            if (el && el.tagName === 'SELECT' && el.selectedOptions[0]) {
                return el.selectedOptions[0].textContent.replace(/\s*\(\d+\)\s*$/, '').trim();
            }
            if (campo === 'dataIni' || campo === 'dataFim') {
                const [a, m, d] = String(f[campo]).split('-');
                return d ? `${d}/${m}/${a}` : f[campo];
            }
            return f[campo];
        },

        rfAtivos(f) {
            const vazio = { status: 'todos', periodo: 'todos' };
            return Object.keys(this.rfRotulos()).filter(c => f[c] !== undefined && f[c] !== '' && f[c] !== vazio[c]);
        },

        // Descrição dos filtros (usada também no PDF)
        rfDescreverFiltros() {
            const f = this.rfLerFiltros();
            const rot = this.rfRotulos();
            const ativos = this.rfAtivos(f);
            if (!ativos.length) return 'Nenhum (todos os resultados)';
            return ativos.map(c => `${rot[c]}: ${this.rfTextoDe(c, f)}`).join(' • ');
        },

        rfRenderChips(f) {
            const box = document.getElementById('rfChips');
            const rot = this.rfRotulos();
            const ativos = this.rfAtivos(f);
            if (box) {
                box.innerHTML = ativos.map(c => `
                    <span class="rf-chip"><span>${this.rfEsc(rot[c])}: <strong>${this.rfEsc(this.rfTextoDe(c, f))}</strong></span>
                        <button type="button" data-rf-limpar="${c}" aria-label="Remover filtro ${this.rfEsc(rot[c])}">✕</button>
                    </span>`).join('');
            }
            const cont = document.getElementById('rfContagem');
            if (cont) {
                cont.hidden = ativos.length === 0;
                cont.textContent = ativos.length === 1 ? '1 ativo' : `${ativos.length} ativos`;
            }
            const resumo = document.getElementById('rfResumo');
            if (resumo) {
                const total = (this.resultadosCompletos || []).length;
                const n = (this.resultadosFiltrados || []).length;
                resumo.innerHTML = ativos.length ? `Mostrando <strong>${n}</strong> de ${total} resultados` : `<strong>${total}</strong> resultados`;
            }
            // destaca os campos que estão filtrando
            const mapaIds = {
                searchResultados: 'busca', filtroProfessor: 'professor', filtroTurma: 'turma', filtroProva: 'prova',
                filtroDisciplina: 'disciplina', filtroStatusAdmin: 'status', filtroTipoNota: 'tipoNota', filtroLiberacao: 'liberacao',
                filtroPeriodo: 'periodo', filtroDataIni: 'dataIni', filtroDataFim: 'dataFim', filtroNotaMin: 'notaMin', filtroNotaMax: 'notaMax'
            };
            Object.entries(mapaIds).forEach(([id, campo]) => {
                const el = document.getElementById(id);
                if (el) el.classList.toggle('rf-ativo', ativos.includes(campo));
            });
        },

        rfChaveStorage() {
            return 'rf-resultados-admin';
        },

        rfSalvar(f) {
            try { sessionStorage.setItem(this.rfChaveStorage(), JSON.stringify(f)); } catch (e) { /* sem storage */ }
        },

        rfCarregarSalvos() {
            try { return JSON.parse(sessionStorage.getItem(this.rfChaveStorage()) || 'null'); } catch (e) { return null; }
        },

        rfEscreverFiltros(f) {
            const ids = {
                busca: 'searchResultados', professor: 'filtroProfessor', turma: 'filtroTurma', prova: 'filtroProva',
                disciplina: 'filtroDisciplina', status: 'filtroStatusAdmin', tipoNota: 'filtroTipoNota',
                liberacao: 'filtroLiberacao', periodo: 'filtroPeriodo', dataIni: 'filtroDataIni', dataFim: 'filtroDataFim',
                notaMin: 'filtroNotaMin', notaMax: 'filtroNotaMax', ordenacao: 'filtroOrdenacao'
            };
            Object.entries(ids).forEach(([campo, id]) => {
                const el = document.getElementById(id);
                if (!el) return;
                const padrao = campo === 'status' || campo === 'periodo' ? 'todos' : campo === 'ordenacao' ? 'data_desc' : '';
                el.value = f && f[campo] !== undefined ? f[campo] : padrao;
                if (el.tagName === 'SELECT' && el.selectedIndex === -1) el.value = padrao;
            });
        },

        rfAbrirMais(abrir) {
            const painel = document.getElementById('rfMais');
            const btn = document.getElementById('rfBtnMais');
            if (!painel || !btn) return;
            painel.hidden = !abrir;
            btn.setAttribute('aria-expanded', String(abrir));
            btn.querySelector('i').className = abrir ? 'fas fa-minus' : 'fas fa-plus';
            btn.querySelector('span').textContent = abrir ? 'Menos filtros' : 'Mais filtros';
        },

        // Liga os eventos dos filtros (chamado depois de desenhar a tela)
        rfBind() {
            const card = document.querySelector('.rf-card');
            if (!card || card.__rfLigado) return;
            card.__rfLigado = true;

            let timer = null;
            card.addEventListener('input', (e) => {
                if (!e.target.matches('#searchResultados, #filtroNotaMin, #filtroNotaMax')) return;
                clearTimeout(timer);
                timer = setTimeout(() => this.filtrarTabelaResultados(), 250);
            });
            card.addEventListener('change', (e) => {
                if (!e.target.matches('select, input[type="date"], input[type="number"]')) return;
                // escolher datas exatas substitui o período rápido (e vice-versa)
                if (e.target.matches('#filtroDataIni, #filtroDataFim') && e.target.value) {
                    const p = document.getElementById('filtroPeriodo'); if (p) p.value = 'todos';
                }
                if (e.target.id === 'filtroPeriodo' && e.target.value !== 'todos') {
                    ['filtroDataIni', 'filtroDataFim'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
                }
                // trocou o professor: turma/prova que não são dele deixam de valer
                if (e.target.id === 'filtroProfessor') {
                    const f = this.rfLerFiltros();
                    ['turma', 'prova'].forEach(campo => {
                        if (!f[campo]) return;
                        const ok = (this.resultadosCompletos || []).some(r => this.rfChaves(r)[campo] === f[campo] && this.rfPassa(r, f, campo));
                        if (!ok) document.getElementById(campo === 'turma' ? 'filtroTurma' : 'filtroProva').value = '';
                    });
                }
                this.filtrarTabelaResultados();
            });
            card.addEventListener('click', (e) => {
                const chip = e.target.closest('[data-rf-limpar]');
                if (chip) {
                    const f = this.rfLerFiltros();
                    const campo = chip.getAttribute('data-rf-limpar');
                    f[campo] = campo === 'status' || campo === 'periodo' ? 'todos' : '';
                    this.rfAtualizarOpcoes(f);
                    this.rfEscreverFiltros(f);
                    this.filtrarTabelaResultados();
                    return;
                }
                if (e.target.closest('#rfBtnMais')) {
                    this.rfAbrirMais(document.getElementById('rfMais').hidden);
                    return;
                }
                if (e.target.closest('#rfBtnLimpar')) this.limparFiltrosAdmin();
            });

            // restaura os filtros da última visita (nesta aba)
            const salvos = this.rfCarregarSalvos();
            if (salvos) {
                this.rfAtualizarOpcoes(salvos);
                this.rfEscreverFiltros(salvos);
                const avancados = ['disciplina', 'tipoNota', 'liberacao', 'dataIni', 'dataFim', 'notaMin', 'notaMax'];
                if (avancados.some(c => salvos[c])) this.rfAbrirMais(true);
            }
        },

        configurarEventosResultados() {
            this.rfBind();
        },

        // ============ FILTRAR TABELA DE RESULTADOS (TODOS OS FILTROS) ============
        filtrarTabelaResultados() {
            if (!this.resultadosCompletos) return;
            this.rfAplicarEnriquecimento(this.resultadosCompletos);

            const f = this.rfLerFiltros();
            this.rfSalvar(f);

            const filtrados = this.resultadosCompletos.filter(r => this.rfPassa(r, f));
            this.resultadosFiltrados = this.rfOrdenar(filtrados, f.ordenacao);
            // cards mostram os números dos filtros atuais, sem o status (para não zerarem os outros cards)
            this.resultadosBaseCards = this.resultadosCompletos.filter(r => this.rfPassa(r, f, 'status'));

            this.rfAtualizarOpcoes(f);
            this.rfRenderChips(f);

            this.paginaAtual = 1;
            this.atualizarTabelaPaginada();
            if (typeof this.atualizarContadoresCards === 'function') this.atualizarContadoresCards();
        },

        ordenarResultados() {
            this.filtrarTabelaResultados();
        },

        filtrarPorStatus(status) {
            this.filtrarPorStatusAdmin(status);
        },

        filtrarPorStatusAdmin(status) {
            const select = document.getElementById('filtroStatusAdmin');
            if (select) {
                select.value = status;
                this.filtrarTabelaResultados();
                const tabela = document.querySelector('.table-container');
                if (tabela && window.matchMedia('(max-width: 768px)').matches) tabela.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        },

        limparFiltros() {
            this.limparFiltrosAdmin();
        },

        limparFiltrosAdmin() {
            const f = { status: 'todos', periodo: 'todos', ordenacao: 'data_desc' };
            this.rfAtualizarOpcoes(f);
            this.rfEscreverFiltros(f);
            this.filtrarTabelaResultados();
        },

        // ============ CARDS (respeitam os filtros, exceto o de status) ============
        atualizarContadoresCards() {
            if (!this.resultadosCompletos) return;
            const resultados = this.resultadosBaseCards || this.resultadosCompletos;

            const cont = { aprovado: 0, reprovado: 0, pendente: 0, cancelado: 0 };
            resultados.forEach(r => { cont[this.rfStatusDe(r)]++; });

            const statsNumbers = document.querySelectorAll('.stat-number');
            if (statsNumbers.length >= 4) {
                statsNumbers[0].textContent = resultados.length;
                statsNumbers[1].textContent = cont.aprovado;
                statsNumbers[2].textContent = cont.reprovado;
                statsNumbers[3].textContent = cont.pendente;
                if (statsNumbers[4]) statsNumbers[4].textContent = cont.cancelado;
            }

            const validas = resultados.filter(r => ['aprovado', 'reprovado'].includes(this.rfStatusDe(r))).map(r => Number(r.nota));
            const mediaGeral = validas.length ? (validas.reduce((a, b) => a + b, 0) / validas.length).toFixed(2) : '0.00';
            const taxaAprovacao = validas.length ? Math.round((cont.aprovado / validas.length) * 100) : 0;

            const mediaElement = document.querySelector('.stat-card.danger .stat-details span:last-child');
            if (mediaElement) mediaElement.innerHTML = `<i class="fas fa-chart-line"></i> Média: ${mediaGeral}`;
            const taxaElement = document.querySelector('.stat-card.success .stat-details span:last-child');
            if (taxaElement) taxaElement.innerHTML = `<i class="fas fa-percent"></i> ${taxaAprovacao}%`;

            const totalAlunos = new Set(resultados.map(r => r.alunoId)).size;
            const totalProvas = new Set(resultados.map(r => this.rfId(r.provaId))).size;
            const alunosElement = document.querySelector('.stat-card.primary .stat-details span:first-child');
            const provasElement = document.querySelector('.stat-card.primary .stat-details span:last-child');
            if (alunosElement) alunosElement.innerHTML = `<i class="fas fa-users"></i> ${totalAlunos} alunos`;
            if (provasElement) provasElement.innerHTML = `<i class="fas fa-tasks"></i> ${totalProvas} provas`;
        },


        renderSemResultados() {
            return `
                <div class="empty-state" style="text-align: center; padding: 80px; background: white; border-radius: 16px;">
                    <i class="fas fa-chart-line" style="font-size: 64px; color: #dee2e6; margin-bottom: 20px;"></i>
                    <h2 style="color: #495057; margin-bottom: 10px;">Nenhum resultado encontrado</h2>
                    <p style="color: #6c757d; margin-bottom: 25px;">Ainda não há resultados de provas no sistema.</p>
                    <button class="btn-primary" onclick="admin.loadResultados()" style="background: #0d6efd; color: white; border: none; padding: 12px 30px; border-radius: 8px; cursor: pointer; font-size: 14px;">
                        <i class="fas fa-sync-alt"></i> Atualizar
                    </button>
                </div>
            `;
        },

        // ============================================================================
        // 📝 ABRIR MODAL PARA CORRIGIR DISCURSIVAS
        // GET /api/admin/resultados/:provaId/aluno/:alunoId/discursivas
        // ============================================================================
        async abrirModalCorrigirDiscursivas(provaId, alunoId, alunoNome) {
            try {
                console.log('📝 Abrindo modal de discursivas:', { provaId, alunoId, alunoNome });

                const token = localStorage.getItem('auth_token');
                if (!token) {
                    this.showToast('❌ Sessão expirada. Faça login novamente.', 'error');
                    return;
                }

                this.showToast('🔄 Carregando discursivas...', 'info');

                const response = await fetch(
                    `/api/admin/resultados/${provaId}/aluno/${alunoId}/discursivas`,
                    {
                        method: 'GET',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Accept': 'application/json'
                        }
                    }
                );

                // 🔥 Detectar se voltou HTML (rota não existe) em vez de JSON
                const contentType = response.headers.get('content-type') || '';
                if (!contentType.includes('application/json')) {
                    const txt = await response.text();
                    console.error('❌ Resposta não-JSON (rota não existe?):', txt.substring(0, 300));
                    throw new Error(
                        `Rota de API não encontrada (${response.status}). ` +
                        `Verifique se /api/admin/resultados/${provaId}/aluno/${alunoId}/discursivas está implementada no backend.`
                    );
                }

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(data.error || `Erro ${response.status}: ${response.statusText}`);
                }

                // Sem discursivas?
                if (!Array.isArray(data.discursivas) || data.discursivas.length === 0) {
                    this.showToast('ℹ️ Esta prova não possui questões discursivas', 'info');
                    return;
                }

                // Guarda o resultadoId para usar no PUT de salvar
                this._resultadoDiscursivasId = data.resultadoId;

                // Renderiza o modal
                this.renderModalCorrigirDiscursivas(data);

            } catch (error) {
                console.error('❌ Erro ao abrir modal de discursivas:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        },

        // ============================================================================
        // 🎨 RENDERIZAR MODAL DE CORREÇÃO DE DISCURSIVAS
        // Espera o objeto retornado por GET /api/admin/resultados/:provaId/aluno/:alunoId/discursivas
        // ============================================================================
        renderModalCorrigirDiscursivas(data) {
            const modalBody = document.getElementById('modalBody');
            const modalTitle = document.getElementById('modalTitle');
            const modalSaveBtn = document.getElementById('modalSaveBtn');

            if (!modalBody || !modalTitle) {
                this.showToast('❌ Modal não encontrado na página', 'error');
                return;
            }

            const esc = (s) => String(s ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');

            const discursivas = data.discursivas || [];
            const totalDisc = discursivas.length;
            const pendentes = data.pendentes ?? discursivas.filter(d => d.temResposta && !d.corrigida).length;

            const cardDiscursiva = (d) => {
                const corrigida = d.corrigida === true;
                const temResposta = d.temResposta === true;
                const respostaTexto = d.respostaTexto || '';

                let statusBadge = '';
                if (!temResposta) {
                    statusBadge = `<span style="background:#f3f4f6;color:#6b7280;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                        <i class="fas fa-minus-circle"></i> Sem resposta
                    </span>`;
                } else if (corrigida) {
                    statusBadge = `<span style="background:#d1fae5;color:#065f46;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                        <i class="fas fa-check-circle"></i> Corrigida
                    </span>`;
                } else {
                    statusBadge = `<span style="background:#fef3c7;color:#92400e;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                        <i class="fas fa-clock"></i> Pendente
                    </span>`;
                }

                return `
                    <div style="background:#fffbeb;padding:16px;border-radius:10px;margin-bottom:14px;border-left:4px solid #f59e0b;">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
                            <strong style="color:#1f2937;font-size:15px;">Q${d.questaoNumero}</strong>
                            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                                ${statusBadge}
                                <span style="background:#e0e7ff;color:#1e3a8a;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:600;">
                                    Vale ${d.pontuacaoMaxima} pts
                                </span>
                            </div>
                        </div>

                        <div style="margin:6px 0 12px;font-size:14px;color:#374151;line-height:1.5;font-weight:500;">
                            ${this.rdHtmlRico(d.pergunta)}
                        </div>

                        <div style="font-size:12px;font-weight:600;color:#6b7280;margin-bottom:6px;">
                            <i class="fas fa-user-edit"></i> Resposta do aluno:
                        </div>
                        <div style="background:${temResposta ? 'white' : '#f9fafb'};
                                    padding:12px 14px;border-radius:8px;
                                    border:1px solid ${temResposta ? '#e5e7eb' : '#d1d5db'};
                                    min-height:60px;font-size:13px;
                                    color:${temResposta ? '#1f2937' : '#9ca3af'};
                                    line-height:1.6;white-space:pre-wrap;word-break:break-word;
                                    ${!temResposta ? 'font-style:italic;' : ''}">
                            ${temResposta ? esc(respostaTexto) : '⚠️ Não respondida'}
                        </div>

                        ${d.respostaEsperada ? `
                            <details style="margin-top:12px;">
                                <summary style="cursor:pointer;color:#1e3a8a;font-weight:600;font-size:12px;padding:6px 0;user-select:none;">
                                    <i class="fas fa-check-double"></i> Ver gabarito esperado
                                </summary>
                                <div style="margin-top:8px;padding:12px;background:#eff6ff;border-radius:8px;border:1px solid #bfdbfe;font-size:13px;color:#1e3a8a;line-height:1.6;">
                                    ${this.rdHtmlRico(d.respostaEsperada)}
                                </div>
                            </details>
                        ` : ''}

                        ${Array.isArray(d.palavrasChave) && d.palavrasChave.length > 0 ? `
                            <div style="margin-top:10px;">
                                <span style="font-size:11px;font-weight:600;color:#6b7280;">Palavras-chave:</span>
                                <div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:4px;">
                                    ${d.palavrasChave.map(p => `
                                        <span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:500;">
                                            ${esc(p)}
                                        </span>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        <div style="margin-top:14px;padding-top:14px;border-top:1px dashed #fcd34d;display:grid;grid-template-columns:140px 1fr;gap:12px;align-items:start;">
                            <div>
                                <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:6px;">
                                    <i class="fas fa-star" style="color:#f59e0b;"></i> Nota (0-${d.pontuacaoMaxima})
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    max="${d.pontuacaoMaxima}"
                                    step="0.1"
                                    value="${corrigida && d.pontuacaoObtida !== null && d.pontuacaoObtida !== undefined ? d.pontuacaoObtida : ''}"
                                    data-questao-index="${d.questaoIndex}"
                                    data-max="${d.pontuacaoMaxima}"
                                    placeholder="0.0"
                                    ${!temResposta ? 'disabled title="Aluno não respondeu"' : ''}
                                    style="width:100%;padding:10px 12px;border:2px solid #f59e0b;border-radius:8px;font-size:15px;font-weight:600;color:#92400e;text-align:center;background:white;${!temResposta ? 'opacity:0.5;cursor:not-allowed;' : ''}"
                                >
                            </div>
                            <div>
                                <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:6px;">
                                    <i class="fas fa-comment-alt" style="color:#3b82f6;"></i> Observação (opcional)
                                </label>
                                <textarea
                                    rows="2"
                                    data-observacao-index="${d.questaoIndex}"
                                    placeholder="Feedback para o aluno..."
                                    ${!temResposta ? 'disabled' : ''}
                                    style="width:100%;padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;color:#1f2937;background:white;resize:vertical;${!temResposta ? 'opacity:0.5;cursor:not-allowed;' : ''}"
                                >${esc(d.observacaoProfessor || '')}</textarea>
                            </div>
                        </div>
                    </div>
                `;
            };

            modalBody.innerHTML = `
                <div style="padding:20px;max-height:75vh;overflow-y:auto;">
                    <div style="text-align:center;margin-bottom:20px;">
                        <div style="width:70px;height:70px;background:#fef3c7;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;border:3px solid #f59e0b;">
                            <i class="fas fa-pen-fancy" style="font-size:28px;color:#f59e0b;"></i>
                        </div>
                        <h2 style="margin:0;color:#1f2937;font-size:22px;">Corrigir Discursivas</h2>
                        <p style="color:#6b7280;margin:6px 0 0 0;font-size:14px;">
                            ${esc(data.provaTitulo || 'Prova')}
                        </p>
                    </div>

                    <div style="background:#f8fafc;border-radius:12px;padding:16px;margin-bottom:20px;border:1px solid #e5e7eb;">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:13px;">
                            <div>
                                <div style="font-size:11px;color:#6b7280;margin-bottom:3px;">Aluno</div>
                                <div style="font-weight:600;color:#1f2937;">${esc(data.alunoNome || 'Aluno')}</div>
                            </div>
                            <div>
                                <div style="font-size:11px;color:#6b7280;margin-bottom:3px;">Matrícula</div>
                                <div style="font-weight:600;color:#1f2937;">${esc(data.alunoMatricula || '—')}</div>
                            </div>
                            <div>
                                <div style="font-size:11px;color:#6b7280;margin-bottom:3px;">Turma</div>
                                <div style="font-weight:600;color:#1f2937;">${esc(data.alunoTurma || '—')}</div>
                            </div>
                            <div>
                                <div style="font-size:11px;color:#6b7280;margin-bottom:3px;">Discursivas</div>
                                <div style="font-weight:600;color:#1f2937;">
                                    ${totalDisc} total · <span style="color:${pendentes > 0 ? '#f59e0b' : '#10b981'};">${pendentes} pendente(s)</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    ${pendentes > 0 ? `
                        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:12px 14px;margin-bottom:18px;display:flex;gap:10px;align-items:flex-start;">
                            <i class="fas fa-info-circle" style="color:#3b82f6;font-size:16px;margin-top:2px;"></i>
                            <div style="font-size:13px;color:#1e40af;">
                                Preencha as notas e clique em <strong>Salvar Correções</strong>. Deixe em branco para manter como pendente.
                            </div>
                        </div>
                    ` : `
                        <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:12px 14px;margin-bottom:18px;display:flex;gap:10px;align-items:flex-start;">
                            <i class="fas fa-check-circle" style="color:#10b981;font-size:16px;margin-top:2px;"></i>
                            <div style="font-size:13px;color:#065f46;">
                                Todas as discursivas já foram corrigidas. Você pode revisar e ajustar as notas abaixo.
                            </div>
                        </div>
                    `}

                    ${discursivas.map(cardDiscursiva).join('')}
                </div>
            `;

            modalTitle.innerHTML = '<i class="fas fa-pen-fancy" style="color:#f59e0b;"></i> Corrigir Discursivas';

            // Configurar botão Salvar
            if (modalSaveBtn) {
                modalSaveBtn.style.display = 'inline-flex';
                modalSaveBtn.innerHTML = '<i class="fas fa-save"></i> Salvar Correções';
                modalSaveBtn.style.background = '#f59e0b';
                modalSaveBtn.style.color = 'white';

                // Remover listeners antigos clonando
                const newBtn = modalSaveBtn.cloneNode(true);
                modalSaveBtn.parentNode.replaceChild(newBtn, modalSaveBtn);

                newBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    this.salvarCorrecoesDiscursivas();
                });
            }

            // Configurar fechamento do modal
            if (typeof this.configurarFechamentoModal === 'function') {
                this.configurarFechamentoModal();
            }

            // Abrir o modal
            if (typeof this.openModal === 'function') {
                this.openModal();
            } else {
                const modal = document.getElementById('modal');
                if (modal) modal.style.display = 'flex';
            }
        },

        // ============================================================================
        // 💾 SALVAR CORREÇÕES DAS DISCURSIVAS (EM LOTE)
        // PUT /api/admin/resultados/:resultadoId/discursivas
        // ============================================================================
        async salvarCorrecoesDiscursivas() {
            try {
                const resultadoId = this._resultadoDiscursivasId;
                if (!resultadoId) {
                    this.showToast('❌ Nenhum resultado carregado para corrigir', 'error');
                    return;
                }

                // Coletar todas as correções do modal (inputs com data-questao-index)
                const inputs = document.querySelectorAll('#modalBody [data-questao-index]');
                if (inputs.length === 0) {
                    this.showToast('❌ Nenhuma questão encontrada no modal', 'error');
                    return;
                }

                const correcoes = [];
                let temErroValidacao = false;

                inputs.forEach(input => {
                    const questaoIndex = Number(input.dataset.questaoIndex);
                    const max = Number(input.dataset.max) || 10;
                    const valorRaw = input.value;

                    // Campo vazio → não corrigir (mantém pendente)
                    if (valorRaw === '' || valorRaw === null || valorRaw === undefined) {
                        return;
                    }

                    const nota = Number(valorRaw);
                    if (isNaN(nota)) {
                        this.showToast(`❌ Nota inválida na questão Q${questaoIndex + 1}`, 'error');
                        temErroValidacao = true;
                        return;
                    }
                    if (nota < 0 || nota > max) {
                        this.showToast(`❌ Nota da Q${questaoIndex + 1} deve estar entre 0 e ${max}`, 'error');
                        temErroValidacao = true;
                        return;
                    }

                    // Observação (textarea opcional ao lado)
                    const obsEl = document.querySelector(
                        `#modalBody [data-observacao-index="${questaoIndex}"]`
                    );

                    correcoes.push({
                        questaoIndex,
                        nota,
                        observacao: obsEl ? obsEl.value.trim() : ''
                    });
                });

                if (temErroValidacao) return;

                if (correcoes.length === 0) {
                    this.showToast('⚠️ Preencha ao menos uma nota antes de salvar', 'warning');
                    return;
                }

                const token = localStorage.getItem('auth_token');
                if (!token) {
                    this.showToast('❌ Sessão expirada. Faça login novamente.', 'error');
                    return;
                }

                this.showToast(`💾 Salvando ${correcoes.length} correção(ões)...`, 'info');

                const response = await fetch(
                    `/api/admin/resultados/${resultadoId}/discursivas`,
                    {
                        method: 'PUT',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json',
                            'Accept': 'application/json'
                        },
                        body: JSON.stringify({ correcoes })
                    }
                );

                // Detectar HTML (rota não existe)
                const contentType = response.headers.get('content-type') || '';
                if (!contentType.includes('application/json')) {
                    const txt = await response.text();
                    console.error('❌ Resposta não-JSON (rota não existe?):', txt.substring(0, 300));
                    throw new Error(
                        `Rota de API não encontrada (${response.status}). ` +
                        `Verifique se PUT /api/admin/resultados/${resultadoId}/discursivas está implementada.`
                    );
                }

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(data.error || `Erro ${response.status}`);
                }

                // Sucesso!
                this.showToast(
                    `✅ Correções salvas! Nota final: ${Number(data.notaFinal).toFixed(2)}`,
                    'success'
                );

                // Fechar modal (se existir método global)
                if (typeof this.closeModal === 'function') {
                    this.closeModal();
                } else if (typeof admin !== 'undefined' && typeof admin.closeModal === 'function') {
                    admin.closeModal();
                }

                // Recarregar a tabela de resultados
                try {
                    if (typeof this.loadResultados === 'function') {
                        await this.loadResultados();
                    } else if (typeof admin !== 'undefined' && typeof admin.loadResultados === 'function') {
                        await admin.loadResultados();
                    }
                } catch (reloadErr) {
                    console.warn('⚠️ Erro ao recarregar resultados:', reloadErr.message);
                }

                // Se a tabela da prova estiver aberta, recarrega também
                try {
                    if (typeof this.loadResultadosProva === 'function') {
                        await this.loadResultadosProva();
                    }
                } catch (_) { /* silencioso */ }

            } catch (error) {
                console.error('❌ Erro ao salvar correções das discursivas:', error);
                this.showToast('❌ ' + error.message, 'error');
            }
        },

        renderErro(error) {
            return `
                <div class="error-container" style="text-align: center; padding: 80px; background: white; border-radius: 16px;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 64px; color: #dc3545; margin-bottom: 20px;"></i>
                    <h2 style="color: #721c24; margin-bottom: 10px;">Erro ao carregar resultados</h2>
                    <p style="color: #6c757d; margin-bottom: 25px;">${error.message}</p>
                    <button class="btn-primary" onclick="admin.loadResultados()" style="background: #0d6efd; color: white; border: none; padding: 12px 30px; border-radius: 8px; cursor: pointer; font-size: 14px;">
                        <i class="fas fa-sync-alt"></i> Tentar novamente
                    </button>
                </div>
            `;
        }
    };
        // ========== ANEXAR AO ADMIN ==========
    (function anexarAoAdmin() {
        function tentarAnexar() {
            if (typeof window.admin !== 'undefined' && window.admin !== null) {
                Object.assign(window.admin, ResultadosAdminModule);
                console.log('✅ BackupAdmin anexado ao admin. loadBackups:', typeof window.admin.loadBackups);
                return true;
            }
            return false;
        }
        if (tentarAnexar()) return;
        let tentativas = 0;
        const interval = setInterval(() => {
            tentativas++;
            if (tentarAnexar() || tentativas > 20) clearInterval(interval);
        }, 100);
    })();

})();