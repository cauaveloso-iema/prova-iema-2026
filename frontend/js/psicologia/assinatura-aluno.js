// frontend/js/psicologia/assinatura-aluno.js — assinatura do aluno (mesmo modal de QR Code do responsável)
(function () {
    const $ = id => document.getElementById(id);
    let emEdicao = null; // atendimento aberto no modal de edição

    const moduloDe = id => `aluno_${id}`;
    const capturada = m => estadoSessaoAssinatura[m]?.assinaturaCapturada || '';

    window.alunoDoModulo = modulo => {
        if (modulo === 'aluno') return currentAluno;
        if (modulo === 'editAluno') return emEdicao && { id: emEdicao.alunoId, nome: emEdicao.alunoNome, matricula: emEdicao.alunoMatricula, turma: emEdicao.alunoTurma, curso: emEdicao.alunoCurso };
        return __alunosColetivo.find(a => moduloDe(a.id) === modulo);
    };

    const caixa = (m, titulo, extra = '') => `
        <input class="form-check-input ms-0 me-2" type="checkbox" id="${m}NecessitaAssinatura" onchange="toggleNecessitaAssinatura('${m}')">
        <label for="${m}NecessitaAssinatura" style="cursor:pointer;"><strong><i class="fas fa-user-graduate"></i> ${titulo}</strong></label>
        ${extra}
        <div id="${m}BlocoAssinaturaInfo" style="display:none;"></div>`;
    const ESTILO = 'background:#f8fafc;border-radius:10px;border:2px solid #e2e8f0;';

    function limparCaixa(m) {
        descartarAssinatura(m);
        const check = $(`${m}NecessitaAssinatura`);
        if (check) check.checked = false;
        const bloco = $(`${m}BlocoAssinaturaInfo`);
        if (bloco) { bloco.style.display = 'none'; bloco.innerHTML = ''; }
    }

    // ---------- coletivo: uma caixinha por aluno; só cria/remove o que mudou ----------
    window.desenharAssinaturasColetivo = function () {
        const box = $('psiColetivoAssinaturas');
        if (!box) return;
        const ativo = !!$('psicologiaAtendimentoColetivo')?.checked;
        box.style.display = ativo ? 'block' : 'none';
        // coletivo não tem assinatura do responsável: desfaz a que tenha sido marcada antes
        if (ativo) limparCaixa('psicologia');
        const ids = ativo ? __alunosColetivo.map(a => String(a.id)) : [];
        box.querySelectorAll('[data-aluno-assinatura]').forEach(el => {
            if (ids.includes(el.dataset.alunoAssinatura)) return;
            descartarAssinatura(moduloDe(el.dataset.alunoAssinatura));
            el.remove();
        });
        if (!ativo) return;
        __alunosColetivo.forEach(a => {
            const m = moduloDe(a.id);
            if ($(`${m}NecessitaAssinatura`)) return;
            box.insertAdjacentHTML('beforeend', `<div class="form-check p-3 mb-2" data-aluno-assinatura="${escapeHTML(a.id)}" style="${ESTILO}">
                ${caixa(m, `Gerar QR Code para ${escapeHTML(a.nome)} assinar no celular`)}
            </div>`);
        });
    };

    window.assinaturaColetivo = {
        obter: id => capturada(moduloDe(id)),
        pendente: () => __alunosColetivo.find(a => $(`${moduloDe(a.id)}NecessitaAssinatura`)?.checked && !capturada(moduloDe(a.id))),
        abrir: id => reabrirModalAssinaturaQR(moduloDe(id))
    };

    window.assinaturaAlunoPsi = {
        obter: () => $('alunoNecessitaAssinatura')?.checked ? capturada('aluno') : '',
        falta: () => !!$('alunoNecessitaAssinatura')?.checked && !capturada('aluno'),
        abrir: () => reabrirModalAssinaturaQR('aluno'),
        limpar: () => limparCaixa('aluno'),
        // bloco dentro do modal "Editar atendimento"
        naEdicao(a) {
            emEdicao = null;
            const corpo = document.querySelector('#modalEditarAtendimento .modal-body');
            if (!corpo || a._mascarado) return;
            emEdicao = a;
            descartarAssinatura('editAluno');
            const atual = a.entrada?.assinaturaAlunoBase64;
            corpo.insertAdjacentHTML('beforeend', `<div class="form-check p-3 mt-3" style="${ESTILO}">
                ${caixa('editAluno', 'Gerar QR Code: Assinatura do Aluno', atual ? `<div><img src="${atual}" alt="Assinatura atual" style="max-height:70px;"><small class="text-muted d-block">Assinatura atual. Marque só se quiser substituir.</small></div>` : '')}
            </div>`);
            $('modalEditarAtendimento').addEventListener('hidden.bs.modal', () => descartarAssinatura('editAluno'), { once: true });
        },
        daEdicao: () => capturada('editAluno') || undefined
    };

    document.addEventListener('DOMContentLoaded', () => {
        // no atendimento coletivo ficam ocultas a assinatura do responsável e a caixinha de um aluno só
        document.head.insertAdjacentHTML('beforeend', '<style>body:has(#psicologiaAtendimentoColetivo:checked) #psiCaixaAluno, body:has(#psicologiaAtendimentoColetivo:checked) .checkbox-assinatura-box:has(#psicologiaNecessitaAssinatura) { display:none !important; }</style>');
        $('psicologiaNecessitaAssinatura')?.closest('.checkbox-assinatura-box')?.insertAdjacentHTML('beforebegin',
            `<div class="form-check p-3 mb-3" id="psiCaixaAluno" style="${ESTILO}">${caixa('aluno', 'Gerar QR Code para o aluno assinar no celular')}</div>`);
        document.querySelector('#formRegistro .btn-primary-custom')?.parentElement
            .insertAdjacentHTML('beforebegin', '<div id="psiColetivoAssinaturas" class="mb-3" style="display:none;"></div>');
    });
})();