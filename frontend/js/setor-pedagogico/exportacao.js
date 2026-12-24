// frontend/js/setor-pedagogico/exportacao.js (extraído de setor-pedagogico.js)
// Requer js/setor-pedagogico.js carregado antes.
'use strict';

Object.assign(SetorPedagogico.prototype, {

    // ============================================
    // 📄 UTILITÁRIO: GERADOR DE CSV PROFISSIONAL
    // ============================================
    /**
     * Gera CSV profissional com cabeçalho institucional, metadados, tabela e rodapé.
     *
     * @param {Object} opts
     * @param {string}   opts.titulo        - Título do relatório
     * @param {string}  [opts.subtitulo]    - Subtítulo
     * @param {string}  [opts.setor]        - Setor (default: "Setor Pedagógico")
     * @param {Array}    opts.colunas       - [{ label, key, format? }]
     * @param {Array}    opts.registros     - Dados
     * @param {Array<{label, valor}>} [opts.filtros] - Filtros aplicados
     * @param {string}   opts.nomeArquivo   - Nome do arquivo (sem extensão)
     * @param {string}  [opts.observacoes]  - Observações extras
     * @param {Object}  [opts.metricas]     - { label: valor } extras
     */
    gerarBaixarCSV(opts) {
        const {
            titulo = 'Relatório',
            subtitulo = '',
            setor = 'Setor Pedagógico',
            colunas = [],
            registros = [],
            filtros = [],
            nomeArquivo = 'relatorio',
            observacoes = '',
            metricas = null
        } = opts || {};

        if (!Array.isArray(colunas) || colunas.length === 0) {
            this.showToast('⚠️ Nenhuma coluna definida para exportação', 'warning');
            return false;
        }
        if (!Array.isArray(registros) || registros.length === 0) {
            this.showToast('⚠️ Nenhum registro para exportar', 'warning');
            return false;
        }

        const agora = new Date();
        const dataGeracao = agora.toLocaleString('pt-BR');
        const dataArquivo = getDataLocalISO(agora);

        const esc = (v) => {
            if (v === null || v === undefined) return '""';
            let s = String(v)
                .replace(/\r\n|\r|\n/g, ' ')
                .replace(/"/g, '""')
                .trim();
            return `"${s}"`;
        };

        const linhaUnica = (texto) => {
            const t = String(texto ?? '').replace(/"/g, '""');
            return `"${t}"` + ';'.repeat(Math.max(0, colunas.length - 1));
        };

        const linhaCabecalho = colunas.map(c => esc(c.label)).join(';');
        const linhasDados = registros.map(reg => {
            return colunas.map(col => {
                let v;
                try {
                    v = col.format ? col.format(reg) : reg[col.key];
                } catch (e) {
                    console.warn(`Erro coluna ${col.key}:`, e);
                    v = '';
                }
                return esc(v);
            }).join(';');
        });

        const L = [];

        // 🏛️ Cabeçalho institucional
        L.push(linhaUnica('IEMA PLENO: SÃO LUÍS - CENTRO'));
        L.push(linhaUnica('Sistema de Atendimentos — EducaPleno'));
        L.push(linhaUnica(`Setor: ${setor}`));
        L.push(linhaUnica(''));

        // 📋 Título
        L.push(linhaUnica(titulo.toUpperCase()));
        if (subtitulo) L.push(linhaUnica(subtitulo));
        L.push(linhaUnica(''));

        // 📊 Metadados
        L.push(linhaUnica(`Data de geração: ${dataGeracao}`));
        L.push(linhaUnica(`Total de registros: ${registros.length}`));

        if (metricas && typeof metricas === 'object') {
            Object.entries(metricas).forEach(([label, valor]) => {
                if (valor !== null && valor !== undefined && valor !== '') {
                    L.push(linhaUnica(`${label}: ${valor}`));
                }
            });
        }

        if (filtros.length > 0) {
            L.push(linhaUnica('Filtros aplicados:'));
            filtros.forEach(f => {
                if (f && f.valor) L.push(linhaUnica(`  • ${f.label}: ${f.valor}`));
            });
        }

        if (observacoes) L.push(linhaUnica(`Observações: ${observacoes}`));

        L.push(linhaUnica(''));
        L.push(linhaUnica('─'.repeat(40)));
        L.push(linhaUnica(''));

        // 📋 Tabela
        L.push(linhaCabecalho);
        L.push(...linhasDados);

        L.push(linhaUnica(''));
        L.push(linhaUnica('─'.repeat(40)));
        L.push(linhaUnica(''));

        // 🖋️ Rodapé
        L.push(linhaUnica('Documento gerado automaticamente pelo EducaPleno'));
        L.push(linhaUnica(`Setor responsável: ${setor}`));
        L.push(linhaUnica(`Gerado em: ${dataGeracao}`));
        L.push(linhaUnica('Este relatório é de uso interno e confidencial.'));

        const csv = '\uFEFF' + L.join('\r\n');

        try {
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);
            link.href = url;
            link.download = `${nomeArquivo}_${dataArquivo}.csv`;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            setTimeout(() => {
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            }, 100);
            return true;
        } catch (e) {
            console.error('Erro ao gerar CSV:', e);
            this.showToast('❌ Erro ao gerar CSV', 'error');
            return false;
        }
    },

});

// ============================================
// BLOQUEIO: cliques repetidos não baixam o mesmo CSV várias vezes
// ============================================
(function () {
    const original = SetorPedagogico.prototype.gerarBaixarCSV;
    const recentes = new Set();
    SetorPedagogico.prototype.gerarBaixarCSV = function (opts) {
        const nome = opts?.nomeArquivo || 'relatorio';
        if (recentes.has(nome)) return false;
        const gerado = original.call(this, opts);
        if (gerado) {
            recentes.add(nome);
            setTimeout(() => recentes.delete(nome), 1500);
        }
        return gerado;
    };
})();