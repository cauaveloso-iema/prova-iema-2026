/* Traduz o nome interno de um campo para o texto mostrado na tela.
   Só muda a exibição: o que está gravado no banco continua igual. */
window.rotuloCampo = function (chave) {
    const texto = String(chave ?? '');
    const fixos = { '__categoria': 'Modalidade', '__usa_cota': 'Usa cota', '__laudo_cota': 'Laudo da cota' };
    if (fixos[texto]) return fixos[texto];

    // Estudante_0_Nome Completo  ou  Estudante[0].Nome Completo
    let m = texto.match(/^([^_[\]]+)(?:_(\d+)_|\[(\d+)\][._]?)(.+)$/);
    if (m) return `${m[1]} ${Number(m[2] ?? m[3]) + 1}: ${m[4]}`;

    // Nome_aluno_0
    m = texto.match(/^(.+)_aluno_(\d+)$/i);
    if (m) return `Aluno ${Number(m[2]) + 1}: ${m[1]}`;

    return texto.replace(/^__/, '').replace(/_+/g, ' ').trim();
};