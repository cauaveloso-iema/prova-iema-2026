// ============================================================================
// SERVIÇO DE TEMAS COMEMORATIVOS (estilo "doodle")
// Arquivo: services/tema-comemorativo-service.js
//
// A configuração fica na coleção Config, chave "sistema.temasComemorativos":
//   {
//     habilitado: false,              // liga/desliga geral (desligado = nada aparece)
//     modo: 'automatico',             // 'automatico' (pelo calendário) | 'manual' (admin escolhe)
//     temaManual: null,               // id do tema, quando modo = 'manual'
//     temasDesativados: [...],        // datas que o admin NÃO quer no modo automático
//                                     //   (lista de "desligados": datas novas entram sozinhas)
//     acessorio: true,                // enfeite na logo
//     guirlanda: true,                // faixa / bandeirinhas / luzes no topo da página
//     particulas: true,               // animação de abertura (neve/confete), UMA vez por dia
//     mensagem: true,                 // aviso discreto com a saudação ("Feliz Natal!")
//     mensagemPersonalizada: ''       // texto próprio da escola (substitui a frase padrão)
//   }
//
// Compatibilidade: configs antigas (que guardavam "temasAtivos") são migradas
// automaticamente na leitura — nada precisa ser feito no banco.
// ============================================================================
const mongoose = require('mongoose');

const CHAVE = 'sistema.temasComemorativos';
const TTL_MS = 60 * 1000;
const MAX_MENSAGEM = 160;
const caches = new Map(); // um por escola

// Ordem = prioridade quando duas datas se sobrepõem
// (ex.: Ano Novo vence o Natal em 27/12; Dia do Estudante vence o Dia dos Pais).
// - janela: texto mostrado no painel do admin
// - mes: mês em que costuma começar (só para ordenar a lista no painel)
// - categoria: 'data' (comemoração) | 'campanha' (conscientização, ocupa o mês todo)
// - padraoDesligado: campanhas nascem desligadas; o admin liga se quiser
const TEMAS = [
  { id: 'ano_novo',          nome: 'Ano Novo',                       emoji: '🎆', mes: 1,  categoria: 'data',     janela: '27/12 a 05/01' },
  { id: 'natal',             nome: 'Natal',                          emoji: '🎄', mes: 12, categoria: 'data',     janela: '01/12 a 26/12' },
  { id: 'consciencia_negra', nome: 'Consciência Negra',              emoji: '✊🏾', mes: 11, categoria: 'data',     janela: '17/11 a 20/11' },
  { id: 'republica',         nome: 'Proclamação da República',       emoji: '🇧🇷', mes: 11, categoria: 'data',     janela: '11/11 a 16/11' },
  { id: 'dia_do_professor',  nome: 'Dia do Professor',               emoji: '🍎', mes: 10, categoria: 'data',     janela: '13/10 a 15/10' },
  { id: 'dia_das_criancas',  nome: 'Dia das Crianças',               emoji: '🎈', mes: 10, categoria: 'data',     janela: '05/10 a 12/10' },
  { id: 'sao_luis',          nome: 'Aniversário de São Luís',        emoji: '🏙️', mes: 9,  categoria: 'data',     janela: '08/09' },
  { id: 'independencia',     nome: 'Independência do Brasil',        emoji: '🇧🇷', mes: 9,  categoria: 'data',     janela: '01/09 a 07/09' },
  { id: 'dia_da_arvore',     nome: 'Dia da Árvore',                  emoji: '🌳', mes: 9,  categoria: 'data',     janela: '19/09 a 21/09' },
  { id: 'folclore',          nome: 'Dia do Folclore',                emoji: '🥁', mes: 8,  categoria: 'data',     janela: '20/08 a 22/08' },
  { id: 'dia_do_estudante',  nome: 'Dia do Estudante',               emoji: '🎓', mes: 8,  categoria: 'data',     janela: '09/08 a 11/08' },
  { id: 'dia_dos_pais',      nome: 'Dia dos Pais',                   emoji: '👔', mes: 8,  categoria: 'data',     janela: 'Semana do 2º domingo de agosto' },
  { id: 'adesao_maranhao',   nome: 'Adesão do Maranhão',             emoji: '⭐', mes: 7,  categoria: 'data',     janela: '25/07 a 28/07' },
  { id: 'meio_ambiente',     nome: 'Dia do Meio Ambiente',           emoji: '🌎', mes: 6,  categoria: 'data',     janela: '03/06 a 05/06' },
  { id: 'festa_junina',      nome: 'Festa Junina',                   emoji: '🎪', mes: 6,  categoria: 'data',     janela: '01/06 a 30/06' },
  { id: 'dia_das_maes',      nome: 'Dia das Mães',                   emoji: '💐', mes: 5,  categoria: 'data',     janela: 'Semana do 2º domingo de maio' },
  { id: 'dia_do_trabalhador',nome: 'Dia do Trabalhador',             emoji: '🛠️', mes: 4,  categoria: 'data',     janela: '28/04 a 01/05' },
  { id: 'pascoa',            nome: 'Páscoa',                         emoji: '🐰', mes: 4,  categoria: 'data',     janela: 'Semana Santa até o Domingo de Páscoa' },
  { id: 'dia_do_livro',      nome: 'Dia Mundial do Livro',           emoji: '📚', mes: 4,  categoria: 'data',     janela: '22/04 a 24/04' },
  { id: 'tiradentes',        nome: 'Tiradentes',                     emoji: '🇧🇷', mes: 4,  categoria: 'data',     janela: '20/04 a 21/04' },
  { id: 'povos_indigenas',   nome: 'Dia dos Povos Indígenas',        emoji: '🌿', mes: 4,  categoria: 'data',     janela: '15/04 a 19/04' },
  { id: 'combate_bullying',  nome: 'Combate ao Bullying',            emoji: '🤝', mes: 4,  categoria: 'data',     janela: '06/04 a 07/04' },
  { id: 'dia_da_agua',       nome: 'Dia Mundial da Água',            emoji: '💧', mes: 3,  categoria: 'data',     janela: '20/03 a 22/03' },
  { id: 'dia_da_mulher',     nome: 'Dia Internacional da Mulher',    emoji: '🌸', mes: 3,  categoria: 'data',     janela: '06/03 a 08/03' },
  { id: 'carnaval',          nome: 'Carnaval',                       emoji: '🎭', mes: 2,  categoria: 'data',     janela: 'Semana anterior até a Quarta-feira de Cinzas' },
  { id: 'setembro_amarelo',  nome: 'Setembro Amarelo',               emoji: '🎗️', mes: 9,  categoria: 'campanha', janela: 'Setembro inteiro',  padraoDesligado: true },
  { id: 'outubro_rosa',      nome: 'Outubro Rosa',                   emoji: '🎗️', mes: 10, categoria: 'campanha', janela: 'Outubro inteiro',   padraoDesligado: true },
  { id: 'novembro_azul',     nome: 'Novembro Azul',                  emoji: '🎗️', mes: 11, categoria: 'campanha', janela: 'Novembro inteiro',  padraoDesligado: true }
];
const IDS = TEMAS.map(t => t.id);
const IDS_PADRAO_DESLIGADO = TEMAS.filter(t => t.padraoDesligado).map(t => t.id);

