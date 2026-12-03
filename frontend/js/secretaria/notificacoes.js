// frontend/js/secretaria/notificacoes.js (extraído de secretaria.js)

function iniciarSistemaNotificacoes() {
    if (!document.getElementById('notificacoesBtn')) return;

    // Carrega imediatamente e depois a cada 30s
    carregarTudo();
    if (notificacoesInterval) clearInterval(notificacoesInterval);
    notificacoesInterval = setInterval(carregarTudo, 30000);

    // Fecha o dropdown ao clicar fora
    document.addEventListener('click', function(event) {
        const dropdown = document.getElementById('notificacoesDropdown');
        const btn = document.getElementById('notificacoesBtn');
        if (dropdown && btn && !btn.contains(event.target) && !dropdown.contains(event.target)) {
            dropdown.classList.remove('show');
            dropdown.style.display = 'none';
        }
    });
}

async function carregarTudo() {
    await Promise.all([carregarNotificacoesSistema(), carregarLembretesRetroativos()]);
    renderizarSinoUnificado();
    atualizarBadgeUnificado();
}

async function carregarNotificacoesSistema() {
    try {
        const tk = localStorage.getItem('auth_token');
        if (!tk) return;

        // 1) Busca a lista completa
        const response = await fetch('/api/notificacoes?apenasNaoLidas=false&limite=20', {
            headers: { 'Authorization': `Bearer ${tk}` }
        });
        const data = await response.json();
        if (data.success) {
            __notificacoesCache = data.notificacoes || [];
        }

        // 2) Busca o contador real (mais confiável se houver >20)
        try {
            const countRes = await fetch('/api/notificacoes/nao-lidas/contador', {
                headers: { 'Authorization': `Bearer ${tk}` }
            });
            if (countRes.ok) {
                const countData = await countRes.json();
                __totalNaoLidasServidor = Number(countData.count) || 0;
            }
        } catch (e) {
            __totalNaoLidasServidor = null; // fallback: usa o cache
        }
    } catch (error) {
        /* silencioso */
    }
}

async function carregarLembretesRetroativos() {
    try {
        const tk = localStorage.getItem('auth_token');
        if (!tk) return;
        
        const response = await fetch('/api/secretaria/lembretes-retroativos', {
            headers: { 'Authorization': `Bearer ${tk}` }
        });
        
        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) { 
            __lembretesCache = []; 
            return; 
        }
        
        const data = await response.json();
        __lembretesCache = data.success && Array.isArray(data.lembretes) ? data.lembretes : [];
    } catch (error) { 
        __lembretesCache = []; 
    }
}

