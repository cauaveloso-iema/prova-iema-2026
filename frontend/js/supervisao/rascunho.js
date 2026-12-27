// frontend/js/supervisao/rascunho.js (extraído de supervisao.js)

// ============================================
// 🆕 RASCUNHO: COLETA / SALVA / RESTAURA / BANNER
// ============================================
function coletarDadosRascunho() {
    const tipos = Array.isArray(__tiposSelecionados) ? [...__tiposSelecionados] : [];
    const descricao   = safeGet('descricao')?.value || '';
    const observacoes = safeGet('observacoes')?.value || '';
    const gravidade   = safeGet('gravidade')?.value || 'media';
    const prioridade  = safeGet('prioridade')?.value || 'normal';
    const precisaAssinatura = safeGet('supervisaoNecessitaAssinatura')?.checked || false;
    const isColetivo = safeGet('supervisaoAtendimentoColetivo')?.checked || false;

    // Detalhes dinâmicos (data-detalhe-key)
    const detalhes = {};
    document.querySelectorAll('#camposEspecificos [data-detalhe-key]').forEach(el => {
        const key = el.getAttribute('data-detalhe-key');
        if (!key) return;
        if (detalhes[key] !== undefined && detalhes[key] !== '') return;
        if (el.value) detalhes[key] = el.value;
    });

    // Campos extras (sem data-detalhe-key no HTML)
    const prov = safeGet('detalheProvidencias');
    if (prov && prov.value.trim()) detalhes.providenciasTomadas = prov.value.trim();
    const prox = safeGet('detalheProximosPassos');
    if (prox && prox.value.trim()) detalhes.proximosPassos = prox.value.trim();

    // Assinatura do responsável via QR
    let assinaturaBase64 = null;
    const qr = estadoSessaoAssinatura.supervisao?.assinaturaCapturada;
    if (qr) assinaturaBase64 = qr;

    // Participantes (COM assinatura capturada e sem sessão ativa - só os dados)
    const participantes = __participantesAtendimento.map(p => ({
        usuarioId: p.usuarioId,
        usuarioNome: p.usuarioNome,
        usuarioMatricula: p.usuarioMatricula,
        usuarioTurma: p.usuarioTurma,
        usuarioEixo: p.usuarioEixo,
        usuarioCurso: p.usuarioCurso,
        usuarioFoto: p.usuarioFoto,
        tipo: p.tipo,
        tipoLabel: p.tipoLabel,
        filtroValor: p.filtroValor,
        precisaAssinatura: p.precisaAssinatura,
        assinaturaCapturada: p.assinaturaCapturada || null
        // ⚠️ NÃO salvamos sessaoId/monitoramentoInterval (são recriados ao restaurar)
    }));

    // Alunos coletivos
    const alunosColetivo = Array.isArray(__alunosColetivo) ? __alunosColetivo.map(a => ({
        id: a.id, nome: a.nome, matricula: a.matricula, turma: a.turma, fotoPerfil: a.fotoPerfil
    })) : [];

    // Aluno (para atendimento individual)
    const aluno = currentAluno ? {
        id: currentAluno.id || currentAluno._id,
        nome: currentAluno.nome,
        matricula: currentAluno.matricula,
        turma: currentAluno.turma,
        curso: currentAluno.curso,
        fotoPerfil: currentAluno.fotoPerfil
    } : null;

    // Modo atual (automatico/manual) para reabrir do jeito certo
    const modo = modoAtual;

    return {
        versao: RASCUNHO_VERSAO,
        salvoEm: Date.now(),
        modo,
        aluno,
        tipos, descricao, observacoes,
        gravidade, prioridade, precisaAssinatura,
        isColetivo,
        detalhes,
        assinaturaBase64,
        participantes,
        alunosColetivo
    };
}

