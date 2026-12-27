// frontend/js/gestao-geral/atrasos-detalhe.js (extraído de gestao-geral.js)

// ============================================
// 👁️ VER ATRASO (COM ASSINATURAS)
// ============================================
// ============================================
// 👁️ VER ATRASO (COM ASSINATURAS)
// ============================================
async function verAtraso(atrasoId) {
    if (!atrasoId) return;
    
    try {
        const response = await fetch(`/api/gestao-geral/atraso/${atrasoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atraso) {
            notificar('Erro ao carregar atraso');
            return;
        }
        
        const a = data.atraso;
        const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
        
        const oldModal = safeGet('modalVerAtraso');
        if (oldModal) oldModal.remove();
        
        let assinaturasHTML = '';

        // Assinatura do Responsável
        if (a.temAssinatura && a.assinaturaBase64) {
            const nomeAssinante = a.assinadaPorNome || a.responsavelNome || 'Responsável';
            assinaturasHTML += `
                <div class="mb-3">
                    <strong><i class="fas fa-signature"></i> Assinatura do Responsável:</strong>
                    <div style="background: #f0fdf4; border: 2px solid #10b981; border-radius: 10px; padding: 10px; margin-top: 6px;">
                        <img src="${a.assinaturaBase64}" style="max-width: 100%; max-height: 120px;" alt="Assinatura do Responsável">
                        <p style="margin: 6px 0 0; font-size: 12px; color: #065f46;">Assinado por: <strong>${escapeHTML(nomeAssinante)}</strong></p>
                        ${a.assinadaEm ? `<p style="margin: 2px 0 0; font-size: 11px; color: #065f46;">Em: ${new Date(a.assinadaEm).toLocaleString('pt-BR')}</p>` : ''}
                    </div>
                </div>`;
        } else if (a.precisaAssinatura) {
            assinaturasHTML += `
                <div class="mb-3">
                    <strong><i class="fas fa-signature"></i> Assinatura do Responsável:</strong>
                    <div style="background: #fef3c7; border: 2px dashed #f59e0b; border-radius: 10px; padding: 10px; margin-top: 6px; color: #92400e;">
                        <i class="fas fa-clock"></i> Aguardando assinatura...
                    </div>
                </div>`;
        }

        // Assinatura do Aluno
        if (a.temAssinaturaAluno && a.assinaturaAlunoBase64) {
            assinaturasHTML += `
                <div class="mb-3">
                    <strong><i class="fas fa-user-graduate"></i> Assinatura do Aluno:</strong>
                    <div style="background: #f0fdf4; border: 2px solid #10b981; border-radius: 10px; padding: 10px; margin-top: 6px;">
                        <img src="${a.assinaturaAlunoBase64}" style="max-width: 100%; max-height: 120px;" alt="Assinatura do Aluno">
                        ${a.assinadaPorNomeAluno ? `<p style="margin: 6px 0 0; font-size: 12px; color: #065f46;">Assinado por: <strong>${escapeHTML(a.assinadaPorNomeAluno)}</strong></p>` : ''}
                        ${a.assinadaEmAluno ? `<p style="margin: 2px 0 0; font-size: 11px; color: #065f46;">Em: ${new Date(a.assinadaEmAluno).toLocaleString('pt-BR')}</p>` : ''}
                    </div>
                </div>`;
        } else if (a.precisaAssinaturaAluno) {
            assinaturasHTML += `
                <div class="mb-3">
                    <strong><i class="fas fa-user-graduate"></i> Assinatura do Aluno:</strong>
                    <div style="background: #fef3c7; border: 2px dashed #f59e0b; border-radius: 10px; padding: 10px; margin-top: 6px; color: #92400e;">
                        <i class="fas fa-clock"></i> Aguardando assinatura...
                    </div>
                </div>`;
        }
        
        // 🆕 BLOCO DO RESPONSÁVEL (se preenchido)
        const temDadosResponsavel = a.responsavelNome || a.responsavelCPF || a.responsavelTelefone;
        const blocoResponsavelHTML = temDadosResponsavel ? `
            <div class="mb-3">
                <strong><i class="fas fa-user-shield"></i> Dados do Responsável:</strong>
                <div class="p-3 bg-white rounded mt-2" style="border: 1px solid #e2e8f0;">
                    <div class="row">
                        <div class="col-md-6 mb-2 mb-md-0">
                            <span class="text-muted" style="font-size: 12px;">Nome</span><br>
                            <strong style="font-size: 14px;">${escapeHTML(a.responsavelNome || 'Não informado')}</strong>
                        </div>
                        <div class="col-md-3 mb-2 mb-md-0">
                            <span class="text-muted" style="font-size: 12px;">CPF</span><br>
                            <strong style="font-size: 14px;">${escapeHTML(a.responsavelCPF || '-')}</strong>
                        </div>
                        <div class="col-md-3">
                            <span class="text-muted" style="font-size: 12px;">Telefone</span><br>
                            <strong style="font-size: 14px;">${escapeHTML(a.responsavelTelefone || '-')}</strong>
                        </div>
                    </div>
                </div>
            </div>
        ` : '';
        
        // 🆕 Badges de todos os motivos
        const badgesMotivos = motivosArr.map(m => {
            const labels = {
                'onibus': 'Ônibus',
                'transito': 'Trânsito',
                'problemas_pessoais': 'Problemas Pessoais',
                'fardamento': 'Fardamento',
                'outros': 'Outros'
            };
            return `<span class="badge" style="background: #1e3c72; font-size: 12px; margin-right: 4px; margin-bottom: 4px; padding: 6px 10px;">
                ${escapeHTML(labels[m] || m)}
            </span>`;
        }).join('');
        
        const modalHtml = `
            <div class="modal fade" id="modalVerAtraso" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #1e3c72, #2a5298); color: white;">
                            <h5 class="modal-title">
                                <i class="fas fa-eye"></i> Detalhes do Atraso
                            </h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px; background: #eef2ff; border-radius: 10px; margin-bottom: 16px;">
                                <img src="${gerarAvatarSVG(a.alunoNome)}" 
                                     style="width: 50px; height: 50px; border-radius: 50%;" alt="">
                                <div style="flex: 1;">
                                    <h5 style="margin: 0; color: #1e3c72;">${escapeHTML(a.alunoNome)}</h5>
                                    <small style="color: #6b7280;">
                                        <i class="fas fa-id-card"></i> ${escapeHTML(a.alunoMatricula || '-')} • 
                                        <i class="fas fa-graduation-cap"></i> ${escapeHTML(a.alunoTurma || '-')}
                                    </small>
                                </div>
                            </div>
                            
                            <div class="mb-3">
                                <strong><i class="fas fa-clock"></i> Data/Hora:</strong>
                                <p class="mb-0">${a.dataHoraFormatada || new Date(a.dataHora).toLocaleString('pt-BR')}</p>
                            </div>
                            
                            <div class="mb-3">
                                <strong><i class="fas fa-tags"></i> Motivo(s):</strong>
                                <div class="mt-2">${badgesMotivos}</div>
                            </div>
                            
                            <div class="mb-3">
                                <strong><i class="fas fa-align-left"></i> Descrição:</strong>
                                <p class="mb-0" style="background: #f9fafb; padding: 10px; border-radius: 8px;">
                                    ${escapeHTML(a.descricao || '-')}
                                </p>
                            </div>
                            
                            ${a.observacoes ? `
                                <div class="mb-3">
                                    <strong><i class="fas fa-comment"></i> Observações:</strong>
                                    <p class="mb-0" style="background: #f9fafb; padding: 10px; border-radius: 8px;">
                                        ${escapeHTML(a.observacoes)}
                                    </p>
                                </div>
                            ` : ''}
                            
                            ${blocoResponsavelHTML}
                            
                            ${assinaturasHTML}
                            
                            <div class="mb-3">
                                <strong><i class="fas fa-user-tie"></i> Registrado por (Gestão):</strong>
                                <p class="mb-0">${escapeHTML(a.registradoPor || '-')}</p>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Fechar
                            </button>
                            <button type="button" class="btn btn-success" onclick="imprimirAtraso('${a.id}')">
                                <i class="fas fa-print"></i> Imprimir
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalVerAtraso')).show();
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao carregar detalhes');
    }
}

// ============================================
// ✏️ EDITAR ATRASO
// ============================================
async function editarAtraso(atrasoId) {
    if (!atrasoId) return;
    
    try {
        const response = await fetch(`/api/gestao-geral/atraso/${atrasoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atraso) {
            notificar('Erro ao carregar atraso');
            return;
        }
        
        const a = data.atraso;
        const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
        
        const oldModal = safeGet('modalEditarAtraso');
        if (oldModal) oldModal.remove();
        
        // 🆕 Cards de motivos multi-seleção (todos os disponíveis)
        const todosMotivos = [
            { valor: 'onibus', label: 'Ônibus', icone: 'fa-bus' },
            { valor: 'transito', label: 'Trânsito', icone: 'fa-car' },
            { valor: 'problemas_pessoais', label: 'Problemas Pessoais', icone: 'fa-user-injured' },
            { valor: 'fardamento', label: 'Fardamento', icone: 'fa-tshirt' },
            { valor: 'outros', label: 'Outros', icone: 'fa-ellipsis-h' }
        ];
        
        const cardsMotivos = todosMotivos.map(m => {
            const selecionado = motivosArr.includes(m.valor);
            return `
                <div class="tipo-card ${selecionado ? 'selected' : ''}" 
                     data-tipo="${m.valor}" 
                     onclick="toggleMotivoEdicao('${m.valor}')">
                    <i class="fas ${m.icone}"></i>
                    <span>${m.label}</span>
                </div>
            `;
        }).join('');
        
        const motivoOutrosVal = a.detalhes?.motivoOutros || '';
        const temOutros = motivosArr.includes('outros');
        
        const modalHtml = `
            <div class="modal fade" id="modalEditarAtraso" tabindex="-1">
                <div class="modal-dialog modal-lg modal-dialog-scrollable">
                    <div class="modal-content">
                        <div class="modal-header" style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white;">
                            <h5 class="modal-title">
                                <i class="fas fa-edit"></i> Editar Atraso
                            </h5>
                            <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <input type="hidden" id="editAtrasoId" value="${a.id}">
                            <input type="hidden" id="editAtrasoMotivos" value="${motivosArr.join(',')}">
                            
                            <div class="mb-3">
                                <label class="form-label">Aluno</label>
                                <input type="text" class="form-control" value="${escapeHTML(a.alunoNome || '')}" disabled>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Motivo(s) <span class="text-danger">*</span></label>
                                <small class="text-muted d-block mb-2">
                                    <i class="fas fa-info-circle"></i> Você pode marcar mais de um motivo.
                                </small>
                                <div class="tipos-tarefa-grid" id="editMotivosGrid">
                                    ${cardsMotivos}
                                </div>
                            </div>
                            
                            <div class="mb-3" id="editAtrasoCampoOutros" style="display: ${temOutros ? 'block' : 'none'};">
                                <label class="form-label">Especifique o Motivo "Outros"</label>
                                <input type="text" id="editAtrasoMotivoOutros" class="form-control" value="${escapeHTML(motivoOutrosVal)}">
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Data/Hora <span class="text-danger">*</span></label>
                                <input type="datetime-local" 
                                       id="editAtrasoDataHora" 
                                       class="form-control" 
                                       value="${a.dataHora ? new Date(new Date(a.dataHora) - new Date(a.dataHora).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}">
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Descrição <span class="text-danger">*</span></label>
                                <textarea id="editAtrasoDescricao" class="form-control" rows="3">${escapeHTML(a.descricao || '')}</textarea>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Observações</label>
                                <textarea id="editAtrasoObservacoes" class="form-control" rows="2">${escapeHTML(a.observacoes || '')}</textarea>
                            </div>
                            
                            <!-- 🆕 DADOS DO RESPONSÁVEL -->
                            <div class="card mb-3" style="background: #f8fafc; border: 1px solid #e2e8f0;">
                                <div class="card-body">
                                    <h6 style="margin-bottom: 15px; color: #1e3c72;">
                                        <i class="fas fa-user-shield"></i> Dados do Responsável <small class="text-muted">(opcional)</small>
                                    </h6>
                                    <div class="row">
                                        <div class="col-md-6 mb-3">
                                            <label class="form-label">Nome do Responsável</label>
                                            <input type="text" id="editAtrasoResponsavelNome" class="form-control" value="${escapeHTML(a.responsavelNome || '')}" placeholder="Nome completo do responsável">
                                        </div>
                                        <div class="col-md-3 mb-3">
                                            <label class="form-label">CPF</label>
                                            <input type="text" id="editAtrasoResponsavelCPF" class="form-control" value="${escapeHTML(a.responsavelCPF || '')}" maxlength="14" oninput="formatarCPF(this)" placeholder="000.000.000-00">
                                        </div>
                                        <div class="col-md-3 mb-3">
                                            <label class="form-label">Telefone</label>
                                            <input type="text" id="editAtrasoResponsavelTelefone" class="form-control" value="${escapeHTML(a.responsavelTelefone || '')}" maxlength="15" oninput="formatarTelefone(this)" placeholder="(00) 00000-0000">
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                                <i class="fas fa-times"></i> Cancelar
                            </button>
                            <button type="button" class="btn btn-warning" onclick="salvarEdicaoAtraso()">
                                <i class="fas fa-save"></i> Salvar Alterações
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        new bootstrap.Modal(safeGet('modalEditarAtraso')).show();
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao carregar para edição');
    }
}

// 🆕 Toggle de motivo na edição
function toggleMotivoEdicao(motivo) {
    if (!motivo) return;
    
    const hidden = safeGet('editAtrasoMotivos');
    if (!hidden) return;
    
    let selecionados = hidden.value ? hidden.value.split(',').filter(Boolean) : [];
    
    const idx = selecionados.indexOf(motivo);
    if (idx >= 0) selecionados.splice(idx, 1);
    else selecionados.push(motivo);
    
    hidden.value = selecionados.join(',');
    
    document.querySelectorAll('#editMotivosGrid .tipo-card').forEach(c => {
        const t = c.getAttribute('data-tipo');
        if (selecionados.includes(t)) c.classList.add('selected');
        else c.classList.remove('selected');
    });
    
    const campoOutros = safeGet('editAtrasoCampoOutros');
    if (campoOutros) {
        campoOutros.style.display = selecionados.includes('outros') ? 'block' : 'none';
    }
}

async function salvarEdicaoAtraso() {
    const atrasoId = safeGet('editAtrasoId')?.value;
    const motivosStr = safeGet('editAtrasoMotivos')?.value || '';
    const motivos = motivosStr.split(',').filter(Boolean);
    const dataHora = safeGet('editAtrasoDataHora')?.value;
    const descricao = (safeGet('editAtrasoDescricao')?.value || '').trim();
    const observacoes = safeGet('editAtrasoObservacoes')?.value || '';
    const motivoOutros = safeGet('editAtrasoMotivoOutros')?.value || '';
    
    // 🆕 Dados do responsável
    const responsavelNome = (safeGet('editAtrasoResponsavelNome')?.value || '').trim();
    const responsavelCPF = (safeGet('editAtrasoResponsavelCPF')?.value || '').trim();
    const responsavelTelefone = (safeGet('editAtrasoResponsavelTelefone')?.value || '').trim();
    
    if (motivos.length === 0) {
        notificar('Selecione pelo menos um motivo', 'error');
        return;
    }
    
    if (!dataHora || !descricao) {
        notificar('Preencha todos os campos obrigatórios', 'error');
        return;
    }
    
    if (motivos.includes('outros') && !motivoOutros.trim()) {
        notificar('Especifique o motivo "Outros"', 'error');
        return;
    }
    
    // 🆕 Valida CPF se preenchido
    if (responsavelCPF) {
        const validacao = validarCPFCliente(responsavelCPF);
        if (!validacao.valido) {
            notificar(`⚠️ CPF inválido!\n\n${validacao.erro}`, 'error', 5000);
            safeGet('editAtrasoResponsavelCPF')?.focus();
            return;
        }
    }
    
    try {
        const response = await fetch(`/api/gestao-geral/atraso/${atrasoId}`, {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json', 
                'Authorization': `Bearer ${token}` 
            },
            body: JSON.stringify({
                motivos,
                motivo: motivos[0],
                dataHora: new Date(dataHora).toISOString(),
                descricao,
                observacoes,
                detalhes: { motivoOutros },
                // 🆕 Dados do responsável
                responsavelNome,
                responsavelCPF,
                responsavelTelefone
            })
        });
        const data = await response.json();
        
        if (data.success) {
            const modal = bootstrap.Modal.getInstance(safeGet('modalEditarAtraso'));
            if (modal) modal.hide();
            
            notificar('✅ Atraso atualizado com sucesso!', 'success');
            carregarAtrasosRecentes();
            carregarDashboardAtrasos();
        } else {
            notificar('❌ ' + (data.error || 'Erro ao salvar'));
        }
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao salvar alterações');
    }
}

// ============================================
// 🖨️ IMPRIMIR ATRASO
// ============================================
async function imprimirAtraso(atrasoId) {
    if (!atrasoId) return;
    
    try {
        const response = await fetch(`/api/gestao-geral/atraso/${atrasoId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (!data.success || !data.atraso) {
            notificar('Erro ao carregar atraso');
            return;
        }
        
        const a = data.atraso;
        
        let qr = '';
        try {
            const qrR = await fetch(`/api/aluno/qrcode/${a.alunoId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (qrR.ok) {
                const qrD = await qrR.json();
                if (qrD.success && qrD.qrCode) qr = qrD.qrCode;
            }
        } catch (e) { console.info('Sem QR'); }
        
        const win = window.open('', '_blank');
        win.document.write(gerarHTMLImpressaoAtraso(a, qr));
        win.document.close();
        win.onload = () => setTimeout(() => win.print(), 500);
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao imprimir');
    }
}

function gerarHTMLImpressaoAtraso(a, qrCodeUrl) {
    const logo = '/uploads/logo-iema.png';
    const carimbo = '/icons/assinatura_gestao.ico';
    const dataGeracao = new Date().toLocaleString('pt-BR');
    
    const entrada = new Date(a.dataHora);
    const dataExt = entrada.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const horaExt = entrada.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    const horarioPrevisto = a.detalhes?.horarioPrevisto || '';
    const horarioChegada = a.detalhes?.horarioChegada || '';
    const mostrarHorarios = horarioPrevisto || horarioChegada;
    
    let horariosHTML = '';
    if (mostrarHorarios) {
        horariosHTML = `
            <div class="info-grid">
                ${horarioPrevisto ? `<div class="info-item"><span class="info-label">Horário Previsto:</span><span class="info-value">${horarioPrevisto}</span></div>` : ''}
                ${horarioChegada ? `<div class="info-item"><span class="info-label">Horário Chegada:</span><span class="info-value">${horarioChegada}</span></div>` : ''}
            </div>`;
    }
    
    // 🆕 Lista de motivos (badges/checkbox)
    const motivosArr = (a.motivos && a.motivos.length > 0) ? a.motivos : [a.motivo];
    const labelsMotivos = {
        'onibus': 'Ônibus',
        'transito': 'Trânsito',
        'problemas_pessoais': 'Problemas Pessoais',
        'fardamento': 'Fardamento',
        'outros': 'Outros'
    };
    const motivosHTML = motivosArr.map(m => `
        <div style="display: inline-block; margin-right: 15px;">
            ☑ <strong>${labelsMotivos[m] || m}</strong>
        </div>
    `).join('');
    
    const motivoOutrosTexto = a.detalhes?.motivoOutros ? ` <em>(${escapeHTML(a.detalhes.motivoOutros)})</em>` : '';
    
    // 🆕 BLOCO DO RESPONSÁVEL (se preenchido)
    const temResponsavel = a.responsavelNome || a.responsavelCPF || a.responsavelTelefone;
    const responsavelHTML = temResponsavel ? `
        <div class="section-title">👤 Responsável</div>
        <div class="detalhes-compactos">
            ${a.responsavelNome ? `<span class="det-item"><strong>Nome:</strong> ${escapeHTML(a.responsavelNome)}</span>` : ''}
            ${a.responsavelCPF ? `<span class="det-item"><strong>CPF:</strong> ${escapeHTML(a.responsavelCPF)}</span>` : ''}
            ${a.responsavelTelefone ? `<span class="det-item"><strong>Telefone:</strong> ${escapeHTML(a.responsavelTelefone)}</span>` : ''}
        </div>
    ` : '';
    
    // Assinaturas
    const temResp = !!(a.assinaturaBase64 && a.assinaturaBase64.length > 100);
    const temAluno = !!(a.assinaturaAlunoBase64 && a.assinaturaAlunoBase64.length > 100);
    const precisaResp = !!a.precisaAssinatura;
    const precisaAluno = !!a.precisaAssinaturaAluno;
    
    const mostrarResp = precisaResp || (!precisaResp && !precisaAluno);
    const mostrarAluno = precisaAluno;
    
    const assinaturaRespHTML = temResp
        ? `<img class="assinatura-img" src="${a.assinaturaBase64}" alt="Assinatura Responsável">`
        : `<span style="color:#999;font-size:8pt;padding-bottom:2px;">_________________________________</span>`;
    
    const assinaturaAlunoHTML = temAluno
        ? `<img class="assinatura-img" src="${a.assinaturaAlunoBase64}" alt="Assinatura Aluno">`
        : `<span style="color:#999;font-size:8pt;padding-bottom:2px;">_________________________________</span>`;
    
    const nomeAlunoAssinante = a.assinadaPorNomeAluno 
        ? `<div style="font-size:7pt;color:#047857;margin-top:1mm;">${escapeHTML(a.assinadaPorNomeAluno)}</div>` 
        : '';
    
    let assinaturasHTML = '';
    
    if (mostrarResp && mostrarAluno) {
        assinaturasHTML = `
            <div class="assinaturas">
                <div class="assinatura">
                    <div class="assinatura-container">${assinaturaRespHTML}</div>
                    <div class="assinatura-linha">Assinatura do Responsável</div>
                </div>
                <div class="assinatura">
                    <div class="assinatura-container">${assinaturaAlunoHTML}${nomeAlunoAssinante}</div>
                    <div class="assinatura-linha">Assinatura do Aluno</div>
                </div>
                <div class="assinatura">
                    <div class="assinatura-container">
                        <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                    </div>
                    <div class="assinatura-linha">Coordenação / Gestão Geral</div>
                </div>
            </div>`;
    } else if (mostrarAluno && !mostrarResp) {
        assinaturasHTML = `
            <div class="assinaturas">
                <div class="assinatura">
                    <div class="assinatura-container">${assinaturaAlunoHTML}${nomeAlunoAssinante}</div>
                    <div class="assinatura-linha">Assinatura do Aluno</div>
                </div>
                <div class="assinatura">
                    <div class="assinatura-container">
                        <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                    </div>
                    <div class="assinatura-linha">Coordenação / Gestão Geral</div>
                </div>
            </div>`;
    } else {
        assinaturasHTML = `
            <div class="assinaturas">
                <div class="assinatura">
                    <div class="assinatura-container">${assinaturaRespHTML}</div>
                    <div class="assinatura-linha">Assinatura do Responsável</div>
                </div>
                <div class="assinatura">
                    <div class="assinatura-container">
                        <img class="carimbo-overlay" src="${carimbo}" alt="Carimbo" onerror="this.style.display='none'">
                    </div>
                    <div class="assinatura-linha">Coordenação / Gestão Geral</div>
                </div>
            </div>`;
    }
    
    return `<!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <title>Registro de Atraso - ${escapeHTML(a.alunoNome)}</title>
        <style>
            @page { size: A4 portrait; margin: 8mm; }
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Times New Roman', Times, serif; font-size: 9.5pt; line-height: 1.25; color: #000; }
            
            .header { text-align: center; border-bottom: 1.5px double #000; padding-bottom: 4px; margin-bottom: 6px; }
            .header img { max-width: 100%; max-height: 14mm; object-fit: contain; display: block; margin: 0 auto 2px; }
            .header h1 { font-size: 10pt; text-transform: uppercase; font-weight: bold; margin: 2px 0 0; }
            .header p { font-size: 8pt; margin: 1px 0 0; }
            
            .titulo { text-align: center; font-size: 11pt; font-weight: bold; background: #eef2ff; padding: 4px 8px; border: 1.5px solid #000; margin: 6px 0 3px; text-transform: uppercase; }
            
            .aluno-box { display: flex; align-items: center; gap: 8px; padding: 5px 8px; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 5px; margin-bottom: 6px; }
            .aluno-foto { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; border: 1.5px solid #1e3c72; flex-shrink: 0; }
            .aluno-info { flex: 1; }
            .aluno-nome { font-size: 10pt; font-weight: bold; color: #1e3c72; margin-bottom: 1px; }
            .aluno-detalhes { font-size: 8pt; color: #374151; }
            
            .section-title { font-size: 9pt; font-weight: bold; background: #e8e8e8; padding: 2px 6px; border-left: 3px solid #1e3c72; margin: 5px 0 3px; }
            
            .info-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3px 12px; margin: 3px 0 5px; font-size: 8.5pt; }
            .info-item { display: flex; gap: 4px; }
            .info-label { font-weight: bold; white-space: nowrap; }
            .info-value { flex: 1; }
            
            .motivo-box { background: #f5f5f5; border: 1px solid #000; padding: 5px 8px; margin: 5px 0; border-radius: 4px; }
            .motivo-box strong { font-size: 9pt; }
            .motivo-box .motivos-lista { margin: 3px 0 0; font-size: 9pt; }
            
            .descricao-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 5px 8px; font-size: 8.5pt; line-height: 1.3; min-height: 30px; max-height: 80px; overflow: hidden; word-wrap: break-word; }
            
            .detalhes-compactos { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 4px; padding: 4px 6px; font-size: 8pt; line-height: 1.35; }
            .det-item { display: inline-block; margin-right: 10px; margin-bottom: 2px; }
            
            .assinaturas { display: flex; justify-content: space-around; margin-top: 15px; gap: 15px; }
            .assinatura { flex: 1; text-align: center; font-size: 7.5pt; position: relative; }
            .assinatura-container { position: relative; border-bottom: 1px solid #000; min-height: 14mm; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 2px; }
            .assinatura-img { max-height: 13mm; max-width: 100%; object-fit: contain; position: relative; z-index: 2; margin-bottom: 1mm; }
            .carimbo-overlay { max-height: 13mm; max-width: 55%; object-fit: contain; opacity: 0.85; }
            .assinatura-linha { padding-top: 2px; font-size: 7.5pt; margin-top: 2px; font-weight: bold; }
            
            .qr-code { text-align: center; margin-top: 6px; }
            .qr-code img { width: 25mm; height: 25mm; border: 1.5px solid #000; padding: 2px; display: block; margin: 0 auto; }
            .qr-code p { font-size: 8pt; margin: 3px 0 0 0; color: #444; font-weight: bold; }
            
            .footer { text-align: center; margin-top: 5px; padding-top: 3px; border-top: 1px solid #ccc; font-size: 6.5pt; color: #666; }
            .footer p { margin: 1px 0; }
            
            .btn-print { display: block; margin: 10px auto; padding: 8px 20px; background: #1e3c72; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; font-family: Arial, sans-serif; }
            .btn-print:hover { background: #2a5298; }
            
            @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <button class="btn-print no-print" onclick="window.print()">🖨️ Imprimir</button>
        
        <div class="header">
            <img src="${logo}" alt="IEMA" onerror="this.style.display='none'">
            <h1>IEMA Pleno: São Luís - Centro</h1>
            <p>Sistema de Atendimentos — Gestão Geral</p>
        </div>
        
        <div class="titulo">📋 Registro de Atraso</div>
        
        <div class="aluno-box">
            <img class="aluno-foto" src="${gerarAvatarSVG(a.alunoNome)}" alt="${escapeHTML(a.alunoNome)}">
            <div class="aluno-info">
                <div class="aluno-nome">${escapeHTML(a.alunoNome)}</div>
                <div class="aluno-detalhes">
                    <strong>Matrícula:</strong> ${escapeHTML(a.alunoMatricula || 'Não informada')} • 
                    <strong>Turma:</strong> ${escapeHTML(a.alunoTurma || '-')}
                    ${a.alunoCurso ? ` • <strong>Curso:</strong> ${escapeHTML(a.alunoCurso)}` : ''}
                </div>
            </div>
        </div>
        
        <div class="section-title">📌 Dados do Atraso</div>
        <div class="info-grid">
            <div class="info-item"><span class="info-label">Data:</span><span class="info-value">${dataExt}</span></div>
            <div class="info-item"><span class="info-label">Hora:</span><span class="info-value">${horaExt}</span></div>
            <div class="info-item"><span class="info-label">Registrado por:</span><span class="info-value">${escapeHTML(a.registradoPor || '-')}</span></div>
        </div>
        ${horariosHTML}
        
        <div class="motivo-box">
            <strong>📌 Motivo(s):</strong>
            <div class="motivos-lista">${motivosHTML}${motivoOutrosTexto}</div>
        </div>
        
        <div class="section-title">📝 Descrição</div>
        <div class="descricao-box">${escapeHTML(a.descricao || '-').replace(/\n/g, '<br>')}</div>
        
        ${a.observacoes ? `
            <div class="section-title">💬 Observações</div>
            <div class="descricao-box" style="min-height: 20px; max-height: 40px;">${escapeHTML(a.observacoes).replace(/\n/g, '<br>')}</div>
        ` : ''}
        
        ${responsavelHTML}
        
        ${assinaturasHTML}
        
        ${qrCodeUrl ? `
            <div class="qr-code">
                <img src="${qrCodeUrl}" alt="QR Code">
                <p>Identificação do Aluno</p>
            </div>
        ` : ''}
        
        <div class="footer">
            <p>Documento gerado em <strong>${dataGeracao}</strong> — EducaPleno — Gestão Geral</p>
        </div>
    </body>
    </html>`;
}

// ============================================
// 🗑️ EXCLUIR ATRASO
// ============================================
async function excluirAtraso(atrasoId, alunoNome) {
    if (!atrasoId) return;
    
    const confirmar1 = await confirm(`⚠️ Tem certeza que deseja EXCLUIR este atraso?\n\nAluno: ${alunoNome}\n\nEsta ação não pode ser desfeita!`);
    if (!confirmar1) return;
    
    const confirmar2 = await confirm('⚠️ ÚLTIMA CONFIRMAÇÃO!\n\nDeseja realmente excluir permanentemente?');
    if (!confirmar2) return;
    
    try {
        const response = await fetch(`/api/gestao-geral/atraso/${atrasoId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        
        if (data.success) {
            notificar('✅ Atraso excluído com sucesso!', 'success');
            
            // 🆕 Recarrega a lista imediatamente na tela
            // Se estiver na última página e ela ficar vazia, volta uma página
            if (paginacaoAtrasosState.paginaAtual > 1 && __atrasosRecentes.length === 1) {
                carregarAtrasosRecentes(paginacaoAtrasosState.paginaAtual - 1);
            } else {
                carregarAtrasosRecentes();
            }
            
            // Recarrega o dashboard para atualizar os gráficos de fundo (opcional)
            carregarDashboardAtrasos();
        } else {
            notificar('❌ ' + (data.error || 'Erro ao excluir'), 'error');
        }
    } catch (error) {
        console.error('Erro:', error);
        notificar('Erro ao excluir atraso', 'error');
    }
}

window.verAtraso = verAtraso;

window.editarAtraso = editarAtraso;

window.salvarEdicaoAtraso = salvarEdicaoAtraso;

window.imprimirAtraso = imprimirAtraso;

window.excluirAtraso = excluirAtraso;