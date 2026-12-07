// ============================================================================
// TEMAS COMEMORATIVOS
// Arquivo: frontend/js/tema-comemorativo.js
//
// Para usar numa página, basta UMA linha no <head> (ou antes do </body>):
//     <script src="/js/tema-comemorativo.js" defer></script>
//
// - Pergunta ao servidor (/api/tema-comemorativo) se há tema ativo. Se o admin não
//   habilitou em Configurações > Temas Comemorativos, NÃO faz nada.
// - O que aparece (cada parte pode ser desligada pelo admin):
//     1) enfeite na logo (chapéu de Natal, laço, bandeira...)
//     2) faixa decorativa no topo, com movimento suave: luzes que piscam alternadas,
//        bandeirinhas que balançam ao vento ou uma fita discreta com um brilho que passa
//     3) ABERTURA, uma única vez por dia em cada navegador:
//          - animação curta (neve, confete, corações ou folhas) que dura poucos segundos
//          - aviso com a saudação ("Feliz Natal!"), que some sozinho
//   Depois da abertura a página fica limpa, só com a faixa e o enfeite na logo
//   (o enfeite da logo também se mexe de leve).
// - Logo: o script procura  [data-tema-logo], .brand-logo, .mobile-menu-logo .logo-icon.
//   Em outra página, marque o elemento da logo com  data-tema-logo.
// - Pré-visualizar sem mexer na configuração:  qualquer-pagina.html?temaPreview=natal
//   (use ?temaPreview=off para ver sem decoração). O preview sempre repete a abertura.
// - Respeita "reduzir movimento" do sistema, não aparece em impressão nem em iframes.
// ============================================================================
(function () {
    'use strict';
    if (window.__temaComemorativoCarregado) return;
    window.__temaComemorativoCarregado = true;
    if (window.self !== window.top) return; // páginas dentro de iframe: quem cuida é a página de fora

    var URL_API = '/api/tema-comemorativo';
    var CACHE_KEY = 'tema_comemorativo_cache';
    var CACHE_MS = 5 * 60 * 1000;
    var OPT_OUT_KEY = 'tema_comemorativo_off';
    var VISTO_PREFIXO = 'tema_comemorativo_visto_';
    var SELETOR_LOGO = '[data-tema-logo], .brand-logo, .mobile-menu-logo .logo-icon';
    var DURACAO_AVISO_MS = 10000;

    var REDUZIDO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ------------------------------------------------------------------------
    // ENFEITES (SVG 64x64). Cada função devolve o SVG já pronto.
    // ------------------------------------------------------------------------
    var SVG = function (corpo) {
        return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" focusable="false">' + corpo + '</svg>';
    };

    var ENF = {
        chapeuNatal: SVG(
            '<path d="M6 46C9 22 28 6 54 14 47 19 45 29 47 46Z" fill="#dc2626"/>' +
            '<path d="M6 46C9 22 28 6 54 14 49 20 31 24 23 46Z" fill="#ef4444" opacity=".6"/>' +
            '<rect x="2" y="42" width="56" height="14" rx="7" fill="#fff" stroke="#e5e7eb"/>' +
            '<circle cx="54" cy="14" r="7" fill="#fff" stroke="#e5e7eb"/>'),
        chapeuAnoNovo: SVG(
            '<path d="M32 6 52 54H12Z" fill="#f59e0b"/>' +
            '<path d="M27 20h10l3 8H24Z" fill="#fef3c7"/><path d="M21 36h22l3 9H18Z" fill="#fef3c7"/>' +
            '<circle cx="32" cy="6" r="5" fill="#ef4444"/>' +
            '<rect x="9" y="52" width="46" height="6" rx="3" fill="#b45309"/>'),
        chapeuJunino: SVG(
            '<ellipse cx="32" cy="46" rx="30" ry="10" fill="#fcd34d"/>' +
            '<path d="M15 45C15 20 49 20 49 45Z" fill="#fbbf24"/>' +
            '<path d="M15.5 37h33l.5 6H15Z" fill="#ef4444"/>' +
            '<path d="M8 47c14 9 34 9 48 0" stroke="#d97706" stroke-width="2" fill="none"/>'),
        capelo: SVG(
            '<path d="M32 10 2 24l30 14 30-14Z" fill="#1e293b"/>' +
            '<path d="M14 32v12c0 5 36 5 36 0V32l-18 8Z" fill="#334155"/>' +
            '<path d="M56 27v17" stroke="#facc15" stroke-width="2.5" stroke-linecap="round"/>' +
            '<circle cx="56" cy="46" r="3" fill="#facc15"/>'),
        orelhas: SVG(
            '<ellipse cx="23" cy="26" rx="8" ry="21" transform="rotate(-10 23 26)" fill="#fff" stroke="#d1d5db" stroke-width="2"/>' +
            '<ellipse cx="23" cy="28" rx="4" ry="14" transform="rotate(-10 23 28)" fill="#f9a8d4"/>' +
            '<ellipse cx="42" cy="26" rx="8" ry="21" transform="rotate(10 42 26)" fill="#fff" stroke="#d1d5db" stroke-width="2"/>' +
            '<ellipse cx="42" cy="28" rx="4" ry="14" transform="rotate(10 42 28)" fill="#f9a8d4"/>'),
        gravata: SVG(
            '<path d="M3 16 27 32 3 48Z" fill="#2563eb"/><path d="M61 16 37 32 61 48Z" fill="#2563eb"/>' +
            '<rect x="25" y="25" width="14" height="14" rx="3" fill="#1e3a8a"/>'),
        bandeira: SVG(
            '<rect x="4" y="6" width="3" height="56" rx="1.5" fill="#9ca3af"/>' +
            '<rect x="7" y="8" width="52" height="36" rx="3" fill="#16a34a"/>' +
            '<path d="M33 11 55 26 33 41 11 26Z" fill="#facc15"/><circle cx="33" cy="26" r="9" fill="#1d4ed8"/>' +
            '<path d="M24.5 24.5Q33 21.5 41.5 28" stroke="#fff" stroke-width="1.6" fill="none"/>'),
        baloes: SVG(
            '<ellipse cx="18" cy="20" rx="11" ry="14" fill="#ef4444"/><ellipse cx="34" cy="14" rx="11" ry="14" fill="#3b82f6"/>' +
            '<ellipse cx="49" cy="22" rx="10" ry="13" fill="#facc15"/>' +
            '<path d="M18 34Q24 48 32 61M34 28Q34 44 32 61M49 35Q40 48 32 61" stroke="#9ca3af" stroke-width="1.5" fill="none"/>'),
        maca: SVG(
            '<path d="M32 18C20 8 6 18 8 34c2 16 14 26 24 22 10 4 22-6 24-22C58 18 44 8 32 18Z" fill="#ef4444"/>' +
            '<path d="M32 18C32 12 34 8 38 5" stroke="#78350f" stroke-width="3" fill="none" stroke-linecap="round"/>' +
            '<path d="M36 12C42 4 52 6 52 6 52 6 50 16 40 16Z" fill="#22c55e"/>'),
        mascara: SVG(
            '<path d="M4 26c10-9 46-9 56 0-1 14-9 24-18 24-6 0-7-7-10-7s-4 7-10 7C13 50 5 40 4 26Z" fill="#7c3aed"/>' +
            '<ellipse cx="20" cy="31" rx="7" ry="5" fill="#fff"/><ellipse cx="44" cy="31" rx="7" ry="5" fill="#fff"/>' +
            '<path d="M4 26c10-9 46-9 56 0" stroke="#facc15" stroke-width="3" fill="none"/>' +
            '<path d="M52 20c4-8 8-12 10-14M46 18c1-8 4-12 6-14" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" fill="none"/>'),
        gota: SVG(
            '<path d="M32 4C22 20 14 29 14 40a18 18 0 0 0 36 0C50 29 42 20 32 4Z" fill="#38bdf8"/>' +
            '<path d="M22 42a10 10 0 0 0 8 10" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>'),
        pena: SVG(
            '<path d="M52 6C26 8 10 26 10 56 18 50 24 44 30 36c10-2 18-12 22-30Z" fill="#dc2626"/>' +
            '<path d="M12 54C24 40 36 26 48 12" stroke="#fff" stroke-width="2" opacity=".7" fill="none"/>' +
            '<path d="M52 6C26 8 10 26 10 56 18 50 24 44 30 36c10-2 18-12 22-30Z" transform="translate(9 8) scale(.84)" fill="#f59e0b" opacity=".95"/>'),
        livro: SVG(
            '<path d="M32 16C24 10 12 10 4 14v38c8-4 20-4 28 2 8-6 20-6 28-2V14c-8-4-20-4-28 2Z" fill="#fff" stroke="#6366f1" stroke-width="3" stroke-linejoin="round"/>' +
            '<path d="M32 16v38" stroke="#6366f1" stroke-width="3"/>' +
            '<path d="M11 22c6-1 12 0 17 2M11 30c6-1 12 0 17 2M36 24c5-2 11-3 17-2M36 32c5-2 11-3 17-2" stroke="#c7d2fe" stroke-width="2" stroke-linecap="round"/>'),
        engrenagem: SVG(
            [0, 45, 90, 135].map(function (a) {
                return '<rect x="27" y="3" width="10" height="58" rx="3" transform="rotate(' + a + ' 32 32)" fill="#2563eb"/>';
            }).join('') +
            '<circle cx="32" cy="32" r="19" fill="#2563eb"/><circle cx="32" cy="32" r="8" fill="#fff"/>'),
        globo: SVG(
            '<circle cx="32" cy="32" r="26" fill="#38bdf8"/>' +
            '<path d="M18 20c6-6 14-4 16 2s-6 8-4 14-10 6-12 0-6-10 0-16Z" fill="#22c55e"/>' +
            '<path d="M40 36c6-2 12 2 10 8s-8 8-12 4-4-10 2-12Z" fill="#22c55e"/>'),
        folha: SVG(
            '<path d="M12 52C8 28 24 8 54 8c2 30-14 46-38 44Z" fill="#22c55e"/>' +
            '<path d="M12 52C26 38 36 28 48 16" stroke="#166534" stroke-width="2.5" fill="none" stroke-linecap="round"/>'),
        pandeiro: SVG(
            '<circle cx="32" cy="32" r="26" fill="#f59e0b"/><circle cx="32" cy="32" r="19" fill="#fef3c7"/>' +
            '<g fill="#92400e"><circle cx="58" cy="32" r="3"/><circle cx="50.4" cy="50.4" r="3"/><circle cx="32" cy="58" r="3"/>' +
            '<circle cx="13.6" cy="50.4" r="3"/><circle cx="6" cy="32" r="3"/><circle cx="13.6" cy="13.6" r="3"/>' +
            '<circle cx="32" cy="6" r="3"/><circle cx="50.4" cy="13.6" r="3"/></g>' +
            '<path d="M22 32h20M32 22v20" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>'),
        azulejo: SVG(
            '<rect x="6" y="6" width="52" height="52" rx="6" fill="#fff" stroke="#1d4ed8" stroke-width="3"/>' +
            '<g fill="#1d4ed8"><path d="M9 9h16A16 16 0 0 1 9 25Z"/><path d="M55 9v16A16 16 0 0 1 39 9Z"/>' +
            '<path d="M9 55V39a16 16 0 0 1 16 16Z"/><path d="M55 55H39a16 16 0 0 1 16-16Z"/>' +
            '<path d="M32 22 42 32 32 42 22 32Z"/></g>'),
        coracao: function (cor) {
            return SVG('<path d="M32 56C10 40 6 28 6 20a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 8-4 20-26 36Z" fill="' + cor + '"/>' +
                '<path d="M14 20a8 8 0 0 1 8-8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>');
        },
        flor: function (petala, centro) {
            return SVG('<g fill="' + petala + '"><circle cx="32" cy="14" r="12"/><circle cx="51" cy="28" r="12"/><circle cx="44" cy="51" r="12"/>' +
                '<circle cx="20" cy="51" r="12"/><circle cx="13" cy="28" r="12"/></g><circle cx="32" cy="35" r="10" fill="' + centro + '"/>');
        },
        estrela: function (cor, borda) {
            return SVG('<path d="M32 5l7.6 15.4 17 2.5-12.3 12 2.9 16.9L32 43.8 16.8 51.8l2.9-16.9-12.3-12 17-2.5Z" fill="' + cor + '" stroke="' + borda + '" stroke-width="3" stroke-linejoin="round"/>');
        },
        laco: function (cor) {
            return SVG('<path d="M24 54 40 24C46 12 36 4 28 8 20 12 22 24 28 30L44 54" fill="none" stroke="' + cor + '" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>');
        }
    };

    // ------------------------------------------------------------------------
    // CATÁLOGO DE TEMAS
    //   titulo/texto: saudação exibida no aviso
    //   cor: cor de destaque do aviso
    //   acessorio.pos: chapeu | orelhas | canto | base
    //   guirlanda.tipo: luzes | bandeirinhas | fita
    //   particulas.tipo: neve | confete | coracao | folhas | nenhum
    // ------------------------------------------------------------------------
    var FESTA = ['#6366f1', '#0ea5e9', '#22c55e', '#f59e0b', '#ec4899'];

    var TEMAS = {
        natal: {
            nome: 'Natal', emoji: '🎄', cor: '#dc2626',
            titulo: 'Feliz Natal!', texto: 'Que a paz e a união estejam com toda a nossa comunidade escolar.',
            acessorio: { pos: 'chapeu', svg: ENF.chapeuNatal },
            guirlanda: { tipo: 'luzes', cores: ['#ef4444', '#22c55e', '#f59e0b', '#3b82f6'] },
            particulas: { tipo: 'neve', cores: ['#ffffff', '#e0f2fe', '#bae6fd'] }
        },
        ano_novo: {
            nome: 'Ano Novo', emoji: '🎆', cor: '#f59e0b',
            titulo: 'Feliz Ano Novo!', texto: 'Que o novo ano traga aprendizado, conquistas e muita realização.',
            acessorio: { pos: 'chapeu', svg: ENF.chapeuAnoNovo },
            guirlanda: { tipo: 'luzes', cores: ['#fbbf24', '#f8fafc', '#f59e0b', '#fde68a'] },
            particulas: { tipo: 'confete', cores: ['#fbbf24', '#f59e0b', '#d1d5db', '#fde68a', '#60a5fa'] }
        },
        carnaval: {
            nome: 'Carnaval', emoji: '🎭', cor: '#7c3aed',
            titulo: 'Bom Carnaval!', texto: 'Aproveite com alegria, respeito e cuidado.',
            acessorio: { pos: 'canto', svg: ENF.mascara },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#7c3aed', '#f59e0b', '#10b981', '#ec4899', '#3b82f6'] },
            particulas: { tipo: 'confete', cores: ['#7c3aed', '#f59e0b', '#10b981', '#ec4899', '#3b82f6'] }
        },
        dia_da_mulher: {
            nome: 'Dia Internacional da Mulher', emoji: '🌸', cor: '#8b5cf6',
            titulo: 'Dia Internacional da Mulher', texto: 'Nosso reconhecimento às mulheres que constroem a educação todos os dias.',
            acessorio: { pos: 'canto', svg: ENF.flor('#a78bfa', '#fde047') },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#a78bfa', '#c4b5fd', '#f0abfc', '#ddd6fe'] },
            particulas: { tipo: 'coracao', cores: ['#c4b5fd', '#ddd6fe', '#f0abfc'] }
        },
        dia_da_agua: {
            nome: 'Dia Mundial da Água', emoji: '💧', cor: '#0ea5e9',
            titulo: 'Dia Mundial da Água', texto: 'Cada gota conta. Vamos cuidar de um recurso essencial para a vida.',
            acessorio: { pos: 'canto', svg: ENF.gota },
            guirlanda: { tipo: 'fita', cores: ['#0ea5e9', '#38bdf8', '#7dd3fc'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        combate_bullying: {
            nome: 'Combate ao Bullying', emoji: '🤝', cor: '#f97316',
            titulo: 'Dia de Combate ao Bullying', texto: 'Respeito e empatia começam em cada um de nós.',
            acessorio: { pos: 'canto', svg: ENF.coracao('#f97316') },
            guirlanda: { tipo: 'fita', cores: ['#f97316', '#fb923c', '#fdba74'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        pascoa: {
            nome: 'Páscoa', emoji: '🐰', cor: '#ec4899',
            titulo: 'Feliz Páscoa!', texto: 'Que seja um tempo de renovação, afeto e esperança.',
            acessorio: { pos: 'orelhas', svg: ENF.orelhas },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#f9a8d4', '#93c5fd', '#86efac', '#fde68a', '#c4b5fd'] },
            particulas: { tipo: 'confete', cores: ['#fbcfe8', '#bfdbfe', '#bbf7d0', '#fde68a', '#ddd6fe'] }
        },
        povos_indigenas: {
            nome: 'Dia dos Povos Indígenas', emoji: '🌿', cor: '#dc2626',
            titulo: 'Dia dos Povos Indígenas', texto: 'Respeito e valorização das culturas originárias do Brasil.',
            acessorio: { pos: 'canto', svg: ENF.pena },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#dc2626', '#f59e0b', '#16a34a', '#1f2937'] },
            particulas: { tipo: 'folhas', cores: ['#16a34a', '#22c55e', '#65a30d'] }
        },
        tiradentes: {
            nome: 'Tiradentes', emoji: '🇧🇷', cor: '#16a34a',
            titulo: 'Dia de Tiradentes', texto: 'Uma data para refletir sobre cidadania e liberdade.',
            acessorio: { pos: 'canto', svg: ENF.estrela('#16a34a', '#facc15') },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#16a34a', '#facc15', '#1d4ed8'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        dia_do_livro: {
            nome: 'Dia Mundial do Livro', emoji: '📚', cor: '#6366f1',
            titulo: 'Dia Mundial do Livro', texto: 'Ler abre portas. Que tal começar um novo livro hoje?',
            acessorio: { pos: 'canto', svg: ENF.livro },
            guirlanda: { tipo: 'fita', cores: ['#6366f1', '#8b5cf6', '#a5b4fc'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        dia_do_trabalhador: {
            nome: 'Dia do Trabalhador', emoji: '🛠️', cor: '#2563eb',
            titulo: 'Dia do Trabalhador', texto: 'Homenagem a quem faz a nossa escola e o nosso país funcionarem.',
            acessorio: { pos: 'canto', svg: ENF.engrenagem },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#2563eb', '#f59e0b', '#64748b', '#ef4444'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        dia_das_maes: {
            nome: 'Dia das Mães', emoji: '💐', cor: '#ec4899',
            titulo: 'Feliz Dia das Mães!', texto: 'Gratidão e carinho a todas as mães da nossa comunidade.',
            acessorio: { pos: 'canto', svg: ENF.flor('#f472b6', '#fde047') },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#f9a8d4', '#f472b6', '#fbcfe8', '#fda4af'] },
            particulas: { tipo: 'coracao', cores: ['#f9a8d4', '#f472b6', '#fb7185', '#fda4af'] }
        },
        meio_ambiente: {
            nome: 'Dia do Meio Ambiente', emoji: '🌎', cor: '#16a34a',
            titulo: 'Dia do Meio Ambiente', texto: 'Pequenas atitudes diárias ajudam a preservar o nosso planeta.',
            acessorio: { pos: 'canto', svg: ENF.globo },
            guirlanda: { tipo: 'fita', cores: ['#16a34a', '#22c55e', '#86efac'] },
            particulas: { tipo: 'folhas', cores: ['#16a34a', '#22c55e', '#65a30d'] }
        },
        festa_junina: {
            nome: 'Festa Junina', emoji: '🎪', cor: '#f59e0b',
            titulo: 'Viva o São João!', texto: 'Tradição, alegria e cultura popular: bom São João a todos!',
            acessorio: { pos: 'chapeu', svg: ENF.chapeuJunino },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'] },
            particulas: { tipo: 'confete', cores: ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'] }
        },
        adesao_maranhao: {
            nome: 'Adesão do Maranhão', emoji: '⭐', cor: '#dc2626',
            titulo: 'Dia da Adesão do Maranhão', texto: 'Uma data para celebrar a história e a identidade maranhense.',
            acessorio: { pos: 'canto', svg: ENF.estrela('#2563eb', '#dc2626') },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#dc2626', '#f8fafc', '#111827', '#2563eb'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        dia_dos_pais: {
            nome: 'Dia dos Pais', emoji: '👔', cor: '#2563eb',
            titulo: 'Feliz Dia dos Pais!', texto: 'Gratidão a todos os pais e responsáveis que caminham conosco.',
            acessorio: { pos: 'base', svg: ENF.gravata },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#3b82f6', '#1d4ed8', '#93c5fd', '#64748b'] },
            particulas: { tipo: 'confete', cores: ['#3b82f6', '#1d4ed8', '#93c5fd', '#64748b'] }
        },
        dia_do_estudante: {
            nome: 'Dia do Estudante', emoji: '🎓', cor: '#6366f1',
            titulo: 'Feliz Dia do Estudante!', texto: 'Você é o centro da nossa escola. Continue aprendendo e crescendo.',
            acessorio: { pos: 'chapeu', svg: ENF.capelo },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#6366f1', '#0ea5e9', '#22c55e', '#f59e0b'] },
            particulas: { tipo: 'confete', cores: FESTA }
        },
        folclore: {
            nome: 'Dia do Folclore', emoji: '🥁', cor: '#f59e0b',
            titulo: 'Dia do Folclore', texto: 'Celebre as lendas, as danças e as tradições do nosso povo.',
            acessorio: { pos: 'canto', svg: ENF.pandeiro },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#f59e0b', '#16a34a', '#dc2626', '#2563eb', '#a855f7'] },
            particulas: { tipo: 'confete', cores: ['#f59e0b', '#16a34a', '#dc2626', '#2563eb', '#a855f7'] }
        },
        dia_da_arvore: {
            nome: 'Dia da Árvore', emoji: '🌳', cor: '#16a34a',
            titulo: 'Dia da Árvore', texto: 'Plantar e preservar é cuidar do futuro de todos.',
            acessorio: { pos: 'canto', svg: ENF.folha },
            guirlanda: { tipo: 'fita', cores: ['#15803d', '#22c55e', '#86efac'] },
            particulas: { tipo: 'folhas', cores: ['#16a34a', '#22c55e', '#65a30d'] }
        },
        independencia: {
            nome: 'Independência do Brasil', emoji: '🇧🇷', cor: '#16a34a',
            titulo: 'Viva a Independência do Brasil!', texto: 'Sete de Setembro: uma data para celebrar a nossa história e construir o futuro.',
            acessorio: { pos: 'canto', svg: ENF.bandeira },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#16a34a', '#facc15', '#1d4ed8'] },
            particulas: { tipo: 'confete', cores: ['#16a34a', '#facc15', '#1d4ed8', '#22c55e'] }
        },
        sao_luis: {
            nome: 'Aniversário de São Luís', emoji: '🏙️', cor: '#1d4ed8',
            titulo: 'Parabéns, São Luís!', texto: 'Celebrando a nossa ilha, a nossa história e a nossa cultura.',
            acessorio: { pos: 'canto', svg: ENF.azulejo },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#1d4ed8', '#60a5fa', '#f8fafc', '#1e3a8a'] },
            particulas: { tipo: 'confete', cores: ['#1d4ed8', '#60a5fa', '#93c5fd', '#e2e8f0'] }
        },
        setembro_amarelo: {
            nome: 'Setembro Amarelo', emoji: '🎗️', cor: '#f59e0b',
            titulo: 'Setembro Amarelo', texto: 'Conversar salva vidas. Precisando de apoio, procure a escola ou ligue 188 (CVV).',
            acessorio: { pos: 'canto', svg: ENF.laco('#f59e0b') },
            guirlanda: { tipo: 'fita', cores: ['#f59e0b', '#fbbf24', '#fde68a'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        dia_das_criancas: {
            nome: 'Dia das Crianças', emoji: '🎈', cor: '#3b82f6',
            titulo: 'Feliz Dia das Crianças!', texto: 'Que a alegria e a curiosidade acompanhem você sempre.',
            acessorio: { pos: 'canto', svg: ENF.baloes },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899'] },
            particulas: { tipo: 'confete', cores: ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899'] }
        },
        dia_do_professor: {
            nome: 'Dia do Professor', emoji: '🍎', cor: '#ef4444',
            titulo: 'Feliz Dia do Professor!', texto: 'Obrigado por ensinar, inspirar e transformar vidas todos os dias.',
            acessorio: { pos: 'canto', svg: ENF.maca },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#6366f1', '#f59e0b', '#10b981', '#ef4444'] },
            particulas: { tipo: 'confete', cores: ['#6366f1', '#f59e0b', '#10b981', '#ef4444'] }
        },
        outubro_rosa: {
            nome: 'Outubro Rosa', emoji: '🎗️', cor: '#ec4899',
            titulo: 'Outubro Rosa', texto: 'Prevenção e diagnóstico precoce salvam vidas. Cuide-se.',
            acessorio: { pos: 'canto', svg: ENF.laco('#ec4899') },
            guirlanda: { tipo: 'fita', cores: ['#ec4899', '#f472b6', '#f9a8d4'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        republica: {
            nome: 'Proclamação da República', emoji: '🇧🇷', cor: '#16a34a',
            titulo: 'Proclamação da República', texto: '15 de novembro: um convite a refletir sobre cidadania e participação.',
            acessorio: { pos: 'canto', svg: ENF.bandeira },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#16a34a', '#facc15', '#1d4ed8'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        consciencia_negra: {
            nome: 'Consciência Negra', emoji: '✊🏾', cor: '#f59e0b',
            titulo: 'Dia da Consciência Negra', texto: 'Valorizar a história e a cultura negra é construir uma sociedade mais justa.',
            acessorio: { pos: 'canto', svg: ENF.estrela('#f59e0b', '#15803d') },
            guirlanda: { tipo: 'bandeirinhas', cores: ['#15803d', '#f59e0b', '#dc2626', '#111827'] },
            particulas: { tipo: 'nenhum', cores: [] }
        },
        novembro_azul: {
            nome: 'Novembro Azul', emoji: '🎗️', cor: '#3b82f6',
            titulo: 'Novembro Azul', texto: 'Homens, cuidem da saúde: exames preventivos salvam vidas.',
            acessorio: { pos: 'canto', svg: ENF.laco('#3b82f6') },
            guirlanda: { tipo: 'fita', cores: ['#2563eb', '#3b82f6', '#93c5fd'] },
            particulas: { tipo: 'nenhum', cores: [] }
        }
    };

    // ------------------------------------------------------------------------
    // ESTILO (injetado uma vez)
    // ------------------------------------------------------------------------
    function injetarEstilo() {
        if (document.getElementById('tc-estilo')) return;
        var st = document.createElement('style');
        st.id = 'tc-estilo';
        st.textContent =
            // faixa do topo
            '.tc-guirlanda{position:fixed;top:0;left:0;right:0;height:22px;pointer-events:none;z-index:1500;overflow:hidden;' +
                'background-repeat:repeat-x;background-position:0 0;background-size:auto 100%;' +
                'animation:tc-desce .9s cubic-bezier(.2,.8,.2,1) both;}' +
            '.tc-guirlanda.tc-fita{height:4px;background-size:100% 100%;}' +
            '@keyframes tc-desce{from{transform:translateY(-100%);opacity:0}to{transform:none;opacity:1}}' +
            // luzes: duas camadas de lâmpadas acesas (a e b) que se alternam
            '.tc-luz{position:absolute;top:0;left:0;right:0;bottom:0;background-repeat:repeat-x;background-position:0 0;' +
                'background-size:auto 100%;animation:tc-pisca 1.8s ease-in-out infinite;}' +
            '.tc-luz-b{animation-delay:-.9s;}' +
            '@keyframes tc-pisca{0%,35%{opacity:1}50%,85%{opacity:.06}100%{opacity:1}}' +
            // bandeirinhas: cada uma balança presa no fio, em onda (atraso diferente por bandeira)
            '.tc-guirlanda svg{display:block;max-width:none;}' +
            '.tc-flag{transform-box:view-box;animation:tc-balanca 1.6s ease-in-out infinite alternate;}' +
            '@keyframes tc-balanca{from{transform:rotate(-3deg)}to{transform:rotate(8deg)}}' +
            // fita: um brilho discreto atravessa a faixa de tempos em tempos
            '.tc-guirlanda.tc-fita::after{content:"";position:absolute;top:0;bottom:0;left:0;width:30%;' +
                'background:linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent);' +
                'transform:translateX(-100%);animation:tc-brilho-fita 4.5s ease-in-out 1.2s infinite;}' +
            '@keyframes tc-brilho-fita{0%{transform:translateX(-100%)}60%,100%{transform:translateX(340%)}}' +
            '.tc-particulas{position:fixed;top:0;left:0;pointer-events:none;z-index:1400;}' +
            // enfeite na logo
            '.tc-host{position:relative !important;overflow:visible !important;}' +
            '.tc-host img{border-radius:inherit;}' +
            '.tc-acc{position:absolute;display:block;pointer-events:none;z-index:5;line-height:0;' +
                'filter:drop-shadow(0 2px 2px rgba(0,0,0,.18));}' +
            '.tc-acc svg{width:100%;height:100%;display:block;}' +
            '.tc-acc-chapeu{width:74%;aspect-ratio:1;left:-14%;top:-30%;transform:rotate(-14deg);transform-origin:50% 90%;' +
                'animation:tc-acc-chapeu 3.6s ease-in-out infinite;}' +
            '.tc-acc-orelhas{width:74%;aspect-ratio:1;left:13%;top:-42%;transform-origin:50% 85%;' +
                'animation:tc-acc-orelhas 4.2s ease-in-out infinite;}' +
            '.tc-acc-canto{width:56%;aspect-ratio:1;right:-20%;top:-22%;transform:rotate(8deg);' +
                'animation:tc-acc-canto 3.4s ease-in-out infinite;}' +
            '.tc-acc-base{width:60%;aspect-ratio:1;left:20%;bottom:-28%;transform-origin:50% 0;' +
                'animation:tc-acc-base 3.6s ease-in-out infinite;}' +
            '@keyframes tc-acc-chapeu{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(-9deg)}}' +
            '@keyframes tc-acc-orelhas{0%,62%,100%{transform:rotate(0)}68%{transform:rotate(-4deg)}76%{transform:rotate(4deg)}' +
                '84%{transform:rotate(-3deg)}92%{transform:rotate(2deg)}}' +
            '@keyframes tc-acc-canto{0%,100%{transform:rotate(8deg) translateY(0)}50%{transform:rotate(3deg) translateY(-2px)}}' +
            '@keyframes tc-acc-base{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}' +
            // aviso de saudação
            '.tc-aviso{position:fixed;top:80px;left:0;right:0;margin:0 auto;width:max-content;max-width:min(460px,calc(100vw - 24px));' +
                'z-index:1600;display:flex;align-items:center;gap:12px;padding:12px 40px 15px 12px;box-sizing:border-box;' +
                'background:#0f172a;color:#f8fafc;border-radius:14px;overflow:hidden;font-family:inherit;' +
                'box-shadow:0 14px 34px rgba(15,23,42,.30),0 0 0 1px rgba(255,255,255,.07);' +
                'animation:tc-aviso-in .55s cubic-bezier(.2,.8,.2,1) both;}' +
            '.tc-aviso.tc-saindo{animation:tc-aviso-out .3s ease-in forwards;}' +
            '@keyframes tc-aviso-in{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:none}}' +
            '@keyframes tc-aviso-out{to{opacity:0;transform:translateY(-10px)}}' +
            '.tc-aviso-icone{flex:none;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;' +
                'font-size:19px;line-height:1;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1.5px var(--tc-cor,#6366f1);}' +
            '.tc-aviso-corpo{min-width:0;}' +
            '.tc-aviso-corpo strong{display:block;font-size:14.5px;font-weight:600;line-height:1.3;color:#fff;}' +
            '.tc-aviso-corpo span{display:block;margin-top:2px;font-size:12.5px;line-height:1.45;color:#cbd5e1;}' +
            '.tc-aviso-fechar{position:absolute;top:6px;right:6px;width:28px;height:28px;border:0;border-radius:8px;background:transparent;' +
                'color:#94a3b8;font-size:20px;line-height:1;cursor:pointer;}' +
            '.tc-aviso-fechar:hover{background:rgba(255,255,255,.08);color:#fff;}' +
            '.tc-aviso-fechar:focus-visible{outline:2px solid var(--tc-cor,#6366f1);outline-offset:1px;}' +
            '.tc-aviso-tempo{position:absolute;left:0;bottom:0;height:3px;width:100%;background:var(--tc-cor,#6366f1);' +
                'transform-origin:left;animation:tc-tempo ' + DURACAO_AVISO_MS + 'ms linear forwards;}' +
            '.tc-aviso:hover .tc-aviso-tempo,.tc-aviso:focus-within .tc-aviso-tempo{animation-play-state:paused;}' +
            '@keyframes tc-tempo{from{transform:scaleX(1)}to{transform:scaleX(0)}}' +
            '@media (max-width:768px){.tc-guirlanda{height:18px}.tc-guirlanda.tc-fita{height:4px}.tc-aviso{top:64px}}' +
            '@media (prefers-reduced-motion:reduce){.tc-guirlanda,.tc-aviso,.tc-aviso.tc-saindo,.tc-luz,.tc-flag,.tc-acc,' +
                '.tc-guirlanda.tc-fita::after{animation:none}' +
                '.tc-aviso-tempo{display:none}}' +
            '@media print{.tc-guirlanda,.tc-particulas,.tc-acc,.tc-aviso{display:none !important}}';
        document.head.appendChild(st);
    }

    // ------------------------------------------------------------------------
    // FAIXA DO TOPO
    //   luzes / bandeirinhas: SVG repetido, com curva suave entre os pontos de fixação
    //   fita: faixa fina e discreta (usada nas campanhas de conscientização)
    // ------------------------------------------------------------------------
    // altura do cabo no ponto x (parábola de 80px de largura; mesma curva do Bézier do cabo)
    function curva(x) {
        var u = (((x % 80) + 80) % 80) / 80;
        return 2 + 24 * u * (1 - u);
    }

    function dataUrl(svg) {
        return 'url("data:image/svg+xml;utf8,' + encodeURIComponent(svg) + '")';
    }

    // LUZES: 3 camadas com o mesmo desenho de 160x28.
    //   base: fio, soquetes e lâmpadas "apagadas" (sempre visível)
    //   a / b: só as lâmpadas acesas de cada grupo (alternadas); o CSS faz uma piscar enquanto a outra apaga
    function svgLuzes(cores, camada) {
        var p = [];
        if (camada === 'base') {
            p.push('<path d="M0 2Q40 14 80 2Q120 14 160 2" stroke="#475569" stroke-width="1.2" fill="none"/>');
        }
        for (var k = 0; k < 2; k++) {
            [16, 40, 64].forEach(function (dx, j) {
                var n = k * 3 + j, x = k * 80 + dx, y = curva(x), c = cores[n % cores.length];
                var grupo = n % 2 === 0 ? 'a' : 'b';
                if (camada === 'base') {
                    p.push('<rect x="' + (x - 1.8) + '" y="' + (y - 0.5) + '" width="3.6" height="3.6" rx="1" fill="#334155"/>');
                    p.push('<ellipse cx="' + x + '" cy="' + (y + 9.5) + '" rx="3.3" ry="5" fill="' + c + '" opacity=".3"/>');
                } else if (camada === grupo) {
                    p.push('<circle cx="' + x + '" cy="' + (y + 9.5) + '" r="9" fill="' + c + '" opacity=".3"/>');
                    p.push('<ellipse cx="' + x + '" cy="' + (y + 9.5) + '" rx="3.3" ry="5" fill="' + c + '"/>');
                    p.push('<ellipse cx="' + (x - 1) + '" cy="' + (y + 7.8) + '" rx=".9" ry="1.7" fill="#fff" opacity=".7"/>');
                }
            });
        }
        return '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="28" viewBox="0 0 160 28">' + p.join('') + '</svg>';
    }

    // BANDEIRINHAS: um único SVG com a largura da tela, para cada bandeira balançar sozinha
    // (preso no ponto de fixação do fio), com atraso crescente => efeito de onda.
    function svgBandeirinhas(cores, tiles, altura) {
        var A = 28, secoes = tiles * 2, W = secoes * 80, p = [], cabo = 'M0 2';
        for (var q = 0; q < secoes; q++) cabo += 'Q' + (q * 80 + 40) + ' 14 ' + (q * 80 + 80) + ' 2';
        p.push('<path d="' + cabo + '" stroke="#94a3b8" stroke-width="1.2" fill="none"/>');

        for (var s = 0; s < secoes; s++) {
            for (var i = 0; i < 5; i++) {
                var cx = s * 80 + 8 + i * 16, c2 = cores[((s % 2) * 5 + i) % cores.length];
                var xe = cx - 6.5, xd = cx + 6.5, ye = curva(xe), yd = curva(xd), yc = curva(cx), ponta = yc + 15;
                var atraso = ((s * 5 + i) * 0.11 % 3.2).toFixed(2);
                p.push('<g class="tc-flag" style="transform-origin:' + cx + 'px ' + yc.toFixed(2) + 'px;animation-delay:-' + atraso + 's">' +
                    '<path d="M' + xe + ' ' + ye + 'L' + xd + ' ' + yd + 'L' + cx + ' ' + ponta + 'Z" fill="' + c2 + '" stroke="rgba(15,23,42,.18)" stroke-width=".6" stroke-linejoin="round"/>' +
                    '<path d="M' + cx + ' ' + yc + 'L' + xd + ' ' + yd + 'L' + cx + ' ' + ponta + 'Z" fill="#000" opacity=".1"/>' +
                    '</g>');
            }
        }
        var w = Math.round(W * altura / A * 10) / 10;
        return '<svg xmlns="http://www.w3.org/2000/svg" focusable="false" width="' + w + '" height="' + altura + '" viewBox="0 0 ' + W + ' ' + A + '">' + p.join('') + '</svg>';
    }

    var guirlandaEl = null, guirlandaCfg = null, guirlandaTiles = 0, guirlandaAltura = 0, redimensionando = 0;

    function alturaGuirlanda() { // igual ao CSS (22px; 18px em telas até 768px)
        return window.matchMedia && window.matchMedia('(max-width:768px)').matches ? 18 : 22;
    }
    function tilesNecessarios(altura) {
        return Math.ceil(window.innerWidth / (160 * altura / 28)) + 1;
    }
    function montarBandeirinhas() {
        var altura = alturaGuirlanda(), tiles = tilesNecessarios(altura);
        guirlandaAltura = altura; guirlandaTiles = tiles;
        guirlandaEl.innerHTML = svgBandeirinhas(guirlandaCfg.cores, tiles, altura);
    }
    function aoRedimensionar() {
        clearTimeout(redimensionando);
        redimensionando = setTimeout(function () {
            if (!guirlandaEl || guirlandaCfg.tipo !== 'bandeirinhas') return;
            var altura = alturaGuirlanda();
            if (altura !== guirlandaAltura || tilesNecessarios(altura) > guirlandaTiles) montarBandeirinhas();
        }, 200);
    }

    function criarGuirlanda(cfg) {
        var el = document.createElement('div');
        el.className = 'tc-guirlanda tc-' + cfg.tipo;
        el.setAttribute('aria-hidden', 'true');
        guirlandaEl = el; guirlandaCfg = cfg;

        if (cfg.tipo === 'fita') {
            var c = cfg.cores;
            el.style.backgroundImage = 'linear-gradient(90deg,' + c[0] + ',' + (c[1] || c[0]) + ',' + (c[2] || c[0]) + ',' + (c[1] || c[0]) + ',' + c[0] + ')';
        } else if (cfg.tipo === 'luzes') {
            el.style.backgroundImage = dataUrl(svgLuzes(cfg.cores, 'base'));
            ['a', 'b'].forEach(function (g) {
                var luz = document.createElement('div');
                luz.className = 'tc-luz tc-luz-' + g;
                luz.style.backgroundImage = dataUrl(svgLuzes(cfg.cores, g));
                el.appendChild(luz);
            });
        } else { // bandeirinhas
            montarBandeirinhas();
            window.addEventListener('resize', aoRedimensionar);
        }
        document.body.appendChild(el);
    }

    // ------------------------------------------------------------------------
    // ENFEITE NA LOGO
    // ------------------------------------------------------------------------
    function aplicarAcessorios(tema) {
        var hosts = document.querySelectorAll(SELETOR_LOGO);
        hosts.forEach(function (host) {
            if (host.querySelector(':scope > .tc-acc')) return;
            host.classList.add('tc-host');
            var span = document.createElement('span');
            span.className = 'tc-acc tc-acc-' + tema.acessorio.pos;
            span.setAttribute('aria-hidden', 'true');
            span.innerHTML = tema.acessorio.svg;
            host.appendChild(span);
            if (!host.getAttribute('title')) host.setAttribute('title', tema.emoji + ' ' + tema.titulo);
        });
    }

    // ------------------------------------------------------------------------
    // ANIMAÇÃO DE ABERTURA (uma única passada; depois o canvas é removido)
    // ------------------------------------------------------------------------
    function animacaoAbertura(cfg) {
        if (REDUZIDO || !cfg || cfg.tipo === 'nenhum' || !cfg.cores.length) return;
        var canvas = document.createElement('canvas');
        canvas.className = 'tc-particulas';
        canvas.setAttribute('aria-hidden', 'true');
        document.body.appendChild(canvas);
        var ctx = canvas.getContext('2d');
        if (!ctx) { canvas.remove(); return; }

        var tipo = cfg.tipo, cores = cfg.cores;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = window.innerWidth, h = window.innerHeight;
        canvas.width = w * dpr; canvas.height = h * dpr;
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        var QTD = { neve: 70, confete: 90, coracao: 26, folhas: 30 }[tipo] || 50;
        var sobe = tipo === 'coracao';
        var ps = [];
        for (var i = 0; i < QTD; i++) {
            ps.push({
                x: Math.random() * w,
                y: sobe ? h + 30 : -30,
                espera: Math.random() * 1500,                       // entrada escalonada (ms)
                tam: tipo === 'neve' ? 3 + Math.random() * 4 : tipo === 'folhas' ? 8 + Math.random() * 6 : 4 + Math.random() * 4,
                vy: (tipo === 'neve' ? 120 + Math.random() * 110 : tipo === 'confete' ? 190 + Math.random() * 170 : 110 + Math.random() * 90),
                fase: Math.random() * 6.28, vf: 1.2 + Math.random() * 1.6, amp: 14 + Math.random() * 26,
                rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 4,
                flip: Math.random() * 6.28, vflip: 4 + Math.random() * 5,
                cor: cores[(Math.random() * cores.length) | 0],
                x0: 0, vivo: true
            });
            ps[i].x0 = ps[i].x;
        }

        function alpha(p) { // some suavemente perto da borda de saída
            var d = sobe ? p.y : h - p.y;
            return Math.max(0, Math.min(1, d / (h * 0.28)));
        }

        function desenhar(p) {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.globalAlpha = alpha(p) * (tipo === 'coracao' ? 0.6 : 0.95);
            if (tipo === 'neve') {
                ctx.shadowColor = 'rgba(59,130,246,.45)'; ctx.shadowBlur = 4;
                ctx.strokeStyle = p.cor; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
                ctx.rotate(p.rot);
                ctx.beginPath();
                for (var a = 0; a < 3; a++) {
                    var ang = a * Math.PI / 3;
                    ctx.moveTo(-Math.cos(ang) * p.tam, -Math.sin(ang) * p.tam);
                    ctx.lineTo(Math.cos(ang) * p.tam, Math.sin(ang) * p.tam);
                }
                ctx.stroke();
            } else if (tipo === 'confete') {
                ctx.rotate(p.rot);
                ctx.scale(1, Math.cos(p.flip));
                ctx.fillStyle = p.cor;
                ctx.fillRect(-p.tam, -p.tam * 0.5, p.tam * 2, p.tam);
            } else if (tipo === 'coracao') {
                var s = p.tam * 2.4;
                ctx.rotate(Math.sin(p.fase) * 0.3);
                ctx.fillStyle = p.cor; ctx.beginPath();
                ctx.moveTo(0, s * 0.3);
                ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.6, -s * 1.1, 0, -s * 0.6);
                ctx.bezierCurveTo(s * 0.6, -s * 1.1, s, -s * 0.4, 0, s * 0.3);
                ctx.fill();
            } else if (tipo === 'folhas') {
                ctx.rotate(p.rot);
                ctx.fillStyle = p.cor; ctx.beginPath();
                ctx.moveTo(-p.tam, 0);
                ctx.quadraticCurveTo(0, -p.tam * 0.9, p.tam, 0);
                ctx.quadraticCurveTo(0, p.tam * 0.9, -p.tam, 0);
                ctx.fill();
            }
            ctx.restore();
        }

        var inicio = 0, ultimo = 0, raf = 0, terminou = false;
        function encerrar() {
            terminou = true;
            cancelAnimationFrame(raf);
            document.removeEventListener('visibilitychange', aoMudarVisibilidade);
            if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        }
        function passo(agora) {
            if (terminou) return;
            if (!inicio) { inicio = agora; ultimo = agora; }
            var dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora;
            var decorrido = agora - inicio, vivos = 0;
            ctx.clearRect(0, 0, w, h);
            for (var i = 0; i < ps.length; i++) {
                var p = ps[i];
                if (!p.vivo || decorrido < p.espera) { if (p.vivo) vivos++; continue; }
                p.fase += p.vf * dt; p.rot += p.vr * dt; p.flip += p.vflip * dt;
                p.x = p.x0 + Math.sin(p.fase) * p.amp;
                p.y += (sobe ? -p.vy : p.vy) * dt;
                if (sobe ? p.y < -30 : p.y > h + 30) { p.vivo = false; continue; }
                vivos++;
                desenhar(p);
            }
            if (!vivos || decorrido > 9000) { encerrar(); return; }
            raf = requestAnimationFrame(passo);
        }
        function aoMudarVisibilidade() {
            if (terminou) return;
            if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
            else if (!raf) { ultimo = performance.now(); raf = requestAnimationFrame(passo); }
        }
        document.addEventListener('visibilitychange', aoMudarVisibilidade);
        raf = requestAnimationFrame(passo);
    }

    // ------------------------------------------------------------------------
    // AVISO COM A SAUDAÇÃO ("Feliz Natal!") — some sozinho; pausa com o mouse em cima
    // ------------------------------------------------------------------------
    function mostrarAviso(tema, textoPersonalizado) {
        var antigo = document.querySelector('.tc-aviso');
        if (antigo) antigo.remove();

        var el = document.createElement('aside');
        el.className = 'tc-aviso';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        el.style.setProperty('--tc-cor', tema.cor);

        var icone = document.createElement('span');
        icone.className = 'tc-aviso-icone';
        icone.setAttribute('aria-hidden', 'true');
        icone.textContent = tema.emoji;

        var corpo = document.createElement('div');
        corpo.className = 'tc-aviso-corpo';
        var titulo = document.createElement('strong');
        titulo.textContent = tema.titulo;
        var texto = document.createElement('span');
        texto.textContent = textoPersonalizado || tema.texto;
        corpo.appendChild(titulo); corpo.appendChild(texto);

        var fechar = document.createElement('button');
        fechar.type = 'button';
        fechar.className = 'tc-aviso-fechar';
        fechar.setAttribute('aria-label', 'Fechar mensagem');
        fechar.innerHTML = '&times;';

        var tempo = document.createElement('i');
        tempo.className = 'tc-aviso-tempo';
        tempo.setAttribute('aria-hidden', 'true');

        el.appendChild(icone); el.appendChild(corpo); el.appendChild(fechar); el.appendChild(tempo);
        document.body.appendChild(el);

        var fechado = false;
        function sair() {
            if (fechado) return;
            fechado = true;
            el.classList.add('tc-saindo');
            setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
        }
        fechar.addEventListener('click', sair);
        if (REDUZIDO) setTimeout(sair, DURACAO_AVISO_MS);
        else tempo.addEventListener('animationend', sair); // a barra de tempo marca o fim (e pausa no hover)
    }

    // ------------------------------------------------------------------------
    // "UMA VEZ POR DIA" (por navegador e por tema)
    // ------------------------------------------------------------------------
    function chaveHoje() {
        var d = new Date();
        return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
    function jaVistoHoje(id) {
        try { return localStorage.getItem(VISTO_PREFIXO + id) === chaveHoje(); } catch (e) { return false; }
    }
    function marcarVisto(id) {
        try { localStorage.setItem(VISTO_PREFIXO + id, chaveHoje()); } catch (e) {}
    }

    function abertura(id, opcoes, forcar) {
        var tema = TEMAS[id];
        var querEfeito = opcoes.particulas && tema.particulas.tipo !== 'nenhum';
        if (!querEfeito && !opcoes.mensagem) return;
        if (!forcar && jaVistoHoje(id)) return;
        if (!forcar) marcarVisto(id);

        var executar = function () {
            if (querEfeito) animacaoAbertura(tema.particulas);
            if (opcoes.mensagem) mostrarAviso(tema, opcoes.mensagemPersonalizada);
        };
        // espera a aba ficar visível para a pessoa não perder a abertura
        if (document.hidden) {
            var aguardar = function () {
                if (document.hidden) return;
                document.removeEventListener('visibilitychange', aguardar);
                setTimeout(executar, 400);
            };
            document.addEventListener('visibilitychange', aguardar);
        } else {
            setTimeout(executar, 500);
        }
    }

    // ------------------------------------------------------------------------
    // APLICAR
    // ------------------------------------------------------------------------
    var temaAplicado = null;
    var temaAplicadoId = null;
    var opcoesAplicadas = null;
    var observador = null;

    function aplicar(id, opcoes, forcarAbertura) {
        var tema = TEMAS[id];
        if (!tema || !document.body) return;
        temaAplicado = tema; temaAplicadoId = id; opcoesAplicadas = opcoes;
        injetarEstilo();
        document.documentElement.setAttribute('data-tema-comemorativo', id);

        if (opcoes.guirlanda) criarGuirlanda(tema.guirlanda);
        if (opcoes.acessorio) {
            aplicarAcessorios(tema);
            // telas montadas depois (menus, painéis) também ganham o enfeite
            var pendente = 0;
            observador = new MutationObserver(function () {
                clearTimeout(pendente);
                pendente = setTimeout(function () { aplicarAcessorios(tema); }, 300);
            });
            observador.observe(document.body, { childList: true, subtree: true });
        }
        abertura(id, opcoes, forcarAbertura);
    }

    function resolverOpcoes(o) {
        o = o || {};
        return {
            acessorio: o.acessorio !== false,
            guirlanda: o.guirlanda !== false,
            particulas: o.particulas !== false,
            mensagem: o.mensagem !== false,
            mensagemPersonalizada: typeof o.mensagemPersonalizada === 'string' ? o.mensagemPersonalizada : ''
        };
    }

    // ------------------------------------------------------------------------
    // CONSULTA AO SERVIDOR (com cache curto para não "piscar" a cada página)
    // ------------------------------------------------------------------------
    function lerCache() {
        try {
            var c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
            if (c && Date.now() - c.t < CACHE_MS) return c.d;
        } catch (e) {}
        return null;
    }
    function gravarCache(d) {
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
    }

    function buscarConfig() {
        var cache = lerCache();
        if (cache) return Promise.resolve(cache);
        return fetch(URL_API, { cache: 'no-store' })
            .then(function (r) { return r.json(); })
            .then(function (d) { gravarCache(d); return d; })
            .catch(function () { return null; });
    }

    function iniciar() {
        var preview = new URLSearchParams(window.location.search).get('temaPreview');
        if (preview) {
            if (TEMAS[preview]) aplicar(preview, resolverOpcoes({}), true);
            return; // ?temaPreview=off => sem decoração
        }
        try { if (localStorage.getItem(OPT_OUT_KEY) === '1') return; } catch (e) {}

        buscarConfig().then(function (d) {
            if (!d || !d.success || !d.habilitado || !d.tema || !TEMAS[d.tema.id]) return;
            aplicar(d.tema.id, resolverOpcoes(d.opcoes), false);
        });
    }

    // API para outros scripts / console
    window.TemaComemorativo = {
        temas: TEMAS,
        get atual() { return temaAplicado; },
        // Repete a animação e a saudação agora (útil para testar)
        reexibir: function () { if (temaAplicadoId) abertura(temaAplicadoId, opcoesAplicadas, true); },
        // Cada pessoa pode desligar a decoração só no próprio navegador
        desativar: function () { try { localStorage.setItem(OPT_OUT_KEY, '1'); } catch (e) {} window.location.reload(); },
        ativar: function () { try { localStorage.removeItem(OPT_OUT_KEY); } catch (e) {} window.location.reload(); }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();