// Temas que já existiam antes da expansão do calendário (usado só na migração)
const IDS_LEGADOS = [
  'ano_novo', 'natal', 'pascoa', 'dia_das_maes', 'festa_junina',
  'dia_dos_pais', 'independencia', 'dia_das_criancas', 'dia_do_professor'
];

const PADRAO = {
  habilitado: false,
  modo: 'automatico',
  temaManual: null,
  temasDesativados: [...IDS_PADRAO_DESLIGADO],
  temasAtivos: IDS.filter(id => !IDS_PADRAO_DESLIGADO.includes(id)),
  acessorio: true,
  guirlanda: true,
  particulas: true,
  mensagem: true,
  mensagemPersonalizada: ''
};

// bruto: o que veio do cliente ou do banco.
// doBanco: true quando veio do banco (ativa a migração de configs antigas).
function normalizar(bruto, doBanco = false) {
  const b = bruto && typeof bruto === 'object' ? bruto : {};

  let desativados;
  if (Array.isArray(b.temasDesativados)) {
    desativados = b.temasDesativados.filter(id => IDS.includes(id));
  } else if (Array.isArray(b.temasAtivos)) {
    const ativos = b.temasAtivos.filter(id => IDS.includes(id));
    desativados = doBanco
      // config antiga: respeita o que o admin tinha desligado; datas novas entram com o padrão
      ? IDS_LEGADOS.filter(id => !ativos.includes(id)).concat(IDS_PADRAO_DESLIGADO)
      // vindo do painel: a lista marcada é a verdade
      : IDS.filter(id => !ativos.includes(id));
  } else {
    desativados = [...IDS_PADRAO_DESLIGADO];
  }
  desativados = [...new Set(desativados)];

  const mensagemPersonalizada = typeof b.mensagemPersonalizada === 'string'
    ? b.mensagemPersonalizada.replace(/\s+/g, ' ').trim().slice(0, MAX_MENSAGEM)
    : '';

  return {
    habilitado: b.habilitado === true,
    modo: b.modo === 'manual' ? 'manual' : 'automatico',
    temaManual: IDS.includes(b.temaManual) ? b.temaManual : null,
    temasDesativados: desativados,
    temasAtivos: IDS.filter(id => !desativados.includes(id)),
    acessorio: b.acessorio !== false,
    guirlanda: b.guirlanda !== false,
    particulas: b.particulas !== false,
    mensagem: b.mensagem !== false,
    mensagemPersonalizada
  };
}

function getConfigModel() {
  return mongoose.model('Config'); // registrado pelo server.js
}

async function obterConfig(forcar = false) {
  const escola = require('./tenant').atual() || 'todas';
  const cache = caches.get(escola);
  if (!forcar && cache && cache.expira > Date.now()) return cache.valor;
  let valor;
  try {
    const doc = await getConfigModel().findOne({ chave: CHAVE }).lean();
    valor = doc ? normalizar(doc.valor, true) : normalizar(PADRAO);
  } catch (e) {
    valor = normalizar(PADRAO);
  }
  caches.set(escola, { valor, expira: Date.now() + TTL_MS });
  return valor;
}