function renderizarSinoUnificado() {
    const lista = document.getElementById('notificacoesLista');
    if (!lista) return;

    const temNotificacoes = __notificacoesCache.length > 0;
    const temLembretes = __lembretesCache.length > 0;

    if (!temNotificacoes && !temLembretes) {
        lista.innerHTML = `<div style="text-align: center; padding: 40px; color: #6c757d;">
            <i class="fas fa-bell-slash" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.4;"></i>
            <p style="margin: 0;">Nenhuma notificação</p></div>`;
        return;
    }

    let html = '';

    // =============================================
    // 🆕 SEÇÃO DE LEMBRETES DE RETROATIVIDADE
    // =============================================
    if (temLembretes) {
        html += `<div style="padding: 12px 16px; background: #fffbeb; border-bottom: 1px solid #fde68a;">
            <strong style="color: #d97706; font-size: 0.85rem; display: flex; align-items: center; gap: 8px;">
                <i class="fas fa-exclamation-triangle"></i> Lembretes de Retroatividade (${__lembretesCache.length})
            </strong>
            <p style="margin: 4px 0 0; font-size: 0.75rem; color: #b45309;">Clique para abrir o registro na aba Por Data</p>
        </div>`;

        __lembretesCache.forEach((r) => {
            const d = r.dados || {};
            html += `<div class="notificacao-item notificacao-lembrete"
                data-lembrete-id="${r.id}"
                style="padding: 14px 16px; border-bottom: 1px solid #f3f4f6; cursor: pointer; border-left: 4px solid #f59e0b; transition: background 0.15s;"
                onmouseover="this.style.background='#fef3c7'"
                onmouseout="this.style.background='white'">
                <div style="display: flex; gap: 10px; align-items: flex-start;">
                    <div style="width: 36px; height: 36px; border-radius: 50%; background: #fef3c7; color: #d97706; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 1.1rem;">
                        <i class="fas ${r.icone || 'fa-calendar-alt'}"></i>
                    </div>
                    <div style="flex: 1; min-width: 0;">
                        <strong style="display: block; font-size: 0.85rem; color: #92400e;">${escapeHTML(r.titulo || '')}</strong>
                        <p style="margin: 4px 0 0; font-size: 0.78rem; color: #78350f; line-height: 1.3;">${escapeHTML(r.mensagem || '')}</p>
                        <div style="font-size: 0.7rem; color: #d97706; margin-top: 6px; font-weight: 600; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                            <span><i class="far fa-clock"></i> Recebido ${r.tempoDecorrido || 'recentemente'}</span>
                            ${d.alunoNome ? `<span><i class="fas fa-user"></i> ${escapeHTML(d.alunoNome)}</span>` : ''}
                            <span style="background:#f59e0b;color:white;padding:2px 8px;border-radius:10px;font-size:0.65rem;">
                                <i class="fas fa-arrow-right"></i> Ver registro
                            </span>
                        </div>
                    </div>
                </div>
            </div>`;
        });
    }

    // =============================================
    // SEÇÃO DE NOTIFICAÇÕES NORMAIS (com link)
    // =============================================
    if (temNotificacoes) {
        html += `<div style="padding: 12px 16px; background: #f0fdf4; border-bottom: 1px solid #d1fae5;">
            <strong style="color: #059669; font-size: 0.85rem; display: flex; align-items: center; gap: 8px;">
                <i class="fas fa-bell"></i> Notificações do Sistema
            </strong>
        </div>`;

        __notificacoesCache.forEach(notif => {
            const temLink = notif.link && notif.link !== '#' && notif.link !== 'null' && notif.link !== 'undefined';
            const classeLida = notif.lida ? '' : 'font-weight: 600;';
            // Escapa o link para não quebrar o HTML
            const linkSeguro = String(notif.link || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            const idSeguro = String(notif._id || '').replace(/"/g, '').replace(/'/g, '');

            html += `<div class="notificacao-item" 
                data-id="${idSeguro}" 
                data-link="${linkSeguro}"
                style="padding: 14px 16px; border-bottom: 1px solid #f3f4f6; cursor: pointer; ${classeLida}"
                onmouseover="this.style.background='#f9fafb'" 
                onmouseout="this.style.background='white'">
                <div style="display: flex; gap: 10px;">
                    <div style="width: 36px; height: 36px; border-radius: 50%; background: ${notif.cor || '#10b981'}; color: white; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 1rem;">
                        ${notif.icone || '📋'}</div>
                    <div style="flex: 1; min-width: 0;">
                        <strong style="display: block; font-size: 0.85rem; color: #1f2937;">${escapeHTML(notif.titulo || '')}</strong>
                        <p style="margin: 2px 0 0; font-size: 0.78rem; color: #6b7280; line-height: 1.3;">${escapeHTML(notif.mensagem || '')}</p>
                        ${temLink ? `<span style="font-size: 0.7rem; color: #10b981; font-weight: 600; margin-top: 4px; display: inline-block;"><i class="fas fa-external-link-alt"></i> Abrir</span>` : ''}
                    </div>
                </div></div>`;
        });
    }

    lista.innerHTML = html;

    // 🆕 Handlers de clique nos lembretes → abrem aba "Por Data"
    lista.querySelectorAll('.notificacao-lembrete').forEach(item => {
        item.addEventListener('click', () => {
            const lembreteId = item.getAttribute('data-lembrete-id');
            const lembrete = __lembretesCache.find(l => String(l.id) === String(lembreteId));
            if (lembrete) abrirLembreteRetroativo(lembrete);
        });
    });

    // ✅ Handlers das notificações normais (agora com link)
    lista.querySelectorAll('.notificacao-item[data-id]').forEach(item => {
        item.addEventListener('click', () => {
            abrirNotificacao(
                item.getAttribute('data-id'),
                item.getAttribute('data-link')
            );
        });
    });
}

function atualizarBadgeUnificado() {
    const badge = document.getElementById('notificacoesBadge');
    if (!badge) return;
    const total = __notificacoesCache.filter(n => !n.lida).length + __lembretesCache.length;
    if (total > 0) {
        badge.textContent = total > 99 ? '99+' : total;
        badge.style.display = 'inline-block';
    } else { badge.style.display = 'none'; }
}

async function abrirNotificacao(id, link) {
    try {
        const tk = localStorage.getItem('auth_token');

        // 1) Marca como lida
        if (id) {
            try {
                await fetch(`/api/notificacoes/${id}/lida`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${tk}` }
                });
            } catch (e) {
                console.warn('[abrirNotificacao] erro ao marcar como lida:', e);
            }
        }

        // 2) Fecha o dropdown
        fecharNotificacoes();

        // 3) Recarrega badges/lista
        await carregarTudo();

        // 4) Navega se houver link válido
        if (link && link !== '#' && link !== 'null' && link !== 'undefined' && String(link).trim() !== '') {
            window.location.href = link;
        }
    } catch (error) {
        console.error('[abrirNotificacao]', error);
    }
}

function abrirNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (!dropdown) return;
    const isVisible = dropdown.style.display === 'block';
    dropdown.style.display = isVisible ? 'none' : 'block';
    dropdown.classList.toggle('show', !isVisible);
    if (!isVisible) carregarTudo();
}

async function marcarTodasLidas() {
    try {
        const tk = localStorage.getItem('auth_token');
        const response = await fetch('/api/notificacoes/marcar-todas-lidas', { method: 'PUT', headers: { 'Authorization': `Bearer ${tk}` } });
        const data = await response.json();
        if (data.success) { await carregarTudo(); mostrarNotificacaoInterna('Notificações marcadas como lidas!', 'success'); }
    } catch (error) { /* silencioso */ }
}

async function limparMinhasNotificacoes() {
    try {
        const tk = localStorage.getItem('auth_token');
        const confirmacao = await confirmarInternoNotif('🗑️ Deseja excluir TODAS as suas notificações?\n\nEsta ação não pode ser desfeita.');
        if (!confirmacao) return;
        const response = await fetch('/api/notificacoes/limpar-minhas', {
            method: 'DELETE', headers: { 'Authorization': `Bearer ${tk}`, 'Content-Type': 'application/json' }
        });
        const data = await response.json();
        if (data.success) { __notificacoesCache = []; await carregarTudo(); mostrarNotificacaoInterna('Notificações excluídas!', 'success'); }
    } catch (error) { mostrarNotificacaoInterna('Erro ao limpar notificações', 'error'); }
}

// ============================================
// 3. NOTIFICAÇÕES NO AVATAR (Badge + anel pulsante)
// ✅ Versão corrigida: usa variáveis LOCAIS e atualiza TODOS os badges
// ============================================
function atualizarBadgeUnificado() {
    // 1) Calcula total a partir das variáveis LOCAIS (não do window!)
    let totalNaoLidas = 0;
    let totalLembretes = 0;
    try {
        if (typeof __totalNaoLidasServidor === 'number' && __totalNaoLidasServidor >= 0) {
            totalNaoLidas = __totalNaoLidasServidor;
        } else {
            totalNaoLidas = (__notificacoesCache || []).filter(n => !n.lida).length;
        }
        totalLembretes = (__lembretesCache || []).length;
    } catch (e) {
        console.warn('[atualizarBadgeUnificado] erro ao contar:', e);
    }
    const total = totalNaoLidas + totalLembretes;

    // 2) Badge do sino escondido (notificacoesBadge)
    const badgeSino = document.getElementById('notificacoesBadge');
    if (badgeSino) {
        if (total > 0) {
            badgeSino.textContent = total > 99 ? '99+' : total;
            badgeSino.style.display = 'flex';
        } else {
            badgeSino.style.display = 'none';
        }
    }

    // 3) Badge numérico no avatar (userNotificationBadge)
    const badgeAvatar = document.getElementById('userNotificationBadge');
    if (badgeAvatar) {
        if (total > 0) {
            badgeAvatar.textContent = total > 9 ? '9+' : String(total);
            badgeAvatar.style.display = 'flex';
        } else {
            badgeAvatar.style.display = 'none';
        }
    }

    // 4) Badge no item "Notificações" do menu dropdown
    const badgeMenu = document.getElementById('menuNotifBadge');
    if (badgeMenu) {
        if (total > 0) {
            badgeMenu.style.display = 'inline-block';
            badgeMenu.textContent = total > 99 ? '99+' : total;
        } else {
            badgeMenu.style.display = 'none';
        }
    }

    // 5) Anel pulsante no trigger do usuário
    const trigger = document.getElementById('userTrigger');
    if (trigger) {
        if (total > 0) trigger.classList.add('tem-notificacao');
        else trigger.classList.remove('tem-notificacao');
    }
}

// ============================================
// 5. ABRIR MENU DE NOTIFICAÇÕES PELO AVATAR
// ============================================
function abrirMenuNotificacoesSeguro(event) {
    if (event) event.stopPropagation();

    // 1. Fecha o menu do usuário
    const userDropdown = document.getElementById('userDropdown');
    const chevron = document.getElementById('userChevron');
    if (userDropdown) userDropdown.classList.remove('show');
    if (chevron) chevron.style.transform = 'rotate(0deg)';

    // 2. Abre o dropdown do sino
    const notifDropdown = document.getElementById('notificacoesDropdown');
    if (notifDropdown) {
        notifDropdown.classList.add('show');
        notifDropdown.style.display = 'block';
    }

    // 3. Carrega as notificações (cascata de fallbacks)
    const lista = document.getElementById('notificacoesLista');
    if (lista) {
        lista.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #6c757d;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; margin-bottom: 10px;"></i>
                <p>Carregando...</p>
            </div>
        `;
    }

    if (typeof carregarListaNotificacoes === 'function') {
        carregarListaNotificacoes().catch(err => {
            console.error('Erro ao carregar notificações:', err);
            mostrarFallbackNotificacoesSec(lista);
        });
    } else if (typeof carregarNotificacoes === 'function') {
        carregarNotificacoes().catch(err => {
            console.error('Erro ao carregar notificações:', err);
            mostrarFallbackNotificacoesSec(lista);
        });
    } else if (typeof carregarTudo === 'function') {
        try { carregarTudo(); } catch (e) {
            mostrarFallbackNotificacoesSec(lista);
        }
    } else if (typeof abrirNotificacoes === 'function') {
        try { abrirNotificacoes(); } catch (e) {
            mostrarFallbackNotificacoesSec(lista);
        }
    } else {
        mostrarFallbackNotificacoesSec(lista);
    }
}

function mostrarFallbackNotificacoesSec(lista) {
    if (!lista) return;
    lista.innerHTML = `
        <div style="text-align: center; padding: 40px; color: #6c757d;">
            <i class="fas fa-exclamation-triangle" style="font-size: 2rem; margin-bottom: 10px; color: #f59e0b;"></i>
            <p>Não foi possível carregar as notificações.</p>
            <button onclick="abrirMenuNotificacoesSeguro()"
                    style="margin-top: 10px; padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">
                <i class="fas fa-sync-alt"></i> Tentar novamente
            </button>
        </div>
    `;
}

// ============================================
// 6. FECHAR O SINO (BOTÃO X)
// ============================================
function fecharNotificacoes() {
    const dropdown = document.getElementById('notificacoesDropdown');
    if (dropdown) {
        dropdown.classList.remove('show');
        dropdown.style.display = 'none';
    }

    const btn = document.getElementById('notificacoesBtn');
    if (btn) btn.classList.remove('active');
}

// Impede que o clique no X se propague
document.addEventListener('click', function (event) {
    const btnFecharSino = event.target.closest('.notificacoes-header button[onclick*="fecharNotificacoes"]');
    if (btnFecharSino) {
        event.stopPropagation();
        fecharNotificacoes();
    }
}, true);

// Fecha o sino ao clicar fora dele
document.addEventListener('click', function (event) {
    const notifDropdown = document.getElementById('notificacoesDropdown');
    const containerSino = document.getElementById('containerSinoOriginal');

    if (notifDropdown && notifDropdown.classList.contains('show')) {
        if (containerSino && !containerSino.contains(event.target)) {
            fecharNotificacoes();
        }
    }
});
