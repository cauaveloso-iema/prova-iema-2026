// Usa token, escapeHTML e gerarAvatarSVG de coordenacao-patio.js.
// O que os componentes da Gestão Geral (assinatura e impressão) esperam encontrar na página
const estadoSessaoAssinaturaAluno = { armario: { sessaoId: null, assinaturaCapturada: null } };
let __inlineCanvasAlunoState = { ctx: null, canvas: null, wrapper: null, placeholder: null, desenhando: false, temAssinatura: false, lastX: 0, lastY: 0, inicializado: false, modulo: null };
window.gestaoGeral = window; // os botões do modal chamam gestaoGeral.funcao()
const safeGet = id => document.getElementById(id);
const gerarUUID = () => crypto.randomUUID();
const notificar = msg => mostrarToastPatio(msg);
const getCfg = () => ({ nomeAmigavel: 'Vínculo de Armário', tipo: 'armario' });
const copiarLinkAssinatura = url => navigator.clipboard.writeText(url).then(() => notificar('Link copiado'), () => prompt('Copie o link:', url));
// Usado no nome do arquivo CSV (gerarBaixarCSV, em exportacao.js)
function getDataLocalISO(d = new Date()) { return d.toLocaleDateString('en-CA'); }