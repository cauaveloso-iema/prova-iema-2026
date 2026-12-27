// frontend/js/assistente-social/coletivo.js — atendimento com vários alunos
// Fluxo: 1) capturar os alunos  2) "Concluir Leitura"  3) preencher e registrar
(function () {
    const selecionados = new Map();
    const $ = id => document.getElementById(id);
    const ativo = () => !!$('asColetivo')?.checked;
    const pronto = () => document.body.classList.contains('as-coletivo-pronto');
    const buscarUm = window.buscarAluno;
    const registrarUm = window.registrarOcorrencia;
    const limparUm = window.limparTela;
    let formIniciado = false;
    let listaExibida = [];

    const api = async url => (await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } })).json();
    const avisar = (msg, tipo = 'error') => mostrarToastConcluido(msg, tipo);

    function definirPronto(valor) {
        document.body.classList.toggle('as-coletivo-pronto', valor);
        const btn = $('asColetivoConcluir');
        btn.className = `btn fw-bold ${valor ? 'btn-outline-primary' : 'btn-success'}`;
        btn.innerHTML = valor
            ? '<i class="fas fa-edit"></i> Editar Seleção'
            : '<i class="fas fa-check-circle"></i> Concluir Leitura';
        $('asColetivoCaptura').style.display = valor ? 'none' : 'block';
    }

    function renderizar() {
        $('asColetivoContador').textContent = selecionados.size;
        const chips = $('asColetivoLista');
        chips.innerHTML = selecionados.size
            ? [...selecionados.values()].map(a => `
                <span class="badge bg-light text-dark border p-2">
                    ${escapeHTML(a.nome)} <small class="text-muted">${escapeHTML(a.turma || '')}</small>
                    <button type="button" class="btn-close ms-2" style="font-size:9px" data-id="${escapeHTML(a.id)}" title="Remover"></button>
                </span>`).join('')
            : '<div class="text-muted small">Nenhum aluno selecionado ainda</div>';
        chips.querySelectorAll('button').forEach(b => b.onclick = () => {
            selecionados.delete(b.dataset.id);
            if (!selecionados.size) definirPronto(false);
            renderizar();
        });
        desenharResultados();
        desenharAssinaturas();
    }

    // ---------- assinatura de cada aluno (mesma caixinha e mesmo modal dos outros modos) ----------
    const moduloDe = id => `aluno_${id}`;
    const assinaturaDe = id => estadoSessaoAssinatura[moduloDe(id)]?.assinaturaCapturada || '';
    window.alunoColetivo = modulo => modulo.startsWith('aluno_') ? selecionados.get(modulo.slice(6)) : undefined;

    function descartarAssinatura(modulo) {
        const sessaoId = estadoSessaoAssinatura[modulo]?.sessaoId;
        pararMonitoramentoSessao(modulo);
        if ($('modalAssinaturaQR')?.dataset.modulo === modulo) fecharModalAssinatura(modulo);
        if (sessaoId) fetch(`/api/sessoes-assinatura/${sessaoId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => {});
        limparEstadoSessaoAssinatura(modulo);
    }

    // só cria/remove o que mudou, para não perder o que já foi assinado
    function desenharAssinaturas() {
        const box = $('asColetivoAssinaturas');
        if (!box) return;
        box.style.display = ativo() ? 'block' : 'none';
        box.querySelectorAll('[data-aluno-assinatura]').forEach(el => {
            if (selecionados.has(el.dataset.alunoAssinatura)) return;
            descartarAssinatura(moduloDe(el.dataset.alunoAssinatura));
            el.remove();
        });
        selecionados.forEach(a => {
            const m = moduloDe(a.id);
            if ($(`${m}NecessitaAssinatura`)) return;
            limparEstadoSessaoAssinatura(m);
            box.insertAdjacentHTML('beforeend', `
                <div class="form-check p-3 mb-2" data-aluno-assinatura="${escapeHTML(a.id)}" style="background:#f8fafc;border-radius:10px;border:2px solid #e2e8f0;">
                    <input class="form-check-input ms-0 me-2" type="checkbox" id="${m}NecessitaAssinatura" onchange="assistenteSocial.toggleNecessitaAssinatura('${m}')">
                    <label for="${m}NecessitaAssinatura" style="cursor:pointer;"><strong><i class="fas fa-user-graduate"></i> Gerar QR Code para ${escapeHTML(a.nome)} assinar no celular</strong></label>
                    <div id="${m}BlocoAssinaturaInfo" style="display:none;"></div>
                </div>`);
        });
    }

    function adicionar(aluno) {
        const id = String(aluno.id);
        if (selecionados.has(id)) return avisar('⚠️ Este aluno já foi adicionado', 'warning');
        selecionados.set(id, { id, nome: aluno.nome, turma: aluno.turma, matricula: aluno.matricula, curso: aluno.curso });
        renderizar();
        avisar(`✅ ${aluno.nome} adicionado`, 'success');
    }

    function desenharResultados() {
        const box = $('asColetivoResultados');
        box.innerHTML = listaExibida.map((a, i) => {
            const ja = selecionados.has(String(a.id));
            return `<div class="d-flex justify-content-between align-items-center border-bottom py-2">
                <span>${escapeHTML(a.nome)} <small class="text-muted">${escapeHTML(a.turma || '')}</small></span>
                <button type="button" class="btn btn-sm ${ja ? 'btn-secondary' : 'btn-primary'}" data-i="${i}" ${ja ? 'disabled' : ''}>${ja ? 'Adicionado' : 'Add'}</button>
            </div>`;
        }).join('');
        box.querySelectorAll('button[data-i]').forEach(b => b.onclick = () => adicionar(listaExibida[b.dataset.i]));
    }

    let pedido = 0;
    async function carregarAlunos(url) {
        const atual = ++pedido;
        try {
            const data = url ? await api(url) : { success: true, alunos: [] };
            if (atual !== pedido) return; // chegou resposta antiga
            if (!data.success) throw new Error(data.error);
            listaExibida = data.alunos || [];
            desenharResultados();
        } catch (e) {
            avisar('Erro ao buscar alunos: ' + e.message);
        }
    }

    async function carregarTurmas() {
        try {
            const data = await api('/api/assistente-social/turmas');
            $('asColetivoTurma').innerHTML = '<option value="">Selecione uma turma...</option>' +
                (data.turmas || []).map(t => {
                    const nome = typeof t === 'string' ? t : (t.turma || t.nome);
                    return `<option value="${escapeHTML(nome)}">${escapeHTML(nome)}</option>`;
                }).join('');
        } catch (e) {
            avisar('Erro ao carregar turmas');
        }
    }

    function reiniciar() {
        selecionados.clear();
        listaExibida = [];
        formIniciado = false;
        $('asColetivoTurma').value = '';
        $('asColetivoBusca').value = '';
        definirPronto(false);
        renderizar();
    }

    function alternar() {
        reiniciar();
        document.body.classList.toggle('as-coletivo', ativo());
        $('asColetivoPainel').style.display = ativo() ? 'block' : 'none';
        $('alunoInfo').style.display = 'none';
        $('formRegistro').style.display = 'none';
        currentAluno = null;
        if (ativo()) carregarTurmas();
    }

    function concluirOuEditar() {
        if (pronto()) return definirPronto(false);
        if (!selecionados.size) return avisar('⚠️ Adicione ou escaneie pelo menos um aluno antes de concluir', 'warning');
        definirPronto(true);
        if (!formIniciado) { mostrarFormRegistro(); formIniciado = true; } // limpa o formulário só na primeira vez
        $('formRegistro').style.display = 'block';
        setTimeout(() => $('formRegistro').scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    }

    // leitura do QR Code (e seleção que passa por buscarAluno)
    window.buscarAluno = async function (alunoId) {
        if (!ativo()) return buscarUm(alunoId);
        if (!pronto()) {
            try {
                const data = await api(`/api/assistente-social/aluno/${alunoId}`);
                if (!data.success || !data.aluno) throw new Error(data.error || 'Aluno não encontrado');
                adicionar(data.aluno);
            } catch (e) {
                avisar(e.message);
            }
        }
        if (modoAtual === 'automatico') reiniciarScannerAutomatico();
    };

    window.limparTela = function () {
        limparUm();
        if (!ativo()) return;
        $('asColetivo').checked = false;
        alternar();
    };

    window.registrarOcorrencia = async function () {
        if (!ativo()) return registrarUm();
        if (await aplicarBloqueioAnoRegistro()) return;
        const descricao = ($('descricao').value || '').trim();
        if (!selecionados.size) return avisar('Adicione pelo menos um aluno');
        if (!__tiposSelecionados.length) return avisar('Selecione pelo menos um tipo de tarefa');
        if (!descricao) return avisar('Descreva o ocorrido');
        if (__participantesAtendimento.some(x => x.precisaAssinatura && !x.assinaturaCapturada)) return avisar('Há participante sem assinatura');

        const semAssinatura = [...selecionados.values()].find(a => $(`${moduloDe(a.id)}NecessitaAssinatura`)?.checked && !assinaturaDe(a.id));
        if (semAssinatura) {
            avisar(`⚠️ Aguardando a assinatura de ${semAssinatura.nome}`, 'warning');
            return reabrirModalAssinatura(moduloDe(semAssinatura.id));
        }

        const btn = document.querySelector('#formRegistro .btn-primary-custom');
        btn.disabled = true;
        const corpo = {
            tiposTarefa: [...__tiposSelecionados], tipoTarefa: __tiposSelecionados[0], descricao,
            observacoes: $('observacoes').value || '', gravidade: $('gravidade').value,
            prioridade: $('prioridade').value, detalhes: coletarDetalhes(), precisaAssinatura: false,
            participantes: participantesParaEnvio()
        };
        const falhas = [];
        let total = 0;
        for (const aluno of [...selecionados.values()]) {
            try {
                const r = await fetch('/api/assistente-social/registrar', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ ...corpo, alunoId: aluno.id, assinaturaAlunoBase64: assinaturaDe(aluno.id) })
                });
                const data = await r.json();
                if (!data.success) throw new Error(data.error);
                selecionados.delete(aluno.id); // quem falhar continua na lista para tentar de novo
                total++;
            } catch (e) {
                falhas.push(`${aluno.nome}: ${e.message}`);
            }
        }
        btn.disabled = false;
        renderizar();
        if (falhas.length) return mostrarToastConcluido(`⚠️ ${total} registrado(s). Falhou: ${falhas.join('; ')}`, 'error', 9000);
        avisar(`✅ ${total} atendimento(s) registrado(s)`, 'success');
        if (typeof limparRascunho === 'function') limparRascunho();
        finalizarAposSucesso(); // chama limparTela, que encerra o modo coletivo
    };

    document.addEventListener('DOMContentLoaded', () => {
        const modo = $('modoAutomatico');
        const info = $('alunoInfo');
        if (!modo || !info) return;

        // no modo coletivo a lista de um aluno só fica oculta, e o registro só aparece depois de concluir
        document.head.insertAdjacentHTML('beforeend', `<style>
            body.as-coletivo #modoManual, body.as-coletivo #alunoInfo,
            body.as-coletivo .form-check:has(#assistenteSocialNecessitaAssinatura),
            body.as-coletivo #assistenteSocialBlocoAssinaturaInfo, body.as-coletivo .assinatura-qr-wrapper,
            body.as-coletivo:not(.as-coletivo-pronto) #formRegistro { display: none !important; }
        </style>`);

        modo.insertAdjacentHTML('beforebegin', `
            <div class="p-3 mb-3" style="border: 2px solid #e2e8f0; border-radius: 10px;">
                <label style="cursor: pointer;"><input type="checkbox" id="asColetivo" class="form-check-input me-2"><strong>Atendimento com vários alunos</strong></label>
            </div>`);

        info.insertAdjacentHTML('beforebegin', `
            <div id="asColetivoPainel" class="card mb-3" style="display: none;">
                <div class="card-body">
                    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                        <h5 class="card-title mb-0"><i class="fas fa-users me-2"></i>Alunos Capturados <span class="badge bg-primary" id="asColetivoContador">0</span></h5>
                        <button type="button" id="asColetivoConcluir" class="btn btn-success fw-bold"></button>
                    </div>
                    <div id="asColetivoLista" class="d-flex flex-wrap gap-2"></div>
                    <div id="asColetivoCaptura" class="mt-3">
                        <p class="text-muted small">Escaneie o QR Code ou adicione pela turma ou pelo nome.</p>
                        <div class="row g-2 mb-2">
                            <div class="col-md-6"><select id="asColetivoTurma" class="form-select"></select></div>
                            <div class="col-md-6"><input type="text" id="asColetivoBusca" class="form-control" placeholder="Nome ou matrícula..."></div>
                        </div>
                        <div id="asColetivoResultados" style="max-height: 300px; overflow-y: auto;"></div>
                    </div>
                </div>
            </div>`);

        document.querySelector('#formRegistro .btn-primary-custom')?.parentElement
            .insertAdjacentHTML('beforebegin', '<div id="asColetivoAssinaturas" class="mb-3" style="display:none;"></div>');

        $('asColetivo').onchange = alternar;
        $('asColetivoConcluir').onclick = concluirOuEditar;
        $('asColetivoTurma').onchange = e => {
            $('asColetivoBusca').value = '';
            carregarAlunos(e.target.value && `/api/assistente-social/alunos-por-turma?turma=${encodeURIComponent(e.target.value)}`);
        };
        let espera;
        $('asColetivoBusca').oninput = e => {
            clearTimeout(espera);
            const termo = e.target.value.trim();
            espera = setTimeout(() => {
                $('asColetivoTurma').value = '';
                carregarAlunos(termo.length >= 2 && `/api/assistente-social/buscar-aluno?termo=${encodeURIComponent(termo)}`);
            }, 300);
        };
        definirPronto(false);
        renderizar();
    });
})();