function invalidarCache() {
  caches.clear();
}

async function salvarConfig(entrada, userId) {
  const cfg = normalizar(entrada);
  if (cfg.habilitado && cfg.modo === 'manual' && !cfg.temaManual) {
    throw new Error('Escolha o tema que será exibido no modo manual.');
  }
  await getConfigModel().findOneAndUpdate(
    { chave: CHAVE },
    {
      $set: {
        valor: cfg, tipo: 'object', categoria: 'aparencia',
        descricao: 'Temas comemorativos (decoração das páginas em datas especiais)',
        publico: true, atualizadoPor: userId, atualizadoEm: new Date()
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  invalidarCache();
  return cfg;
}

// ---------- Calendário ----------
// Data de hoje no fuso de Brasília, como { ano, mes (1-12), dia }
function hojeBR(agora = new Date()) {
  const [ano, mes, dia] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(agora).split('-').map(n => parseInt(n, 10));
  return { ano, mes, dia };
}

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher)
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(ano, mes - 1, dia);
}

// Segundo domingo de um mês (UTC, meia-noite)
function segundoDomingo(ano, mes) {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1));
  const diaSemana = primeiro.getUTCDay(); // 0 = domingo
  const primeiroDomingo = 1 + ((7 - diaSemana) % 7);
  return Date.UTC(ano, mes - 1, primeiroDomingo + 7);
}

const DIA_MS = 24 * 60 * 60 * 1000;

// md = mês*100 + dia (ex.: 1226). Aceita intervalo que vira o ano (1227 → 105).
function noIntervalo(md, ini, fim) {
  return ini <= fim ? (md >= ini && md <= fim) : (md >= ini || md <= fim);
}

function temaDoCalendario(hoje) {
  const { ano, mes, dia } = hoje;
  const t = Date.UTC(ano, mes - 1, dia);
  const md = mes * 100 + dia;
  const pas = pascoa(ano);
  const maes = segundoDomingo(ano, 5);
  const pais = segundoDomingo(ano, 8);
  const naSemanaAte = (alvo) => t >= alvo - 7 * DIA_MS && t <= alvo;

  return {
    ano_novo:          noIntervalo(md, 1227, 105),
    natal:             noIntervalo(md, 1201, 1226),
    consciencia_negra: noIntervalo(md, 1117, 1120),
    republica:         noIntervalo(md, 1111, 1116),
    dia_do_professor:  noIntervalo(md, 1013, 1015),
    dia_das_criancas:  noIntervalo(md, 1005, 1012),
    sao_luis:          md === 908,
    independencia:     noIntervalo(md, 901, 907),
    dia_da_arvore:     noIntervalo(md, 919, 921),
    folclore:          noIntervalo(md, 820, 822),
    dia_do_estudante:  noIntervalo(md, 809, 811),
    dia_dos_pais:      naSemanaAte(pais),
    adesao_maranhao:   noIntervalo(md, 725, 728),
    meio_ambiente:     noIntervalo(md, 603, 605),
    festa_junina:      noIntervalo(md, 601, 630),
    dia_das_maes:      naSemanaAte(maes),
    dia_do_trabalhador:noIntervalo(md, 428, 501),
    pascoa:            naSemanaAte(pas),
    dia_do_livro:      noIntervalo(md, 422, 424),
    tiradentes:        noIntervalo(md, 420, 421),
    povos_indigenas:   noIntervalo(md, 415, 419),
    combate_bullying:  noIntervalo(md, 406, 407),
    dia_da_agua:       noIntervalo(md, 320, 322),
    dia_da_mulher:     noIntervalo(md, 306, 308),
    // Carnaval: da segunda-feira da semana anterior até a Quarta-feira de Cinzas
    carnaval:          t >= pas - 55 * DIA_MS && t <= pas - 46 * DIA_MS,
    setembro_amarelo:  mes === 9,
    outubro_rosa:      mes === 10,
    novembro_azul:     mes === 11
  };
}

// Resolve qual tema aparece agora (ou null)
async function temaAtual({ agora = new Date(), config } = {}) {
  const cfg = config || await obterConfig();
  if (!cfg.habilitado) return { cfg, tema: null, origem: 'desligado' };

  if (cfg.modo === 'manual') {
    const t = TEMAS.find(x => x.id === cfg.temaManual);
    return { cfg, tema: t || null, origem: 'manual' };
  }
  const regras = temaDoCalendario(hojeBR(agora));
  const achado = TEMAS.find(t => regras[t.id] && cfg.temasAtivos.includes(t.id));
  return { cfg, tema: achado || null, origem: 'calendario' };
}

module.exports = {
  CHAVE, TEMAS, IDS, PADRAO, MAX_MENSAGEM,
  normalizar, obterConfig, invalidarCache, salvarConfig, temaAtual,
  _interno: { pascoa, segundoDomingo, temaDoCalendario, hojeBR }
};