function salvarRascunhoAgora() {
    if (__rascunhoRestaurando) return;
    if (document.querySelector('#modalEditarAtendimento.show')) return; // tela de edição não é rascunho
    try {
        const dados = coletarDadosRascunho();
        // sem aluno não há o que restaurar (e um rascunho já salvo é preservado)
        if (!dados.aluno && !(dados.alunosColetivo?.length > 0)) return;
        localStorage.setItem(RASCUNHO_KEY, JSON.stringify(dados));
        atualizarIndicadorRascunho(true, dados.salvoEm);
    } catch (e) { console.warn('[RASCUNHO SUPERVISAO]', e); }
}

function agendarSalvarRascunho() {
    if (__rascunhoRestaurando) return;
    clearTimeout(__rascunhoTimer);
    __rascunhoTimer = setTimeout(salvarRascunhoAgora, RASCUNHO_INTERVALO_MS);
}

function limparRascunho() {
    try { localStorage.removeItem(RASCUNHO_KEY); } catch (e) {}
    clearTimeout(__rascunhoTimer);
    atualizarIndicadorRascunho(false);
    fecharBannerRascunho();
}

function obterRascunho() {
    try {
        const raw = localStorage.getItem(RASCUNHO_KEY);
        if (!raw) return null;
        const d = JSON.parse(raw);
        if (!d || d.versao !== RASCUNHO_VERSAO) return null;
        if (!d.aluno?.id && !(d.isColetivo && d.alunosColetivo?.length)) { localStorage.removeItem(RASCUNHO_KEY); return null; }
        return d;
    } catch (e) { return null; }
}

function atualizarIndicadorRascunho(ativo, timestamp) {
    const el = safeGet('indicadorRascunho');
    if (!el) return;
    if (ativo && timestamp) {
        const hora = new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        el.innerHTML = `<i class="fas fa-save"></i> Rascunho salvo às ${hora}`;
        el.style.display = 'inline-flex';
    } else {
        el.style.display = 'none';
    }
}

function vincularAutoSaveRascunho() {
    const container = safeGet('formRegistro');
    if (container) {
        const handler = () => agendarSalvarRascunho();
        container.addEventListener('input', handler, true);
        container.addEventListener('change', handler, true);
    }

    document.querySelectorAll('.tipo-card').forEach(card => {
        card.addEventListener('click', () => agendarSalvarRascunho());
    });

    window.addEventListener('beforeunload', salvarRascunhoAgora);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') salvarRascunhoAgora();
    });
}

