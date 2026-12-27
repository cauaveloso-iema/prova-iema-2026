// estado usado pelos módulos de participantes
let __perfisCache = { dados: null, timestamp: 0 };
const PERFIS_CACHE_TTL_MS = 60 * 1000;
let __participantesAtendimento = [];
let __perfisDisponiveis = [];
let __contadorParticipanteId = 0;
const __fetchesAtivos = new Map();
let __inlineCanvasStatePart = { ctx: null, canvas: null, wrapper: null, placeholder: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false, participanteId: null };
function __fetchComAbort(chave, url, opcoes = {}) {
    if (__fetchesAtivos.has(chave)) {
        try { __fetchesAtivos.get(chave).abort(); } catch (e) {}
    }
    const controller = new AbortController();
    __fetchesAtivos.set(chave, controller);
    return fetch(url, { ...opcoes, signal: controller.signal }).finally(() => {
        if (__fetchesAtivos.get(chave) === controller) {
            __fetchesAtivos.delete(chave);
        }
    });
}
function participantesParaEnvio() {
    return __participantesAtendimento.map(p => ({
        usuarioId: p.usuarioId, usuarioNome: p.usuarioNome, usuarioMatricula: p.usuarioMatricula, usuarioFoto: p.usuarioFoto,
        tipo: p.tipo, tipoLabel: p.tipoLabel, turma: p.usuarioTurma || null, eixo: p.usuarioEixo || null,
        filtroValor: p.filtroValor, precisaAssinatura: p.precisaAssinatura, assinaturaBase64: p.assinaturaCapturada || null, sessaoId: p.sessaoId
    }));
}
function notificar(msg, tipo = 'success') { mostrarToastConcluido(msg, tipo); }