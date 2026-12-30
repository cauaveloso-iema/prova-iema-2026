// ============================================================================
// backend/eventos/services/regras.js
// Regras compartilhadas: validação de entradas, ficha de avaliação,
// cálculo de nota, ranking e permissões.
// ============================================================================

const RE_IMAGEM = /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/]+=*$/;
const RE_ARQUIVO_PARTICIPANTE = /^\/uploads\/eventos\/participantes\/participante-[A-Za-z0-9-]+\.(pdf|png|jpe?g|docx?)$/;
const RE_ARQUIVO_AVALIADOR = /^\/uploads\/eventos\/avaliadores\/avaliador-[A-Za-z0-9-]+\.(pdf|png|jpe?g|docx?)$/;

const ehImagemBase64 = (v) => typeof v === 'string' && v.length < 1.5e6 && RE_IMAGEM.test(v);
const ehArquivoParticipante = (v) => typeof v === 'string' && RE_ARQUIVO_PARTICIPANTE.test(v);
const ehArquivoAvaliador = (v) => typeof v === 'string' && RE_ARQUIVO_AVALIADOR.test(v);

const norm = (s) => String(s == null ? '' : s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// Mesma troca de caracteres aplicada às chaves na hora de gravar a inscrição
const chaveSegura = (k) => String(k).replace(/\./g, '_').replace(/\[/g, '_').replace(/\]/g, '');

// ============================================================================
// FICHA DE AVALIAÇÃO
// ============================================================================
const anexoAvaliativo = (modelo) => (modelo?.anexos || []).find(a => a.isAvaliativo) || null;

/** Lista completa de critérios do modelo (ou campos do anexo, em modelos antigos). */
function criteriosDoModelo(modelo) {
    const anexo = anexoAvaliativo(modelo);
    if (!anexo) return [];
    const limpar = (c, notaPadrao) => ({
        label: c.label,
        descricao: c.descricao || '',
        notaMaxima: Number(c.notaMaxima) > 0 ? Number(c.notaMaxima) : notaPadrao,
        peso: Number(c.peso) > 0 ? Number(c.peso) : 1,
        categorias: Array.from(c.categorias || []),
        obrigatorio: c.obrigatorio !== false
    });
    if ((anexo.criteriosAvaliacao || []).length) return anexo.criteriosAvaliacao.map(c => limpar(c, 5));
    return (anexo.campos || []).map(c => limpar({ label: c.label }, 10));
}

/**
 * Critérios válidos para um evento e uma categoria.
 * Depois da primeira avaliação o evento guarda uma cópia da ficha, e editar o
 * modelo deixa de afetá-lo.
 */
function obterCriterios(evento, modelo, categoria) {
    const todos = evento?.fichaAvaliacao?.length ? evento.fichaAvaliacao : criteriosDoModelo(modelo);
    return todos.filter(c => !c.categorias?.length || c.categorias.includes(categoria));
}

/** Nota de 0 a 100: soma(nota x peso) / soma(máxima x peso). */
function calcularNota(criterios, notas) {
    let soma = 0, maximo = 0, preenchidos = 0;
    for (const c of criterios) {
        const peso = c.peso || 1;
        maximo += c.notaMaxima * peso;
        const n = Number(notas?.[c.label]);
        if (notas?.[c.label] !== undefined && Number.isFinite(n)) {
            preenchidos++;
            soma += Math.min(Math.max(n, 0), c.notaMaxima) * peso;
        }
    }
    if (!preenchidos || !maximo) return null;
    return Math.round((soma / maximo) * 10000) / 100;
}

/** Valida as notas enviadas pelo jurado. Devolve { notas } ou { erro }. */
function validarNotas(criterios, enviadas) {
    const notas = {};
    for (const c of criterios) {
        const bruto = enviadas?.[c.label];
        if (bruto === undefined || bruto === null || bruto === '') {
            if (c.obrigatorio) return { erro: `Preencha o critério: ${c.label}` };
            continue;
        }
        const n = Number(bruto);
        if (!Number.isFinite(n) || n < 0 || n > c.notaMaxima) {
            return { erro: `Nota inválida em "${c.label}": use de 0 a ${c.notaMaxima}` };
        }
        notas[c.label] = n;
    }
    if (!Object.keys(notas).length) return { erro: 'Preencha ao menos um critério' };
    return { notas };
}

/** Nota de uma avaliação já gravada, na escala atual. */
function notaDaAvaliacao(avaliacao, criterios) {
    const calculada = calcularNota(criterios, avaliacao.notas);
    return calculada !== null ? calculada : (Number(avaliacao.notaFinal) || 0);
}

const media = (lista) => lista.length
    ? Math.round((lista.reduce((a, b) => a + b, 0) / lista.length) * 100) / 100
    : null;

// ============================================================================
// DADOS DA INSCRIÇÃO
// ============================================================================
function nomeDaEquipe(dados) {
    const entrada = Object.entries(dados || {}).find(([k, v]) =>
        v && /(nome.*(equipe|projeto|robo)|^equipe$|titulo)/.test(norm(k)) && !/aluno|estudante/.test(norm(k)));
    return entrada ? String(entrada[1]) : null;
}

// Nunca vão para o jurado
const RE_SENSIVEL = /^__|cpf|(^|[^a-z])rg($|[^a-z])|identidade|e-?mail|telefone|celular|whatsapp|endereco|logradouro|(^|[^a-z])(rua|cep|uf|bairro|cidade|estado)($|[^a-z])|^(numero|nº)($|[ _(])|complemento|municipio|naturalidade|estado civil|responsavel|relacao|representante|qualidade|nascimento|laudo|assinatura|^data($|[ _])/;
// Escondidos também na avaliação às cegas
const RE_IDENTIFICA = /professor|orientador|escola|instituicao|aluno|estudante|integrante|funcao|cargo|^nome($| completo)/;

function dadosParaJurado(dados, cega) {
    return Object.fromEntries(Object.entries(dados || {}).filter(([k]) => {
        const n = norm(k);
        return !RE_SENSIVEL.test(n) && !(cega && RE_IDENTIFICA.test(n));
    }));
}

/** O jurado só recebe os documentos extras do modelo (foto do robô, relatório...). */
function anexosParaJurado(anexos, modelo) {
    const permitidos = new Set((modelo?.anexosExtras || []).map(e => chaveSegura(e.label)));
    return Object.fromEntries(Object.entries(anexos || {})
        .filter(([k, v]) => permitidos.has(k) && ehArquivoParticipante(v)));
}

// ============================================================================
// RANKING — por categoria; desempate pela ordem dos critérios na ficha
// ============================================================================
function montarRanking({ inscricoes, avaliacoes, evento, modelo, numAvaliadores }) {
    const porInscricao = new Map();
    for (const a of avaliacoes) {
        const k = String(a.inscricaoId);
        if (!porInscricao.has(k)) porInscricao.set(k, []);
        porInscricao.get(k).push(a);
    }

    const linhas = inscricoes.map(i => {
        const categoria = i.dadosPreenchidos?.__categoria || '';
        const criterios = obterCriterios(evento, modelo, categoria);
        const avs = porInscricao.get(String(i._id)) || [];
        return {
            inscricaoId: String(i._id),
            categoria,
            equipe: nomeDaEquipe(i.dadosPreenchidos),
            quantidade: avs.length,
            completa: avs.length >= numAvaliadores,
            media: media(avs.map(a => notaDaAvaliacao(a, criterios))),
            desempate: criterios.map(c => media(avs.map(a => Number(a.notas?.[c.label]) || 0)) || 0),
            posicao: null
        };
    });

    const comparar = (a, b) => {
        if (a.media !== b.media) return (b.media ?? -1) - (a.media ?? -1);
        for (let i = 0; i < a.desempate.length; i++) {
            if (a.desempate[i] !== b.desempate[i]) return b.desempate[i] - a.desempate[i];
        }
        return 0;
    };
    // Só recebe posição quem já tem todas as avaliações
    linhas.sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR')
        || Number(b.completa) - Number(a.completa) || comparar(a, b));

    let categoria = null, ordem = 0, anterior = null;
    for (const l of linhas) {
        if (l.categoria !== categoria) { categoria = l.categoria; ordem = 0; anterior = null; }
        if (!l.completa) continue;
        ordem++;
        l.posicao = anterior && comparar(anterior, l) === 0 ? anterior.posicao : ordem;
        anterior = l;
    }
    return linhas;
}

// ============================================================================
// PERMISSÕES
// ============================================================================
/** Coordenador só gerencia os eventos que criou ou nos quais está vinculado. */
function coordenaEvento(avaliadorId, evento) {
    const id = String(avaliadorId);
    return (evento?.coordenadores || []).some(c => String(c?._id || c) === id)
        || String(evento?.criadoPor?._id || evento?.criadoPor) === id;
}

// ============================================================================
// MODALIDADES
// ============================================================================
/** Jurado sem modalidades marcadas julga todas. */
function podeJulgar(cfg, avaliadorId, categoria) {
    const marcadas = cfg?.categoriasPorJurado?.[String(avaliadorId)];
    return !marcadas?.length || !categoria || marcadas.includes(categoria);
}

/** Nomes dos integrantes da equipe, para os certificados. */
function integrantes(dados) {
    return Object.entries(dados || {})
        .filter(([k, v]) => {
            const n = norm(k);
            return String(v ?? '').trim() && /(estudante|aluno|integrante)/.test(n) && /nome/.test(n)
                && !/responsavel|equipe|professor|orientador|escola|projeto|robo|mae|pai/.test(n.replace(/estudante|aluno|integrante/g, ''));
        })
        .map(([, v]) => String(v).trim());
}

const STATUS_AVALIAVEIS = ['Pendente', 'Confirmada', 'Presente'];

module.exports = {
    ehImagemBase64, ehArquivoParticipante, ehArquivoAvaliador, norm, chaveSegura,
    anexoAvaliativo, criteriosDoModelo, obterCriterios, calcularNota, validarNotas,
    notaDaAvaliacao, media, nomeDaEquipe, dadosParaJurado, anexosParaJurado,
    montarRanking, coordenaEvento, podeJulgar, integrantes, STATUS_AVALIAVEIS
};