// --------------------------------------------
// BANNER
// --------------------------------------------
function mostrarBannerRascunho(dados) {
    fecharBannerRascunho();
    if (!dados) return;

    const hora = new Date(dados.salvoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const data = new Date(dados.salvoEm).toLocaleDateString('pt-BR');

    let descricaoCurta = '';
    if (dados.isColetivo && dados.alunosColetivo.length > 0) {
        descricaoCurta = `Coletivo • ${dados.alunosColetivo.length} aluno(s)`;
    } else if (dados.aluno?.nome) {
        descricaoCurta = dados.aluno.nome + (dados.aluno.turma ? ` • ${dados.aluno.turma}` : '');
    } else {
        descricaoCurta = 'Aluno não definido';
    }

    const labelTipos = (dados.tipos?.length || 0) > 0
        ? dados.tipos.map(t => TIPO_LABELS[t] || t).join(' + ')
        : 'Nenhum tipo selecionado';

    const extras = [];
    if (dados.participantes?.length > 0) extras.push(`${dados.participantes.length} participante(s)`);
    if (dados.alunosColetivo?.length > 0) extras.push(`${dados.alunosColetivo.length} aluno(s) coletivo`);

    const banner = document.createElement('div');
    banner.id = 'bannerRascunho';
    banner.style.cssText = `
        position: fixed; top: 70px; left: 50%; transform: translateX(-50%);
        z-index: 99998; max-width: 660px; width: calc(100% - 32px);
        background: linear-gradient(135deg, #0ea5e9, #0284c7);
        color: #fff; border-radius: 14px; padding: 14px 16px;
        box-shadow: 0 10px 30px rgba(2,132,199,.45);
        display: flex; align-items: center; gap: 14px;
        animation: slideDownBanner .35s ease;
    `;
    banner.innerHTML = `
        <div style="font-size:28px;flex-shrink:0;">📝</div>
        <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:14px;margin-bottom:2px;">
                Você tem um atendimento em andamento
            </div>
            <div style="font-size:12.5px;opacity:.92;line-height:1.35;
                        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                <strong>${escapeHTML(descricaoCurta)}</strong> • ${escapeHTML(labelTipos)}
            </div>
            <div style="font-size:11px;opacity:.8;margin-top:3px;">
                Salvo em ${data} às ${hora}${extras.length > 0 ? ' • ' + extras.join(' • ') : ''}
            </div>
        </div>
        <div style="display:flex;gap:8px;flex-shrink:0;">
            <button id="btnRestaurarRascunho" style="
                background:#fff;color:#0284c7;border:none;border-radius:9px;
                padding:9px 14px;font-weight:700;font-size:12.5px;cursor:pointer;
                display:flex;align-items:center;gap:6px;white-space:nowrap;">
                <i class="fas fa-undo"></i> Restaurar
            </button>
            <button id="btnDescartarRascunho" title="Descartar" style="
                background:rgba(255,255,255,.18);color:#fff;border:none;border-radius:9px;
                padding:9px 11px;font-size:12.5px;cursor:pointer;">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;
    document.body.appendChild(banner);

    if (!document.getElementById('styleBannerRascunho')) {
        const st = document.createElement('style');
        st.id = 'styleBannerRascunho';
        st.textContent = `@keyframes slideDownBanner{from{opacity:0;transform:translate(-50%,-15px)}to{opacity:1;transform:translate(-50%,0)}}`;
        document.head.appendChild(st);
    }

    safeGet('btnRestaurarRascunho')?.addEventListener('click', () => restaurarRascunho());
    safeGet('btnDescartarRascunho')?.addEventListener('click', async () => {
        if (await confirm('Descartar este atendimento em andamento? Os dados serão perdidos.')) {
            limparRascunho();
            mostrarToastConcluido('Rascunho descartado.', 'info');
        }
    });
}

function fecharBannerRascunho() {
    safeGet('bannerRascunho')?.remove();
}

// --------------------------------------------
// RESTAURAR → LEVA DIRETO ONDE PAROU
// --------------------------------------------
async function restaurarRascunho() {
    const dados = obterRascunho();
    if (!dados) { fecharBannerRascunho(); return; }

    __rascunhoRestaurando = true;
    fecharBannerRascunho();

    try {
        // 1) Se NÃO é coletivo, precisa do aluno
        if (!dados.isColetivo && !dados.aluno?.id) {
            mostrarToastConcluido('Rascunho sem aluno definido. Recomece a seleção.', 'warning');
            __rascunhoRestaurando = false;
            return;
        }

        // 2) Vai para a aba "Atendimento"
        const abaAtendimento = safeGet('atendimento-tab');
        if (abaAtendimento) {
            try { new bootstrap.Tab(abaAtendimento).show(); } catch (e) { abaAtendimento.click(); }
        }

        // 3) Restaura modo (automático/manual) se necessário
        if (dados.modo && dados.modo !== modoAtual) {
            try { await setModo(dados.modo); } catch (e) {}
        }

        // 4) Se é COLETIVO: restaura alunos e marca checkbox
        if (dados.isColetivo) {
            const checkColetivo = safeGet('supervisaoAtendimentoColetivo');
            if (checkColetivo) {
                checkColetivo.checked = true;
                toggleAtendimentoColetivo();
            }
            __alunosColetivo = Array.isArray(dados.alunosColetivo) ? [...dados.alunosColetivo] : [];
            renderizarAlunosColetivo();
            // Concluir captura para mostrar o form
            if (__alunosColetivo.length > 0) {
                try { concluirCapturaColetivo(); } catch (e) {}
            }
        } else {
            // 5) Se é INDIVIDUAL: busca o aluno
            //    (mostrarFormRegistro NÃO limpa porque __rascunhoRestaurando = true)
            await buscarAluno(dados.aluno.id);

            if (!currentAluno) {
                mostrarToastConcluido('Não foi possível recarregar o aluno do rascunho.', 'error');
                __rascunhoRestaurando = false;
                return;
            }
        }

        // 6) Restaura tipos via toggleTipoTarefa
        __tiposSelecionados = [];
        document.querySelectorAll('.tipo-card').forEach(c => c.classList.remove('selected'));
        (dados.tipos || []).forEach(t => {
            if (typeof toggleTipoTarefa === 'function') toggleTipoTarefa(t);
        });

        // 7) Campos simples
        if (safeGet('descricao'))   safeGet('descricao').value   = dados.descricao || '';
        if (safeGet('observacoes')) safeGet('observacoes').value = dados.observacoes || '';
        if (safeGet('gravidade'))   safeGet('gravidade').value   = dados.gravidade || 'media';
        if (safeGet('prioridade'))  safeGet('prioridade').value  = dados.prioridade || 'normal';
        if (safeGet('supervisaoNecessitaAssinatura'))
            safeGet('supervisaoNecessitaAssinatura').checked = !!dados.precisaAssinatura;

        // 8) Detalhes dinâmicos
        if (dados.detalhes && typeof dados.detalhes === 'object') {
            Object.entries(dados.detalhes).forEach(([key, valor]) => {
                // Campos com data-detalhe-key
                document.querySelectorAll(`#camposEspecificos [data-detalhe-key="${key}"]`).forEach(el => {
                    if (el.value) return;
                    el.value = valor;
                });
            });
            // Campos sem data-detalhe-key
            if (dados.detalhes.providenciasTomadas) {
                const prov = safeGet('detalheProvidencias');
                if (prov) prov.value = dados.detalhes.providenciasTomadas;
            }
            if (dados.detalhes.proximosPassos) {
                const prox = safeGet('detalheProximosPassos');
                if (prox) prox.value = dados.detalhes.proximosPassos;
            }
        }

        // 9) Assinatura do responsável (via QR - restaura o estado visual)
        if (dados.assinaturaBase64) {
            if (estadoSessaoAssinatura.supervisao) {
                estadoSessaoAssinatura.supervisao.assinaturaCapturada = dados.assinaturaBase64;
            }
            const blocoInfo = safeGet('supervisaoBlocoAssinaturaInfo');
            if (blocoInfo) {
                blocoInfo.style.display = 'block';
                blocoInfo.innerHTML = `<div class="alert alert-success" style="border-radius:10px;font-size:13px;">
                    <i class="fas fa-check-circle"></i> Assinatura do responsável já capturada (QR Code).
                </div>`;
            }
        }

        // 10) Participantes
        if (Array.isArray(dados.participantes) && dados.participantes.length > 0) {
            const check = safeGet('supervisaoMaisParticipantes');
            if (check && !check.checked) {
                check.checked = true;
                try { toggleMaisParticipantes(); } catch (e) {}
            }

            __participantesAtendimento = [];
            __contadorParticipanteId = 0;

            for (const p of dados.participantes) {
                const participanteId = `part_${++__contadorParticipanteId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                __participantesAtendimento.push({
                    id: participanteId,
                    tipo: p.tipo,
                    tipoLabel: p.tipoLabel,
                    usuarioId: p.usuarioId,
                    usuarioNome: p.usuarioNome,
                    usuarioMatricula: p.usuarioMatricula || '',
                    usuarioTurma: p.usuarioTurma || '',
                    usuarioEixo: p.usuarioEixo || '',
                    usuarioCurso: p.usuarioCurso || '',
                    usuarioFoto: p.usuarioFoto || '',
                    filtroValor: p.filtroValor || '',
                    precisaAssinatura: !!p.precisaAssinatura,
                    sessaoId: null,
                    assinaturaCapturada: p.assinaturaCapturada || null,
                    qrCodeDataUrl: null,
                    monitoramentoInterval: null
                });
            }
            renderizarParticipantesAdicionados();
        }

        atualizarIndicadorRascunho(true, dados.salvoEm);
        mostrarToastConcluido('📝 Atendimento restaurado! Continue de onde parou.', 'success');

        // 11) Rola até o formulário
        setTimeout(() => {
            safeGet('formRegistro')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 400);

    } catch (e) {
        console.error('[RASCUNHO SUPERVISAO] Erro ao restaurar:', e);
        mostrarToastConcluido('Não foi possível restaurar completamente.', 'warning');
    } finally {
        __rascunhoRestaurando = false;
        agendarSalvarRascunho();
    }
}

// ============================================
// Editar um atendimento NÃO pode mexer no registro em andamento:
// guarda tipos e participantes do formulário e devolve ao fechar a edição.
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    const abrirOriginal = window.abrirEditarAtendimento;
    if (typeof abrirOriginal !== 'function') return;
    let guardado = null;
    const caixa = () => document.querySelector('input[onchange="toggleMaisParticipantes()"]');

    window.abrirEditarAtendimento = function (...args) {
        if (!document.querySelector('#modalEditarAtendimento.show')) {
            guardado = {
                tipos: [...__tiposSelecionados],
                participantes: typeof __participantesAtendimento !== 'undefined' ? __participantesAtendimento : null,
                marcado: !!caixa()?.checked
            };
        }
        return abrirOriginal.apply(this, args);
    };

    document.addEventListener('hidden.bs.modal', e => {
        if (e.target.id !== 'modalEditarAtendimento' || !guardado) return;
        __tiposSelecionados = guardado.tipos;
        if (guardado.participantes) {
            __participantesAtendimento = guardado.participantes;
            const check = caixa();
            const lista = document.getElementById('containerParticipantes');
            if (check) check.checked = guardado.marcado;
            if (lista) lista.style.display = guardado.marcado ? 'block' : 'none';
            if (typeof renderizarParticipantesAdicionados === 'function') renderizarParticipantesAdicionados();
        }
        guardado = null;
    });
});

// ============================================
// RASCUNHO DA EDIÇÃO: guarda no navegador o que ainda não foi salvo
// (queda de internet, computador desligado, página fechada).
// ============================================
(function () {
    const prefixo = () => `${RASCUNHO_KEY}_edicao_`; // a chave é definida em outro arquivo
    const usuario = () => {
        try { const u = JSON.parse(localStorage.getItem('user_data') || '{}'); return String(u.id || u._id || u.email || u.nome || ''); }
        catch (e) { return ''; }
    };
    const modal = () => document.querySelector('#modalEditarAtendimento.show');
    let alterado = false; // só grava se a pessoa mexeu em algo

    function gravar() {
        const m = modal();
        const id = m?.querySelector('#editAtendimentoId')?.value;
        if (!alterado || !id) return;
        const campos = {};
        m.querySelectorAll('#editDescricao, #editObservacoes, #editGravidade, #editPrioridade, #editCamposEspecificos [data-detalhe-key]')
            .forEach(el => { if (el.id) campos[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
        const assinaturas = {};
        ['editAluno', 'editResp'].forEach(k => {
            const a = estadoSessaoAssinatura[k]?.assinaturaCapturada;
            if (a) assinaturas[k] = a;
        });
        const temLista = !!m.querySelector('#editMaisParticipantes') && typeof __participantesAtendimento !== 'undefined';
        try {
            localStorage.setItem(prefixo() + id, JSON.stringify({
                id, usuario: usuario(), salvoEm: Date.now(),
                nome: m.querySelector('.modal-body h5')?.textContent.trim() || '',
                tipos: [...__tiposSelecionados], campos, assinaturas,
                participantes: temLista ? __participantesAtendimento.map(({ monitoramentoInterval, qrCodeDataUrl, ...p }) => p) : null
            }));
        } catch (e) { console.warn('[rascunho da edição]', e); }
    }

    function pendente() {
        const lista = Object.keys(localStorage).filter(k => k.startsWith(prefixo())).map(k => {
            try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; }
        }).filter(d => d && d.usuario === usuario());
        return lista.sort((a, b) => b.salvoEm - a.salvoEm)[0];
    }

    async function esperar(seletor) {
        for (let i = 0; i < 80; i++) {
            const el = document.querySelector(seletor);
            if (el) return el;
            await new Promise(r => setTimeout(r, 100));
        }
        return null;
    }

    async function continuar(d) {
        await window.abrirEditarAtendimento(d.id);
        // os participantes são a última parte que a janela monta
        if (!await esperar('#modalEditarAtendimento.show #editMaisParticipantes')) {
            mostrarToastConcluido('Não foi possível abrir a edição agora. O rascunho continua guardado.', 'warning');
            return false;
        }
        const m = modal();
        m.querySelectorAll('#editTiposGrid .tipo-card').forEach(c => {
            if (d.tipos.includes(c.dataset.tipo) !== c.classList.contains('selected')) c.click();
        });
        __tiposSelecionados = [...d.tipos];
        Object.entries(d.campos).forEach(([id, v]) => {
            const el = m.querySelector('#' + id);
            if (!el) return;
            if (el.type === 'checkbox') el.checked = v; else el.value = v;
        });
        if (d.participantes) {
            __participantesAtendimento = d.participantes.map(p => p.assinaturaCapturada ? { ...p, sessaoId: null }
                : { ...p, precisaAssinatura: false, sessaoId: null }); // quem não assinou gera um novo QR
            const tem = d.participantes.length > 0;
            m.querySelector('#editMaisParticipantes').checked = tem;
            m.querySelector('#editContainerParticipantes').style.display = tem ? 'block' : 'none';
            renderizarEditParticipantes();
        }
        Object.entries(d.assinaturas).forEach(([k, a]) => {
            (estadoSessaoAssinatura[k] || (estadoSessaoAssinatura[k] = {})).assinaturaCapturada = a;
            const bloco = m.querySelector(`#${k}BlocoAssinaturaInfo`);
            if (bloco) { bloco.style.display = 'block'; bloco.innerHTML = '<div class="alert alert-success mt-2 mb-0">Assinatura já capturada.</div>'; }
        });
        alterado = true;
        mostrarToastConcluido('📝 Edição recuperada. Confira e clique em Salvar.', 'success');
        return true;
    }

    function avisar() {
        const d = pendente();
        if (!d) return;
        const caixa = document.createElement('div');
        caixa.id = 'bannerRascunhoEdicao';
        caixa.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;max-width:640px;margin:auto;z-index:1040;background:#1e293b;color:#fff;border-radius:12px;padding:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;';
        caixa.innerHTML = `<div style="flex:1;min-width:200px;"><strong>Edição não salva</strong><div data-info style="font-size:13px;"></div></div>
            <button type="button" class="btn btn-light btn-sm">Continuar edição</button>
            <button type="button" class="btn btn-outline-light btn-sm">Descartar</button>`;
        caixa.querySelector('[data-info]').textContent = `${d.nome} • ${new Date(d.salvoEm).toLocaleString('pt-BR')}`;
        const [seguir, descartar] = caixa.querySelectorAll('button');
        seguir.onclick = async () => { seguir.disabled = true; if (await continuar(d)) caixa.remove(); else seguir.disabled = false; };
        descartar.onclick = async () => {
            if (!await confirm('Descartar as alterações não salvas?')) return;
            localStorage.removeItem(prefixo() + d.id);
            caixa.remove();
        };
        document.body.appendChild(caixa);
    }

    ['input', 'change', 'click'].forEach(tipo => document.addEventListener(tipo, e => {
        if (e.target.closest?.('#modalEditarAtendimento .modal-body')) alterado = true;
    }, true));
    setInterval(gravar, 1000);
    window.addEventListener('beforeunload', gravar);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') gravar(); });
    // fechar a janela (salvou ou cancelou) descarta o rascunho
    document.addEventListener('hidden.bs.modal', e => {
        if (e.target.id !== 'modalEditarAtendimento') return;
        const id = e.target.querySelector('#editAtendimentoId')?.value;
        if (alterado && id) localStorage.removeItem(prefixo() + id);
        alterado = false;
    });
    document.addEventListener('DOMContentLoaded', () => {
        if (!new URLSearchParams(location.search).has('assinatura')) setTimeout(avisar, 1500);
    });
})();