// ============================================================================
// frontend/eventos/js/formulario.js
// Apresentação dos campos da inscrição. Os campos continuam vindo do modelo
// (mesmos nomes e obrigatoriedade); aqui só se decide largura e agrupamento.
// O endereço é reunido num bloco, começando pelo CEP.
// ============================================================================
(function () {
    const ORDEM_ENDERECO = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'];
    const LARGURA = { cep: 2, logradouro: 4, numero: 2, complemento: 4, bairro: 2, cidade: 3, uf: 1 };

    const limpar = s => String(s || '')
        .replace(/_aluno_\d+$/i, '').replace(/^.*\]\./, '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    // Que parte do endereço o campo é (ou null)
    function parte(label) {
        const l = limpar(label);
        if (/\bcep\b/.test(l)) return 'cep';
        if (/nasc|natural|mail|civil/.test(l)) return null;
        if (/^(endereco|logradouro|rua|avenida)\b/.test(l)) return 'logradouro';
        if (/^(numero|n[o.º°]{1,2})( d[ao] (casa|residencia|endereco))?$/.test(l)) return 'numero';
        if (/^complemento\b/.test(l)) return 'complemento';
        if (/^bairro\b/.test(l)) return 'bairro';
        if (/^(cidade|municipio)\b/.test(l)) return 'cidade';
        if (/^(estado|uf)($| \(| d[ao] (endereco|residencia)| do responsavel)/.test(l)) return 'uf';
        return null;
    }

    function largura(label, el) {
        const l = limpar(label);
        if (el.querySelector('textarea, .serie-checkboxes-container, .relacao-wrapper')) return 6;
        if (/^nome\b/.test(l)) return 6;
        if (/instituicao|escola/.test(l)) return 4;
        if (el.querySelector('input[type="date"], .mascara-cpf') || /\b(cpf|rg|naturalidade|nascimento|estado civil|orgao)\b/.test(l)) return 2;
        return 3;
    }

    // Estica o último campo de cada linha para não sobrar buraco
    function fecharLinhas(itens) {
        let usado = 0;
        itens.forEach((item, i) => {
            if (usado + item.n > 6) {
                itens[i - 1].n += 6 - usado;
                usado = 0;
            }
            usado += item.n;
        });
        if (usado && usado < 6) itens[itens.length - 1].n += 6 - usado;
        itens.forEach(item => { item.el.style.gridColumn = `span ${item.n}`; });
    }

    // itens: [{ label, el }] na ordem do modelo
    function montar(grade, itens) {
        grade.classList.add('insc-grade');
        const endereco = itens.filter(i => parte(i.label))
            .sort((a, b) => ORDEM_ENDERECO.indexOf(parte(a.label)) - ORDEM_ENDERECO.indexOf(parte(b.label)));
        const agrupar = endereco.length > 1;
        const soltos = [];
        let caixa = null;

        itens.forEach(item => {
            if (!agrupar || !parte(item.label)) {
                item.n = largura(item.label, item.el);
                grade.appendChild(item.el);
                soltos.push(item);
                return;
            }
            if (caixa) return;
            // o bloco entra onde o modelo tinha o primeiro campo de endereço
            caixa = document.createElement('div');
            caixa.className = 'insc-endereco';
            const temCep = parte(endereco[0].label) === 'cep';
            caixa.innerHTML = `<div class="insc-endereco-titulo"><i class="fas fa-location-dot"></i> Endereço</div>` +
                (temCep ? '<div class="insc-endereco-ajuda" aria-live="polite">Comece pelo CEP: rua, bairro, cidade e estado são preenchidos sozinhos.</div>' : '') +
                '<div class="insc-grade"></div>';
            endereco.forEach(e => { e.n = LARGURA[parte(e.label)]; caixa.lastElementChild.appendChild(e.el); });
            grade.appendChild(caixa);
            soltos.push({ el: caixa, n: 6 });
            fecharLinhas(endereco);
        });
        fecharLinhas(soltos);
    }

    window.FormularioInscricao = { montar, parte };
})();