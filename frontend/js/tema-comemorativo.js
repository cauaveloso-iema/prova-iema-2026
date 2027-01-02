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
    var DURACAO_AVISO_MS = 9000;

    var REDUZIDO = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ------------------------------------------------------------------------
    // ENFEITES (SVG 64x64). Cada função devolve o SVG já pronto.
    // ------------------------------------------------------------------------
    var SVG = function (corpo) {
        return '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" focusable="false">' + corpo + '</svg>';
    };

    var ENF = {
        chapeuNatal: SVG(
            '<path d="M18 46C19 38 19 31 21 26C16 27 13 31 12 37L6 35C7 18 21 8 36 9C50 11 55 28 56 46Z" fill="#c81e2c" stroke="#8f1220" stroke-width="1.5" stroke-linejoin="round"/>' +
            '<path d="M36 9C50 11 55 28 56 46H44C45 30 43 17 36 9Z" fill="#8f1220" opacity=".28"/>' +
            '<path d="M21 26C25 20 32 18 40 19" fill="none" stroke="#8f1220" stroke-width="1.5" stroke-linecap="round"/>' +
            '<rect x="12" y="42" width="49" height="13" rx="6.5" fill="#fff" stroke="#94a3b8" stroke-width="1.3"/>' +
            '<circle cx="9" cy="39" r="6.5" fill="#fff" stroke="#94a3b8" stroke-width="1.3"/>'),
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
    // FAIXA FINA E EXCLUSIVA DE CADA DATA (desenho de 240x20 que se repete)
    // Natal usa as luzes e a Festa Junina usa as bandeirinhas.
    // ------------------------------------------------------------------------
    function L(d, c, w, x) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + (w || 1.5) + '" stroke-linecap="round"' + (x || '') + '/>'; }
    function F(d, c) { return '<path d="' + d + '" fill="' + c + '"/>'; }
    function O(x, y, r, c) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>'; }
    function B(x, y, w, h, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'; }
    function R(passo, fn) { var s = ''; for (var x = 0, i = 0; x < 240; x += passo, i++) s += fn(x, i); return s; }
    function onda(y, a, c, w) { return L('M0 ' + y + 'q30 ' + (-a) + ' 60 0t60 0t60 0t60 0', c, w); }
    function coracao(x, y, c) { return F('M' + x + ' ' + (y + 8) + 'c-9-6-6-12-3-11q2 0 3 3q1-3 3-3c3-1 6 5-3 11Z', c); }
    function folha(x, y, g, c) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="5" ry="2.6" transform="rotate(' + g + ' ' + x + ' ' + y + ')" fill="' + c + '"/>'; }

    var FAIXAS = {
        ano_novo: ['pisca', function () { return R(60, function (x, i) { var c = ['#d97706', '#7c3aed', '#dc2626', '#2563eb'][i], cx = x + 30, cy = i % 2 ? 11 : 9; return L('M' + cx + ' ' + (cy - 8) + 'v4M' + cx + ' ' + (cy + 4) + 'v4M' + (cx - 8) + ' ' + cy + 'h4M' + (cx + 4) + ' ' + cy + 'h4M' + (cx - 5.5) + ' ' + (cy - 5.5) + 'l2.5 2.5M' + (cx + 3) + ' ' + (cy + 3) + 'l2.5 2.5M' + (cx + 5.5) + ' ' + (cy - 5.5) + 'l-2.5 2.5M' + (cx - 3) + ' ' + (cy + 3) + 'l-2.5 2.5', c, 1.8) + O(cx, cy, 1.6, c) + O(cx + 30, 5, 1.6, '#d97706'); }); }],
        carnaval: ['balanca', function () { return onda(8, 12, '#a855f7', 2) + onda(8, -12, '#facc15', 2) + R(30, function (x, i) { return O(x + 15, 16, 1.6, ['#ec4899', '#10b981'][i % 2]); }); }],
        dia_da_mulher: ['balanca', function () { return onda(6, 8, '#166534') + R(60, function (x, i) { var y = i % 2 ? 10 : 6, c = i % 2 ? '#e9d5ff' : '#a855f7'; return O(x + 30, y - 3, 2.6, c) + O(x + 27, y + 1, 2.6, c) + O(x + 33, y + 1, 2.6, c) + O(x + 30, y, 1.6, '#fde047'); }); }],
        dia_da_agua: ['balanca', function () { return F('M0 0H240V7q-30 8-60 0t-60 0t-60 0t-60 0Z', '#38bdf8') + onda(11, 8, '#0284c7') + O(45, 16, 2, '#0284c7') + O(170, 17, 1.5, '#0284c7'); }],
        combate_bullying: ['balanca', function () { return R(24, function (x, i) { return '<circle cx="' + (x + 12) + '" cy="9" r="7" fill="none" stroke="' + ['#ea580c', '#ca8a04', '#7c3aed', '#0284c7'][i % 4] + '" stroke-width="2.4"/>'; }) + L('M0 9h240', '#ea580c', 0.8); }],
        pascoa: ['balanca', function () { return R(8, function (x, i) { return F('M' + x + ' 0h8l-4 ' + (6 + i % 3 * 2) + 'Z', '#4ade80'); }) + R(80, function (x, i) { var c = ['#ec4899', '#3b82f6', '#f59e0b'][i]; return '<ellipse cx="' + (x + 40) + '" cy="11" rx="5" ry="7" fill="' + c + '"/>' + L('M' + (x + 35.5) + ' 11l3-2 3 2 3-2', '#fff', 1.2); }); }],
        povos_indigenas: ['balanca', function () { return B(0, 0, 240, 5, '#991b1b') + R(12, function (x) { return F('M' + x + ' 5l6-4 6 4Z', '#f59e0b'); }) + R(48, function (x, i) { var c = ['#dc2626', '#2563eb', '#d97706', '#15803d', '#dc2626'][i], cx = x + 24; return L('M' + cx + ' 5v3', '#57534e', 1) + F('M' + cx + ' 7c5 3 5 9 0 13c-5-4-5-10 0-13Z', c) + L('M' + cx + ' 9v10', '#1c1917', 0.8) + O(x + 48, 7, 2, '#1c1917') + O(x, 7, 2, '#1c1917'); }); }],
        tiradentes: ['balanca', function () { return L('M0 7q30-8 60 0t60 0t60 0t60 0', '#15803d', 2.5) + R(60, function (x) { var a = x + 20; return '<rect x="' + a + '" y="5" width="20" height="14" rx="1.5" fill="#fff" stroke="#64748b" stroke-width="1"/>' + F('M' + (a + 10) + ' 7.500l6.500 9.500h-13Z', '#dc2626'); }); }],
        dia_do_livro: ['balanca', function () { return L('M0 6q30 8 60 0t60 0t60 0t60 0', '#6366f1', 1.4) + R(80, function (x, i) { var c = ['#4f46e5', '#0d9488', '#be185d'][i], cx = x + 40; return F('M' + (cx - 13) + ' 5q7-3 13 2q6-5 13-2v12q-7-3-13 2q-6-5-13-2Z', c) + F('M' + (cx - 11) + ' 6q6-2 10.5 2v9q-5-3-10.5-2ZM' + (cx + 11) + ' 6q-6-2-10.5 2v9q5-3 10.5-2Z', '#fef9c3') + L('M' + (cx - 8.5) + ' 9.5l5 1M' + (cx - 8.5) + ' 12.500l5 1M' + (cx + 3.5) + ' 10.5l5-1M' + (cx + 3.5) + ' 13.500l5-1', '#94a3b8', 0.8); }); }],
        dia_do_trabalhador: ['balanca', function () { return L('M0 3h240', '#ea580c', 2.5) +
            L('M40 3v3M120 3v2M200 3v2', '#475569', 1) +
            F('M31 15a9 9 0 0 1 18 0Z', '#f59e0b') + B(28, 14, 24, 3, '#d97706') + B(38.5, 6, 3, 8, '#d97706') +
            L('M116 17l8-8', '#2563eb', 3.4) + L('M122 5a4.5 4.5 0 1 0 6 6', '#2563eb', 2.8) +
            L('M197 18l8-10', '#92400e', 3) + '<rect x="198" y="5" width="13" height="6" rx="1.5" transform="rotate(38 204.5 8)" fill="#475569"/>' +
            O(80, 3, 2.5, '#ea580c') + O(160, 3, 2.5, '#ea580c') + O(0, 3, 2.5, '#ea580c') + O(240, 3, 2.5, '#ea580c'); }],
        dia_das_maes: ['pisca', function () { return L('M0 8h44l5-5 7 11 5-6h49M130 8h44l5-5 7 11 5-6h49', '#db2777', 1.6) + coracao(120, 3, '#ec4899') + coracao(0, 3, '#ec4899') + coracao(240, 3, '#ec4899'); }],
        meio_ambiente: ['balanca', function () { return onda(5, 7, '#166534') + R(20, function (x, i) { return folha(x + 10, i % 2 ? 10 : 7, i % 2 ? 50 : -40, ['#22c55e', '#4ade80', '#16a34a'][i % 3]); }); }],
        adesao_maranhao: ['balanca', function () { return B(0, 0, 240, 3, '#dc2626') + B(0, 3, 240, 3, '#fff') + B(0, 9, 240, 1, '#64748b') + B(0, 6, 240, 3, '#111827') + B(105, 0, 30, 15, '#1d4ed8') + F('M120 2l1.8 4h4.4l-3.5 2.8 1.3 4.4-4-2.6-4 2.6 1.3-4.4-3.5-2.8h4.4Z', '#fff'); }],
        dia_dos_pais: ['balanca', function () { return B(0, 0, 240, 8, '#1e3a8a') + R(16, function (x) { return L('M' + (x + 3) + ' 7l6-6', '#93c5fd', 2); }) + R(120, function (x) { return F('M' + (x + 50) + ' 9l9 4-9 4ZM' + (x + 70) + ' 9l-9 4 9 4Z', '#2563eb') + O(x + 60, 13, 2.4, '#1e3a8a'); }); }],
        dia_do_estudante: ['balanca', function () { return L('M0 9q20-9 40 0t40 0t40 0t40 0', '#4f46e5', 1.8, ' stroke-dasharray="5 4"') + F('M168 5h44v9h-44Z', '#facc15') + F('M212 5l12 4.500-12 4.5Z', '#fde68a') + F('M220 8l4 1.500-4 1.500Z', '#111827') + B(160, 5, 8, 9, '#f472b6'); }],
        folclore: ['balanca', function () { var boi = function (x) { return L('M' + (x + 33) + ' 6q-7 0-7-5M' + (x + 47) + ' 6q7 0 7-5', '#d6a756', 2.4) + F('M' + (x + 32) + ' 4h16l-3 12q-5 5-10 0Z', '#1c1917') + F('M' + (x + 40) + ' 5l3 4-3 4-3-4Z', '#facc15') + O(x + 36, 9, 1.2, '#fff') + O(x + 44, 9, 1.2, '#fff') + '<ellipse cx="' + (x + 40) + '" cy="16" rx="4.5" ry="2.8" fill="#d6a756"/>' + R4(x); };
            function R4(x) { return L('M' + (x + 30) + ' 6q-5 5-2 12', '#ef4444', 1.8) + L('M' + (x + 27) + ' 5q-7 4-6 11', '#2563eb', 1.8) + L('M' + (x + 50) + ' 6q5 5 2 12', '#16a34a', 1.8) + L('M' + (x + 53) + ' 5q7 4 6 11', '#ec4899', 1.8); }
            var saci = F('M112 15C112 6 119 2 126 3q7 1 9 8l-6-3q2 4 1 7Z', '#dc2626') + B(110, 14, 22, 3.5, '#991b1b') + L('M138 16q8 1 8-3t-7-3q-4 2 0 3', '#64748b', 1.3);
            var tambor = '<circle cx="200" cy="10" r="8" fill="#fef3c7" stroke="#b45309" stroke-width="2.5"/>' + O(192, 10, 1.6, '#64748b') + O(208, 10, 1.6, '#64748b') + O(200, 2, 1.6, '#64748b') + O(200, 18, 1.6, '#64748b') + L('M196 10h8M200 6v8', '#dc2626', 1.4);
            return L('M0 2h240', '#7c2d12', 2) + boi(0) + saci + tambor + O(90, 9, 2, '#ec4899') + O(170, 9, 2, '#16a34a') + O(228, 9, 2, '#2563eb'); }],
        dia_da_arvore: ['balanca', function () { return R(16, function (x, i) { return O(x + 8, i % 3 - 1, 8 + (i % 2) * 3, ['#15803d', '#22c55e', '#16a34a'][i % 3]); }) + O(52, 11, 2.2, '#ef4444') + O(180, 9, 2.2, '#ef4444'); }],
        independencia: ['balanca', function () { return onda(7, 8, '#16a34a', 3) + onda(11, 8, '#facc15', 2) + R(80, function (x) { var a = x + 28; return '<rect x="' + a + '" y="2" width="24" height="16" rx="1.5" fill="#15803d" stroke="#fff" stroke-width="0.8"/>' + F('M' + (a + 12) + ' 3.500l10 6.500-10 6.500-10-6.500Z', '#facc15') + O(a + 12, 10, 3.8, '#1e3a8a') + L('M' + (a + 8.5) + ' 9.200q4-1 7 1.800', '#fff', 0.8); }); }],
        sao_luis: ['balanca', function () { return R(20, function (x, i) { var c = x + 10, base = function (f) { return B(x, 0, 19, 19, f); };
            return [
                base('#fff') + F('M' + c + ' 2l7 7.500-7 7.5-7-7.5Z', '#1d4ed8') + O(c - 0.5, 9.5, 2.2, '#fde047'),
                base('#1d4ed8') + O(c - 0.5, 9.5, 7, '#fff') + O(c - 0.5, 9.5, 3.5, '#1d4ed8'),
                base('#fef9c3') + O(c - 0.5, 5, 3.5, '#d97706') + O(c - 0.5, 14, 3.5, '#d97706') + O(c - 5, 9.5, 3.5, '#d97706') + O(c + 4, 9.5, 3.5, '#d97706') + O(c - 0.5, 9.5, 2.5, '#1d4ed8'),
                base('#fff') + F('M' + x + ' 0h9q0 9-9 9ZM' + (x + 19) + ' 0v9q-9 0-9-9ZM' + x + ' 19v-9q9 0 9 9ZM' + (x + 19) + ' 19h-9q0-9 9-9Z', '#0f766e') + O(c - 0.5, 9.5, 2, '#0f766e'),
                base('#dbeafe') + L('M' + (x + 3) + ' 3l13 13M' + (x + 16) + ' 3l-13 13', '#1e40af', 2.4) + O(c - 0.5, 9.5, 3, '#dc2626'),
                base('#fff') + '<rect x="' + (x + 4.5) + '" y="4.5" width="10" height="10" fill="none" stroke="#2563eb" stroke-width="2"/>' + F('M' + (c - 0.5) + ' 5l4.5 4.500-4.5 4.500-4.500-4.5Z', '#2563eb')
            ][i % 6]; }); }],
        setembro_amarelo: ['balanca', function () { return onda(7, 7, '#eab308', 3) + L('M112 17l10-10c4-6-8-8-6-1l12 11', '#ca8a04', 3) + R(120, function (x) { var c = x + 60; return R8(c) + O(c, 9, 3.4, '#78350f'); }); function R8(c) { var s = ''; for (var k = 0; k < 8; k++) s += '<ellipse cx="' + c + '" cy="3.8" rx="2" ry="3.6" fill="#f59e0b" transform="rotate(' + k * 45 + ' ' + c + ' 9)"/>'; return s; } }],
        dia_das_criancas: ['balanca', function () { return L('M0 8q30 10 60 0t60 0t60 0t60 0', '#475569', 1, ' stroke-dasharray="3 3"') + R(80, function (x, i) { return F('M' + (x + 30) + ' 2l6 7-6 9-6-9Z', ['#ef4444', '#facc15', '#a855f7'][i]) + L('M' + (x + 24) + ' 9h12M' + (x + 30) + ' 2v16', '#fff', 0.7); }); }],
        dia_do_professor: ['balanca', function () { var g = ' font-family="cursive" font-size="11" fill="#fff"'; return B(0, 0, 240, 16, '#14532d') + '<text x="14" y="12"' + g + '>a² + b² = c²</text><text x="112" y="12"' + g + '>A B C</text><text x="180" y="12"' + g + '>1 + 1 = 2</text>' + B(0, 16, 240, 2, '#b45309'); }],
        outubro_rosa: ['balanca', function () { return onda(7, 7, '#f472b6', 3) + L('M112 17l10-10c4-6-8-8-6-1l12 11', '#ec4899', 3); }],
        republica: ['balanca', function () { var barrete = function (x) { return F('M' + x + ' 15c1-9 6-14 14-12q5 1 4 6-3-3-6-2 4 3 4 8Z', '#dc2626') + '<rect x="' + (x - 1) + '" y="14" width="19" height="4" rx="1.5" fill="#991b1b"/>'; };
            var placa = '<rect x="58" y="2" width="124" height="16" rx="8" fill="#14532d" stroke="#facc15" stroke-width="1.2"/><text x="120" y="13.500" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="bold" fill="#fff">15 de Novembro · 1889</text>';
            return onda(7, 6, '#16a34a', 2) + onda(11, 6, '#facc15', 2) + placa + barrete(20) + barrete(202); }],
        consciencia_negra: ['balanca', function () { var punho = function (x, pele) { return '<g fill="' + pele + '" stroke="#fde68a" stroke-width="0.7"><rect x="' + (x + 4) + '" y="12" width="7" height="7"/><rect x="' + (x + 1) + '" y="6" width="13" height="8" rx="3"/>' + [0, 1, 2, 3].map(function (k) { return '<rect x="' + (x + 1 + k * 3.25) + '" y="2" width="3.3" height="6.500" rx="1.6"/>'; }).join('') + '<rect x="' + (x + 2) + '" y="9" width="9" height="3.500" rx="1.7"/></g>'; };
            var tambor = function (x) { return F('M' + x + ' 4h18q0 6-6 8v2l3 5h-12l3-5v-2q-6-2-6-8Z', '#b45309') + '<ellipse cx="' + (x + 9) + '" cy="4" rx="9" ry="2.4" fill="#fde68a" stroke="#92400e" stroke-width="0.8"/>' + L('M' + (x + 2) + ' 6l3.500 5 3.500-5 3.500 5 3.500-5', '#facc15', 0.9); };
            return B(0, 0, 80, 3, '#15803d') + B(80, 0, 80, 3, '#f59e0b') + B(160, 0, 80, 3, '#dc2626') + punho(18, '#5b3216') + tambor(70) + punho(128, '#8d5524') + tambor(184) + F('M50 7l4 4-4 4-4-4Z', '#15803d') + F('M109 7l4 4-4 4-4-4Z', '#dc2626') + F('M165 7l4 4-4 4-4-4Z', '#f59e0b') + F('M224 7l4 4-4 4-4-4Z', '#15803d'); }],
        novembro_azul: ['balanca', function () { return onda(7, 7, '#3b82f6', 3) + L('M112 17l10-10c4-6-8-8-6-1l12 11', '#1d4ed8', 3) + R(120, function (x) { var c = x + 60; return F('M' + c + ' 8c-3-4-8-2-9 1q-2 2-5 1c1 6 9 7 14 2 5 5 13 4 14-2q-3 1-5-1c-1-3-6-5-9-1Z', '#2563eb'); }); }]
    };

    Object.keys(FAIXAS).forEach(function (id) {
        TEMAS[id].guirlanda = { tipo: 'faixa', movimento: FAIXAS[id][0], desenho: FAIXAS[id][1] };
    });

    // enfeites da logo que antes se repetiam
    function quadro(c) { return SVG(c); }
    TEMAS.dia_da_mulher.acessorio.svg = quadro('<circle cx="32" cy="22" r="15" fill="#fff" stroke="#7c3aed" stroke-width="7"/>' + L('M32 38v22M22 50h20', '#7c3aed', 7));
    TEMAS.dia_das_maes.acessorio.svg = ENF.coracao('#ec4899');
    TEMAS.tiradentes.acessorio.svg = quadro(B(4, 10, 56, 44, '#fff') + F('M32 17l18 30H14Z', '#dc2626'));
    TEMAS.adesao_maranhao.acessorio.svg = quadro(B(4, 14, 56, 12, '#dc2626') + B(4, 26, 56, 12, '#fff') + B(4, 38, 56, 12, '#111827') + B(4, 14, 26, 22, '#1d4ed8') + O(17, 25, 5, '#fff'));
    TEMAS.republica.acessorio.svg = quadro(F('M10 48C12 20 24 6 44 8c10 2 14 10 10 18-4-6-8-6-10-4 8 6 10 14 10 26Z', '#dc2626') + B(8, 46, 48, 10, '#991b1b'));
    TEMAS.consciencia_negra.acessorio.svg = quadro(F('M10 10h44c0 16-8 22-16 25v12l8 13H18l8-13V35C18 32 10 26 10 10Z', '#b45309') + '<ellipse cx="32" cy="10" rx="22" ry="6" fill="#fde68a"/>');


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
            '.tc-guirlanda.tc-faixa{height:20px;filter:drop-shadow(0 1px 1px rgba(15,23,42,.25));}' +
            '.tc-guirlanda.tc-pisca{animation:tc-respira 3s ease-in-out infinite;}' +
            '.tc-guirlanda.tc-balanca{animation:tc-oscila 3.5s ease-in-out infinite alternate;}' +
            '@keyframes tc-respira{50%{opacity:.72}}' +
            '@keyframes tc-oscila{from{background-position:-9px 0}to{background-position:9px 0}}' +
            '@keyframes tc-desce{from{transform:translateY(-100%);opacity:0}to{transform:none;opacity:1}}' +
            // luzes: duas camadas de lâmpadas acesas (a e b) que se alternam
            '.tc-luz{position:absolute;top:0;left:0;right:0;bottom:0;background-repeat:repeat-x;background-position:0 0;' +
                'background-size:auto 100%;animation:tc-pisca 3.2s ease-in-out infinite;}' +
            '.tc-luz-b{animation-delay:-1.6s;}' +
            '@keyframes tc-pisca{0%,35%{opacity:1}50%,85%{opacity:.3}100%{opacity:1}}' +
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
            '.tc-aviso{position:fixed;left:0;right:0;margin:0 auto;bottom:24px;width:440px;max-width:calc(100vw - 24px);' +
                'z-index:1600;display:flex;align-items:flex-start;gap:12px;padding:16px 44px 18px 16px;box-sizing:border-box;' +
                'background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-top:4px solid var(--tc-cor,#6366f1);border-radius:14px;overflow:hidden;font-family:inherit;text-align:left;' +
                'box-shadow:0 16px 40px rgba(15,23,42,.28),0 2px 6px rgba(15,23,42,.08);' +
                'animation:tc-aviso-in .45s cubic-bezier(.2,.8,.2,1) both;}' +
            '.tc-aviso.tc-saindo{animation:tc-aviso-out .3s ease-in forwards;}' +
            '@keyframes tc-aviso-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
            '@keyframes tc-aviso-out{to{opacity:0;transform:translateY(8px)}}' +
            '.tc-aviso-icone{flex:none;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;' +
                'font-size:19px;line-height:1;background:#f1f5f9;}' +
            '.tc-aviso-icone svg{width:28px;height:28px;}' +
            '.tc-aviso-corpo{min-width:0;}' +
            '.tc-aviso-corpo strong{display:block;font-size:17px;font-weight:700;line-height:1.3;color:#0f172a;}' +
            '.tc-aviso-corpo span{display:block;margin-top:3px;font-size:13px;line-height:1.5;color:#475569;}' +
            '.tc-aviso-fechar{position:absolute;top:6px;right:6px;width:28px;height:28px;border:0;border-radius:8px;background:transparent;' +
                'color:#64748b;font-size:20px;line-height:1;cursor:pointer;}' +
            '.tc-aviso-fechar:hover{background:#f1f5f9;color:#0f172a;}' +
            '.tc-aviso-fechar:focus-visible{outline:2px solid var(--tc-cor,#6366f1);outline-offset:1px;}' +
            '.tc-aviso-tempo{position:absolute;left:0;bottom:0;height:2px;width:100%;background:var(--tc-cor,#6366f1);' +
                'transform-origin:left;animation:tc-tempo ' + DURACAO_AVISO_MS + 'ms linear forwards;}' +
            '.tc-aviso:hover .tc-aviso-tempo,.tc-aviso:focus-within .tc-aviso-tempo{animation-play-state:paused;}' +
            '@keyframes tc-tempo{from{transform:scaleX(1)}to{transform:scaleX(0)}}' +
            '@media (max-width:768px){.tc-guirlanda{height:18px}.tc-guirlanda.tc-fita{height:4px}.tc-guirlanda.tc-faixa{height:16px}.tc-aviso{left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:auto}}' +
            '@media (prefers-reduced-motion:reduce){.tc-guirlanda,.tc-guirlanda.tc-faixa,.tc-aviso,.tc-aviso.tc-saindo,.tc-luz,.tc-flag,.tc-acc,' +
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
                    p.push('<ellipse cx="' + x + '" cy="' + (y + 9.5) + '" rx="3.3" ry="5" fill="' + c + '" opacity=".6"/>');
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
        guirlandaEl.innerHTML = ajustarSvg(svgBandeirinhas(guirlandaCfg.cores, tiles, altura));
    }
    function aoRedimensionar() {
        clearTimeout(redimensionando);
        redimensionando = setTimeout(function () {
            if (!guirlandaEl || guirlandaCfg.tipo !== 'bandeirinhas') return;
            var altura = alturaGuirlanda();
            if (altura !== guirlandaAltura || tilesNecessarios(altura) > guirlandaTiles) montarBandeirinhas();
        }, 200);
    }

    // ------------------------------------------------------------------------
    // CORES CONFORME O FUNDO DA PÁGINA
    //   Fundo claro: cores originais. Fundo escuro ou colorido: as cores que se
    //   confundem com ele viram um tom claro do mesmo matiz.
    // ------------------------------------------------------------------------
    var fundo = null; // [r,g,b] quando o fundo pede cores claras; null = fundo claro

    function luminancia(c) {
        var v = c.map(function (n) { n /= 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); });
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    }
    function contraste(a, b) {
        var x = luminancia(a), y = luminancia(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }
    // cores opacas do fundo de um elemento (cor sólida ou média do degradê)
    function corDoElemento(el) {
        var st = window.getComputedStyle(el);
        var texto = st.backgroundImage.indexOf('gradient') >= 0 ? st.backgroundImage : st.backgroundColor;
        var cores = (texto.match(/rgba?\([^)]+\)/g) || []).map(function (t) { return t.match(/[\d.]+/g).map(Number); })
            .filter(function (c) { return c.length < 4 || c[3] > 0.5; });
        if (!cores.length) return null;
        return [0, 1, 2].map(function (i) { return cores.reduce(function (soma, c) { return soma + c[i]; }, 0) / cores.length; });
    }
    // o que está de fato atrás da faixa (ela não recebe cliques, então é ignorada aqui)
    function lerFundo() {
        var el = document.elementFromPoint(Math.round(window.innerWidth / 2), 8) || document.body;
        var cor = null;
        for (; el && !cor; el = el.parentElement) cor = corDoElemento(el);
        return cor && contraste(cor, [255, 255, 255]) >= 2 ? cor.map(Math.round) : null;
    }
    function ajustarCor(hex) {
        if (!fundo) return hex;
        var h = hex.slice(1);
        if (h.length === 3) h = h.replace(/./g, '$&$&');
        var c = [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); });
        if (contraste(c, fundo) >= 3) return hex;
        var max = Math.max.apply(null, c), min = Math.min.apply(null, c), d = max - min, matiz = 0, sat = 0;
        if (d) {
            matiz = max === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
            sat = d / (255 - Math.abs(max + min - 255));
        }
        return 'hsl(' + Math.round(matiz * 60) + ',' + (sat > 0.25 ? 100 : Math.round(sat * 100)) + '%,82%)';
    }
    function ajustarSvg(svg) {
        return svg.replace(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, ajustarCor);
    }
    function conferirFundo() {
        if (!guirlandaEl || document.hidden || document.getElementById('tc-especial')) return;
        var novo = lerFundo();
        if (String(novo) === String(fundo)) return;
        fundo = novo;
        desenharGuirlanda();
    }

    // desenhos que já têm fundo próprio (bandeira, azulejo, lousa) mantêm as cores originais
    var CORES_FIXAS = { sao_luis: 1, independencia: 1, dia_do_professor: 1, adesao_maranhao: 1 };

    function desenharGuirlanda() {
        var el = guirlandaEl, cfg = guirlandaCfg;
        el.innerHTML = '';
        if (cfg.tipo === 'fita') {
            var c = cfg.cores.map(ajustarCor);
            el.style.backgroundImage = 'linear-gradient(90deg,' + c[0] + ',' + (c[1] || c[0]) + ',' + (c[2] || c[0]) + ',' + (c[1] || c[0]) + ',' + c[0] + ')';
        } else if (cfg.tipo === 'luzes') {
            el.style.backgroundImage = dataUrl(ajustarSvg(svgLuzes(cfg.cores, 'base')));
            ['a', 'b'].forEach(function (g) {
                var luz = document.createElement('div');
                luz.className = 'tc-luz tc-luz-' + g;
                luz.style.backgroundImage = dataUrl(ajustarSvg(svgLuzes(cfg.cores, g)));
                el.appendChild(luz);
            });
        } else if (cfg.tipo === 'faixa') {
            var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="20" viewBox="0 0 240 20">' + cfg.desenho() + '</svg>';
            el.style.backgroundImage = dataUrl(CORES_FIXAS[temaAplicadoId] ? svg : ajustarSvg(svg));
        } else { // bandeirinhas
            montarBandeirinhas();
        }
    }

    function criarGuirlanda(cfg) {
        var el = document.createElement('div');
        el.className = 'tc-guirlanda tc-' + cfg.tipo;
        el.setAttribute('aria-hidden', 'true');
        guirlandaEl = el; guirlandaCfg = cfg;

        if (cfg.tipo === 'faixa') el.className += ' tc-' + cfg.movimento;
        if (cfg.tipo === 'bandeirinhas') window.addEventListener('resize', aoRedimensionar);
        fundo = lerFundo();
        desenharGuirlanda();
        document.body.appendChild(el);
        // o fundo muda com o perfil, o modo escuro ou a rolagem: confere de tempos em tempos
        setInterval(conferirFundo, 1500);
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

        var QTD = { neve: 40, confete: 45, coracao: 18, folhas: 18 }[tipo] || 50;
        var sobe = tipo === 'coracao';
        var ps = [];
        for (var i = 0; i < QTD; i++) {
            ps.push({
                x: Math.random() * w,
                y: sobe ? h + 30 : -30,
                espera: Math.random() * 1500,                       // entrada escalonada (ms)
                tam: tipo === 'neve' ? 1.5 + Math.random() * 2 : tipo === 'folhas' ? 8 + Math.random() * 6 : 4 + Math.random() * 4,
                vy: (tipo === 'neve' ? 110 + Math.random() * 80 : tipo === 'confete' ? 190 + Math.random() * 170 : 110 + Math.random() * 90),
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
                ctx.shadowColor = 'rgba(30,64,175,.3)'; ctx.shadowBlur = 3;
                ctx.fillStyle = p.cor;
                ctx.beginPath();
                ctx.arc(0, 0, p.tam, 0, Math.PI * 2);
                ctx.fill();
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
        icone.innerHTML = tema.acessorio.svg;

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

    // ------------------------------------------------------------------------
    // SAUDAÇÃO ESPECIAL das principais datas (tela cheia, 5 s, uma vez por ano em cada navegador)
    // Aparece do último dia útil antes da data até o próprio dia.
    // ------------------------------------------------------------------------
    var CHAVE_ESPECIAL = 'tema_comemorativo_especial_';

    function domingoPascoa(a) {
        var g = a % 19, c = Math.floor(a / 100), h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30;
        var i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11));
        var j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7, l = i - j;
        var m = 3 + Math.floor((l + 40) / 44);
        return new Date(a, m - 1, l + 28 - 31 * Math.floor(m / 4));
    }
    function somar(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
    function segundoDomingo(a, m) { return new Date(a, m, 8 + (7 - new Date(a, m, 1).getDay()) % 7); }

    var DATAS = {
        ano_novo: function (a) { return new Date(a, 0, 1); },
        carnaval: function (a) { return somar(domingoPascoa(a), -47); },
        dia_da_mulher: function (a) { return new Date(a, 2, 8); },
        pascoa: domingoPascoa,
        dia_das_maes: function (a) { return segundoDomingo(a, 4); },
        festa_junina: function (a) { return new Date(a, 5, 24); },
        dia_dos_pais: function (a) { return segundoDomingo(a, 7); },
        dia_do_estudante: function (a) { return new Date(a, 7, 11); },
        independencia: function (a) { return new Date(a, 8, 7); },
        sao_luis: function (a) { return new Date(a, 8, 8); },
        dia_das_criancas: function (a) { return new Date(a, 9, 12); },
        dia_do_professor: function (a) { return new Date(a, 9, 15); },
        consciencia_negra: function (a) { return new Date(a, 10, 20); },
        natal: function (a) { return new Date(a, 11, 25); }
    };

    // a ocorrência da data mais próxima de hoje (resolve a virada do ano)
    function dataProxima(id) {
        var hoje = new Date(), a = hoje.getFullYear();
        return [a - 1, a, a + 1].map(DATAS[id]).sort(function (x, y) { return Math.abs(x - hoje) - Math.abs(y - hoje); })[0];
    }
    function inicioJanela(id, data) {
        if (id === 'carnaval') return somar(data, -4); // sexta-feira
        if (id === 'pascoa') return somar(data, -3);   // quinta-feira
        var d = somar(data, -1);
        while (d.getDay() === 0 || d.getDay() === 6) d = somar(d, -1);
        return d;
    }
    function especialPendente(id) {
        if (!DATAS[id]) return false;
        var hoje = new Date(), data = dataProxima(id);
        if (hoje < inicioJanela(id, data) || hoje >= somar(data, 1)) return false;
        try { return !localStorage.getItem(CHAVE_ESPECIAL + id + '_' + data.getFullYear()); } catch (e) { return true; }
    }
    function deveMostrarEspecial(id, forcar) {
        if (!DATAS[id]) return false;
        if (forcar) return true;
        if (!especialPendente(id)) return false;
        try { localStorage.setItem(CHAVE_ESPECIAL + id + '_' + dataProxima(id).getFullYear(), '1'); } catch (e) {}
        return true;
    }

    // cena de cada data (400x240)
    function cena(id) {
        if (id === 'natal') return cenaNatal();
        function g(classe, atraso, corpo) { return '<g class="' + classe + '" style="animation-delay:-' + atraso + 's">' + corpo + '</g>'; }
        function varios(n, fn) { var r = ''; for (var i = 0; i < n; i++) r += fn(i, (i * 89 + 17) % 400, (i * 53 + 11) % 150, i * 0.31 % 3); return r; }
        function emblema(svg, x, y, t) { return svg.replace('<svg ', '<svg x="' + x + '" y="' + y + '" width="' + t + '" height="' + t + '" '); }
        function cai(n, cores) { return varios(n, function (i, x, y, a) { return '<rect class="tn-floco" x="' + x + '" y="-10" width="7" height="4" fill="' + cores[i % cores.length] + '" style="animation-delay:-' + (a * 1.3).toFixed(2) + 's"/>'; }); }
        function chao(c) { return F('M0 205Q110 180 220 204T400 196V240H0Z', c); }
        function balao(x, y, c, a) { return g('tn-boia', a, L('M' + x + ' ' + (y + 24) + 'q-8 20 4 44', '#e2e8f0', 1.2) + '<ellipse cx="' + x + '" cy="' + y + '" rx="19" ry="24" fill="' + c + '"/>'); }
        function coracoes(c) { return varios(12, function (i, x, y, a) { return g('tn-boia', a, coracao(x, y, c[i % c.length])); }); }
        function fogos(x, y, c, a) { var r = ''; for (var k = 0; k < 12; k++) { var q = k * Math.PI / 6; r += L('M' + (x + 12 * Math.cos(q)) + ' ' + (y + 12 * Math.sin(q)) + 'L' + (x + 34 * Math.cos(q)) + ' ' + (y + 34 * Math.sin(q)), c, 3); } return g('tn-pulsa', a, r); }

        var C = {
            ano_novo: ['#111044', function () { var cidade = varios(10, function (i) { var h = 40 + i * 37 % 60; return B(i * 40, 240 - h, 34, h, '#1e1b4b') + B(i * 40 + 8, 250 - h, 6, 8, '#fde047'); }); return fogos(90, 70, '#fbbf24', 0) + fogos(310, 60, '#f472b6', 0.6) + fogos(200, 110, '#38bdf8', 1.1) + cidade; }],
            carnaval: ['#4c1d95', function () { return cai(40, ['#facc15', '#ec4899', '#22d3ee', '#4ade80']) + L('M0 50q50 40 100 0t100 0t100 0t100 0', '#f472b6', 4) + g('tn-balanca', 0, emblema(ENF.mascara, 120, 50, 160)) + chao('#6d28d9'); }],
            dia_da_mulher: ['#581c87', function () { return varios(9, function (i) { var x = 24 + i * 44, y = 170 - (i % 3) * 28; return g('tn-balanca', i * 0.3, L('M' + x + ' 240V' + y, '#4ade80', 4) + emblema(ENF.flor(['#f0abfc', '#c4b5fd', '#fda4af'][i % 3], '#fde047'), x - 22, y - 30, 44)); }) + g('tn-pulsa', 0, L('M200 108v34M186 126h28', '#fff', 8) + '<circle cx="200" cy="80" r="28" fill="none" stroke="#fff" stroke-width="8"/>'); }],
            pascoa: ['#7dd3fc', function () { return chao('#4ade80') + g('tn-pula', 0, emblema(ENF.orelhas, 160, 58, 80) + O(200, 150, 32, '#fff') + O(189, 144, 4, '#1f2937') + O(211, 144, 4, '#1f2937') + F('M194 157h12l-6 7Z', '#f472b6')) + [[60, '#ec4899'], [110, '#f59e0b'], [290, '#8b5cf6'], [345, '#2563eb']].map(function (e, i) { return g('tn-balanca', i * 0.4, '<ellipse cx="' + e[0] + '" cy="198" rx="17" ry="23" fill="' + e[1] + '"/>' + L('M' + (e[0] - 14) + ' 198l7-6 7 6 7-6 7 6', '#fff', 3)); }).join(''); }],
            dia_das_maes: ['#9d174d', function () { return coracoes(['#f9a8d4', '#fda4af', '#fbcfe8']) + g('tn-pulsa', 0, emblema(ENF.coracao('#f43f5e'), 130, 45, 140)) + [150, 200, 250].map(function (x, i) { return emblema(ENF.flor(['#f9a8d4', '#fde047', '#c4b5fd'][i], '#fff'), x - 24, 172, 48); }).join(''); }],
            festa_junina: ['#172554', function () { return emblema(svgBandeirinhas(['#ef4444', '#f59e0b', '#22c55e', '#3b82f6'], 3, 28).replace(/class="tc-flag"/g, ''), 0, -40, 400) + chao('#78350f') + L('M165 215l70-18M165 197l70 18', '#a16207', 10) + g('tn-pulsa', 0, F('M200 90c40 40 40 100 0 108-40-8-40-68 0-108Z', '#f97316')) + g('tn-pulsa', 0.4, F('M200 130c22 24 22 60 0 66-22-6-22-42 0-66Z', '#fde047')) + emblema(ENF.chapeuJunino, 48, 140, 80) + varios(14, function (i, x, y, a) { return '<circle class="tn-luz" cx="' + x + '" cy="' + (y + 40) + '" r="2" fill="#fde047" style="animation-delay:' + a.toFixed(2) + 's"/>'; }); }],
            dia_dos_pais: ['#0c2d57', function () { return cai(20, ['#93c5fd', '#60a5fa']) + g('tn-pulsa', 0, F('M165 60h70v30q0 34-35 40-35-6-35-40Z', '#facc15') + L('M165 70q-24 0-18 18t24 18M235 70q24 0 18 18t-24 18', '#facc15', 7) + B(192, 128, 16, 30, '#eab308') + B(170, 156, 60, 14, '#ca8a04') + '<text x="200" y="100" text-anchor="middle" font-size="26" font-weight="bold" fill="#854d0e">PAI</text>') + emblema(ENF.gravata, 60, 130, 70) + emblema(ENF.gravata, 275, 130, 70) + chao('#1e3a8a'); }],
            dia_do_estudante: ['#312e81', function () { return [70, 135, 270, 330].map(function (x, i) { return g('tn-pula', i * 0.45, emblema(ENF.capelo, x - 30, 40 + (i % 2) * 30, 60)); }).join('') + g('tn-boia', 0, emblema(ENF.livro, 135, 90, 130)) + cai(24, ['#facc15', '#38bdf8', '#4ade80']) + chao('#4338ca'); }],
            independencia: ['#38bdf8', function () { return chao('#15803d') + B(92, 30, 6, 190, '#e2e8f0') + g('tn-tremula', 0, B(98, 34, 206, 128, '#16a34a') + F('M201 46l88 52-88 52-88-52Z', '#facc15') + O(201, 98, 32, '#1e3a8a') + L('M171 90q34-8 62 18', '#fff', 5)) + fogos(345, 60, '#facc15', 0) + fogos(40, 80, '#16a34a', 0.8); }],
            sao_luis: ['#fdba74', function () { var casario = ['#1d4ed8', '#f8fafc', '#dc2626', '#facc15', '#0f766e', '#f8fafc'].map(function (c, i) { var x = 20 + i * 60, y = 100 + (i % 3) * 14; return F('M' + (x - 3) + ' ' + y + 'l31-18 31 18Z', '#9a3412') + B(x, y, 56, 190 - y, c) + [0, 1].map(function (k) { return F('M' + (x + 9 + k * 24) + ' ' + (y + 38) + 'v-18q7-10 14 0v18Z', '#0f172a'); }).join(''); }).join(''); return g('tn-pulsa', 0, O(200, 55, 30, '#fff7ed')) + casario + B(0, 190, 400, 50, '#0369a1') + g('tn-boia', 0, F('M60 214h60l-12 12H72Z', '#7c2d12') + F('M90 160v52H62Z', '#fff')); }],
            dia_das_criancas: ['#0ea5e9', function () { return balao(60, 90, '#ef4444', 0) + balao(105, 60, '#facc15', 1) + balao(330, 80, '#a855f7', 0.5) + balao(290, 50, '#22c55e', 1.5) + g('tn-balanca', 0, F('M200 35l45 55-45 75-45-75Z', '#f97316') + F('M200 35l45 55h-90ZM200 90v75l-45-75Z', '#fde047') + L('M200 165q-22 20 0 36t0 36', '#1e3a8a', 2.5)) + chao('#4ade80'); }],
            dia_do_professor: ['#7c2d12', function () { return B(40, 25, 320, 150, '#14532d') + '<rect x="40" y="25" width="320" height="150" fill="none" stroke="#d97706" stroke-width="9"/><g fill="#fff" font-family="cursive" text-anchor="middle">' + g('tn-surge', 0, '<text x="200" y="85" font-size="34">Obrigado,</text>') + g('tn-surge', -0.8, '<text x="200" y="130" font-size="34">professor(a)!</text>') + '</g>' + B(0, 196, 400, 44, '#a16207') + g('tn-pula', 0, emblema(ENF.maca, 62, 150, 52)) + emblema(ENF.livro, 280, 146, 66); }],
            consciencia_negra: ['#1c1917', function () { var faixa = varios(17, function (i) { return F('M' + (i * 25) + ' 222l12-16 13 16-13 16Z', ['#15803d', '#f59e0b', '#dc2626'][i % 3]); }); return g('tn-pulsa', 0, O(200, 100, 80, '#f59e0b')) + ['#5b3216', '#8d5524', '#3b2010'].map(function (c, i) { var x = 120 + i * 58, y = 66 + (i !== 1) * 24; return g('tn-boia', i * 0.6, '<g fill="' + c + '" stroke="#fde68a" stroke-width="2"><rect x="' + (x + 10) + '" y="' + (y + 44) + '" width="24" height="' + (170 - y) + '"/><rect x="' + x + '" y="' + (y + 18) + '" width="44" height="30" rx="10"/>' + [0, 1, 2, 3].map(function (k) { return '<rect x="' + (x + k * 11) + '" y="' + y + '" width="11" height="24" rx="5"/>'; }).join('') + '</g>'); }).join('') + faixa; }]
        };
        return '<svg viewBox="0 0 400 240" aria-hidden="true">' + B(0, 0, 400, 240, C[id][0]) + C[id][1]() + '</svg>';
    }

    function cenaNatal() {
        var neve = '', luzes = '', i;
        for (i = 0; i < 36; i++) {
            neve += '<circle class="tn-floco" cx="' + (i * 67 % 400) + '" cy="-6" r="' + (1 + i % 3 * 0.6) + '" fill="#fff" style="animation-delay:-' + (i * 0.37 % 4).toFixed(2) + 's"/>';
        }
        [[200,78],[184,108],[214,112],[170,142],[198,136],[228,146],[156,176],[190,168],[218,178],[244,174]].forEach(function (p, n) {
            luzes += '<circle class="tn-luz" cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" fill="' + ['#facc15', '#ef4444', '#38bdf8'][n % 3] + '" style="animation-delay:' + (0.5 + n * 0.16).toFixed(2) + 's"/>';
        });
        return '<svg viewBox="0 0 400 240" aria-hidden="true">' +
            '<circle cx="328" cy="48" r="22" fill="#fde68a"/><circle cx="339" cy="41" r="20" fill="#10213f"/>' +
            '<path d="M0 200Q100 168 200 196T400 186V240H0Z" fill="#cbd5e1"/>' +
            '<rect x="190" y="188" width="20" height="22" fill="#78350f"/>' +
            '<path d="M200 55 244 114H156Z" fill="#22a355"/><path d="M200 86 258 154H142Z" fill="#178a47"/><path d="M200 120 272 196H128Z" fill="#12723a"/>' +
            luzes +
            '<path class="tn-estrela" d="M200 30l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2Z" fill="#facc15"/>' +
            '<rect x="112" y="184" width="30" height="26" rx="2" fill="#dc2626"/><path d="M127 184v26M112 194h30" stroke="#fde68a" stroke-width="4"/>' +
            '<rect x="262" y="190" width="26" height="22" rx="2" fill="#2563eb"/><path d="M275 190v22M262 199h26" stroke="#fff" stroke-width="3"/>' +
            '<path d="M0 220Q120 196 230 218T400 212V240H0Z" fill="#f8fafc"/>' + neve + '</svg>';
    }

    function telaEspecial(id, texto) {
        var tema = TEMAS[id], data = dataProxima(id);
        if (document.getElementById('tc-especial')) return;
        var antes = document.activeElement;
        var st = document.createElement('style');
        st.textContent =
            '#tc-especial{position:fixed;inset:0;z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px;' +
                'box-sizing:border-box;background:rgba(2,6,23,.72);font-family:inherit;text-align:center;animation:tn-entra .4s both}' +
            '#tc-especial.tn-sai{animation:tn-entra .35s reverse forwards}' +
            '.tn-caixa{position:relative;width:520px;max-width:100%;max-height:100%;overflow:auto;border-radius:24px;' +
                'background:#10213f;color:#fff;box-shadow:0 30px 80px rgba(0,0,0,.5)}' +
            '.tn-caixa svg{display:block;width:100%;height:auto;overflow:hidden}' +
            '.tn-texto{padding:20px 28px 26px;background:#10213f}' +
            '.tn-data{display:inline-block;margin-bottom:10px;padding:6px 16px;border-radius:20px;background:#facc15;color:#422006;' +
                'font-size:14px;font-weight:700}' +
            '.tn-boia,.tn-pulsa,.tn-balanca,.tn-pula,.tn-tremula{transform-box:fill-box;transform-origin:50% 50%}' +
            '.tn-boia{animation:tn-boia 2.4s ease-in-out infinite alternate}' +
            '.tn-pulsa{animation:tn-pulsa 1.1s ease-in-out infinite alternate}' +
            '.tn-balanca{transform-origin:50% 100%;animation:tn-balanca 1.8s ease-in-out infinite alternate}' +
            '.tn-pula{animation:tn-boia .8s ease-in-out infinite alternate}' +
            '.tn-tremula{transform-origin:0 50%;animation:tn-tremula 1.6s ease-in-out infinite alternate}' +
            '.tn-surge{animation:tn-entra 1s .6s both}' +
            '@keyframes tn-boia{to{transform:translateY(-10px)}}' +
            '@keyframes tn-pulsa{to{transform:scale(1.08)}}' +
            '@keyframes tn-balanca{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}' +
            '@keyframes tn-tremula{to{transform:skewY(2.500deg) scaleX(.96)}}' +
            '.tn-texto h2{margin:0;font-size:32px;color:#fff;animation:tn-sobe .7s .5s both}' +
            '.tn-texto p{margin:10px 0 0;font-size:15px;line-height:1.6;color:#dbeafe;animation:tn-sobe .7s .8s both}' +
            '.tn-pular{position:absolute;top:12px;right:12px;border:0;border-radius:20px;padding:7px 16px;cursor:pointer;' +
                'background:rgba(255,255,255,.16);color:#fff;font:inherit;font-size:13px}' +
            '.tn-pular:focus-visible{outline:3px solid #facc15;outline-offset:2px}' +
            '.tn-barra{position:absolute;left:0;bottom:0;height:4px;width:100%;background:#facc15;transform-origin:left;animation:tn-tempo 5s linear forwards}' +
            '.tn-floco{animation:tn-neve 4s linear infinite}' +
            '.tn-luz{opacity:0;animation:tn-acende 1.4s ease-in-out infinite alternate both}' +
            '.tn-estrela{transform-origin:200px 56px;animation:tn-brilha 1.2s ease-in-out infinite alternate}' +
            '@keyframes tn-entra{from{opacity:0}to{opacity:1}}' +
            '@keyframes tn-sobe{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
            '@keyframes tn-tempo{to{transform:scaleX(0)}}' +
            '@keyframes tn-neve{to{transform:translateY(252px)}}' +
            '@keyframes tn-acende{from{opacity:.35}to{opacity:1}}' +
            '@keyframes tn-brilha{to{transform:scale(1.16)}}' +
            '@media (prefers-reduced-motion:reduce){#tc-especial,#tc-especial *{animation:none!important}.tn-luz{opacity:1}.tn-floco,.tn-barra{display:none}}' +
            '@media print{#tc-especial{display:none}}';
        document.head.appendChild(st);

        var tela = document.createElement('div');
        tela.id = 'tc-especial';
        tela.setAttribute('role', 'dialog');
        tela.setAttribute('aria-modal', 'true');
        tela.setAttribute('aria-label', tema.titulo);
        tela.innerHTML = '<div class="tn-caixa">' + cena(id) +
            '<div class="tn-texto"><span class="tn-data">' + data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
            '</span><h2>' + tema.titulo + '</h2><p></p></div>' +
            '<button type="button" class="tn-pular">Pular</button><i class="tn-barra"></i></div>';
        tela.querySelector('p').textContent = texto;
        document.body.appendChild(tela);

        var botao = tela.querySelector('button'), fechado = false, relogio = setTimeout(sair, 5000);
        function tecla(e) {
            if (e.key === 'Escape') sair();
            if (e.key === 'Tab') { e.preventDefault(); botao.focus(); }
        }
        function sair() {
            if (fechado) return;
            fechado = true;
            clearTimeout(relogio);
            document.removeEventListener('keydown', tecla);
            tela.classList.add('tn-sai');
            setTimeout(function () {
                tela.remove(); st.remove();
                if (antes && antes.focus) antes.focus();
            }, 350);
        }
        botao.onclick = sair;
        document.addEventListener('keydown', tecla);
        botao.focus();
    }

    function abertura(id, opcoes, forcar) {
        var tema = TEMAS[id];
        var querEfeito = opcoes.particulas && tema.particulas.tipo !== 'nenhum';
        if (!querEfeito && !opcoes.mensagem) return;
        var pendenteEspecial = false;
        pendenteEspecial = opcoes.mensagem && especialPendente(id);
        if (!forcar && jaVistoHoje(id) && !pendenteEspecial) return;
        if (!forcar) marcarVisto(id);

        var executar = function () {
            var especial = opcoes.mensagem && deveMostrarEspecial(id, forcar);
            if (especial) { telaEspecial(id, opcoes.mensagemPersonalizada || tema.texto); return; }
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