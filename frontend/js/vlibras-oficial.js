// frontend/js/vlibras-oficial.js
/**
 * VLibras Oficial do Governo
 * Código oficial do plugin + posicionamento gerenciado pelo draggable.js
 *
 * ✅ O botão do VLibras agora é ARRASTÁVEL (quem move é o draggable.js).
 * ✅ Avisa o gerenciador quando o plugin terminou de carregar (evento "vlibras:pronto").
 * ℹ️  A posição inicial é a do próprio plugin; depois de arrastado, o botão fica onde você soltar.
 */
(function () {
    'use strict';
    if (window.__vlibrasOficial) return;
    window.__vlibrasOficial = true;

    const vlibrasHTML = `
<div vw class="enabled">
  <div vw-access-button class="active"></div>
  <div vw-plugin-wrapper>
    <div class="vw-plugin-top-wrapper"></div>
  </div>
</div>
`;

    function iniciar() {
        // 1) Container oficial do VLibras (sem duplicar)
        if (!document.querySelector('div[vw]')) {
            document.body.insertAdjacentHTML('beforeend', vlibrasHTML);
        }

        // 2) Estilos: o botão fica acima dos demais e com cursor de "arrastar"
        //    (a posição NÃO é fixada aqui: ela é controlada pelo draggable.js)
        const style = document.createElement('style');
        style.textContent = `
            [vw-access-button] {
                z-index: 9999 !important;
                touch-action: none;
                cursor: grab;
            }
            [vw-access-button]:active { cursor: grabbing; }
        `;
        document.head.appendChild(style);

        // 3) Plugin oficial
        const script = document.createElement('script');
        script.src = 'https://vlibras.gov.br/app/vlibras-plugin.js';
        script.onload = function () {
            try {
                new window.VLibras.Widget('https://vlibras.gov.br/app');
                console.log('✅ VLibras carregado (botão arrastável)');
                // Avisa o draggable.js que já pode configurar o arrasto do botão
                window.__vlibrasPronto = true;
                window.dispatchEvent(new CustomEvent('vlibras:pronto'));
            } catch (erro) {
                console.error('❌ Erro ao iniciar o VLibras:', erro);
            }
        };
        script.onerror = function () {
            console.error('❌ Erro ao carregar VLibras');
        };
        document.head.appendChild(script);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }
})();