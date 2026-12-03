// frontend/js/professor/nova-prova-mobile.js (extraído de index.js)

// ============================================
// ORGANIZAÇÃO CRIATIVA DO FORMULÁRIO NO MOBILE
// ============================================
(function() {
    function isMobile() {
        return window.innerWidth < 768;
    }
    
    function organizarFormularioMobile() {
        if (!isMobile()) {
            restaurarFormularioOriginal();
            return;
        }
        
        console.log('📱 Organizando formulário de prova para mobile...');
        
        const formContainer = document.querySelector('#formNovaProva');
        if (!formContainer) return;
        
        if (formContainer.hasAttribute('data-mobile-organized')) return;
        formContainer.setAttribute('data-mobile-organized', 'true');
        
        const camposPrincipais = document.createElement('div');
        camposPrincipais.className = 'mobile-form-sections';
        camposPrincipais.style.cssText = `
            display: flex;
            flex-direction: column;
            gap: 12px;
        `;
        
        const secoes = [
            {
                titulo: '📝 Informações Básicas',
                icone: 'fa-info-circle',
                cor: '#4f46e5',
                campos: [
                    { id: 'temaProva', label: 'Tema da Prova', tipo: 'textarea' },
                    { id: 'tituloProva', label: 'Título da Prova', tipo: 'input' },
                    { id: 'periodoProva', label: 'Período Letivo', tipo: 'select' },
                    { id: 'tipoProva', label: 'Tipo de Prova', tipo: 'select' }
                ]
            },
            {
                titulo: '⚙️ Configurações',
                icone: 'fa-sliders-h',
                cor: '#10b981',
                campos: [
                    { id: 'quantidadeQuestoes', label: 'Quantidade de Questões', tipo: 'select' },
                    { id: 'dificuldade', label: 'Dificuldade', tipo: 'select' },
                    { id: 'turmaProva', label: 'Turma', tipo: 'select' }
                ]
            },
            {
                titulo: '📅 Data e Horário',
                icone: 'fa-calendar-alt',
                cor: '#f59e0b',
                campos: [
                    { id: 'dataLimite', label: 'Data Limite', tipo: 'date' },
                    { id: 'horarioInicio', label: 'Horário Início', tipo: 'time' },
                    { id: 'horarioTermino', label: 'Horário Término', tipo: 'time' }
                ]
            },
            {
                titulo: '⏱️ Duração da Prova',
                icone: 'fa-hourglass-half',
                cor: '#8b5cf6',
                campos: [
                    { id: 'duracaoCalculada', label: 'Duração Calculada', tipo: 'custom', isReadonly: true }
                ]
            }
        ];
        
        secoes.forEach((secao, index) => {
            const sectionDiv = document.createElement('div');
            sectionDiv.className = 'mobile-form-section';
            sectionDiv.style.cssText = `
                background: white;
                border-radius: 16px;
                overflow: hidden;
                box-shadow: 0 2px 8px rgba(0,0,0,0.08);
                border-left: 4px solid ${secao.cor};
            `;
            
            const header = document.createElement('div');
            header.style.cssText = `
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 15px;
                background: ${secao.cor}10;
                color: ${secao.cor};
                cursor: pointer;
                font-weight: 600;
                transition: all 0.3s;
            `;
            header.innerHTML = `
                <div style="display: flex; align-items: center; gap: 10px;">
                    <i class="fas ${secao.icone}" style="color: ${secao.cor};"></i>
                    <span>${secao.titulo}</span>
                    ${secao.titulo === '⏱️ Duração da Prova' ? 
                        `<span style="background: ${secao.cor}20; color: ${secao.cor}; padding: 2px 8px; border-radius: 20px; font-size: 0.7rem;">Automático</span>` : ''}
                </div>
                <i class="fas fa-chevron-down" style="transition: transform 0.3s; color: ${secao.cor};"></i>
            `;
            
            const body = document.createElement('div');
            body.style.cssText = `
                padding: 0 15px;
                max-height: 0;
                overflow: hidden;
                transition: max-height 0.3s ease-out, padding 0.3s;
                background: white;
            `;
            
            let camposHTML = '';
            secao.campos.forEach(campo => {
                const elemento = document.getElementById(campo.id);
                if (elemento) {
                    if (campo.tipo === 'textarea') {
                        const clone = elemento.cloneNode(true);
                        clone.style.width = '100%';
                        clone.style.minHeight = '80px';
                        clone.style.padding = '10px';
                        clone.style.border = '2px solid #e5e7eb';
                        clone.style.borderRadius = '12px';
                        clone.style.fontSize = '14px';
                        camposHTML += `
                            <div style="margin-bottom: 15px;">
                                <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.85rem;">
                                    <i class="fas fa-${campo.id === 'temaProva' ? 'lightbulb' : 'heading'}" style="color: ${secao.cor}; margin-right: 5px;"></i>
                                    ${campo.label}
                                </label>
                                ${clone.outerHTML}
                            </div>
                        `;
                    } 
                    else if (campo.id === 'duracaoCalculada') {
                        const duracaoElement = document.getElementById('duracaoCalculada');
                        if (duracaoElement) {
                            camposHTML += `
                                <div style="margin-bottom: 15px;">
                                    <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.85rem;">
                                        <i class="fas fa-hourglass-half" style="color: ${secao.cor}; margin-right: 5px;"></i>
                                        ${campo.label}
                                    </label>
                                    <div id="duracaoCalculadaMobile" style="
                                        background: ${secao.cor}10;
                                        padding: 15px;
                                        border-radius: 12px;
                                        text-align: center;
                                        font-weight: bold;
                                        color: ${secao.cor};
                                        border: 2px solid ${secao.cor}30;
                                        font-size: 1.1rem;
                                    ">
                                        ${duracaoElement.innerHTML}
                                    </div>
                                </div>
                            `;
                            
                            const observer = new MutationObserver(function() {
                                const original = document.getElementById('duracaoCalculada');
                                const mobile = document.getElementById('duracaoCalculadaMobile');
                                if (original && mobile) {
                                    mobile.innerHTML = original.innerHTML;
                                }
                            });
                            observer.observe(duracaoElement, { childList: true, subtree: true, characterData: true });
                        }
                    }
                    else {
                        const clone = elemento.cloneNode(true);
                        clone.style.width = '100%';
                        clone.style.padding = '12px';
                        clone.style.border = '2px solid #e5e7eb';
                        clone.style.borderRadius = '12px';
                        clone.style.fontSize = '14px';
                        camposHTML += `
                            <div style="margin-bottom: 15px;">
                                <label style="display: block; margin-bottom: 8px; font-weight: 600; color: #374151; font-size: 0.85rem;">
                                    <i class="fas ${campo.id === 'dataLimite' ? 'fa-calendar' : campo.id === 'horarioInicio' || campo.id === 'horarioTermino' ? 'fa-clock' : 'fa-list'}" style="color: ${secao.cor}; margin-right: 5px;"></i>
                                    ${campo.label}
                                </label>
                                ${clone.outerHTML}
                            </div>
                        `;
                    }
                }
            });
            
            body.innerHTML = camposHTML;
            
            header.addEventListener('click', () => {
                const isOpen = body.style.maxHeight !== '0px';
                const icon = header.querySelector('.fa-chevron-down');
                
                if (isOpen) {
                    body.style.maxHeight = '0px';
                    body.style.padding = '0 15px';
                    if (icon) icon.style.transform = 'rotate(0deg)';
                } else {
                    body.style.maxHeight = body.scrollHeight + 'px';
                    body.style.padding = '15px';
                    if (icon) icon.style.transform = 'rotate(180deg)';
                    
                    if (secao.titulo === '📅 Data e Horário') {
                        if (typeof calcularDuracao === 'function') {
                            setTimeout(calcularDuracao, 100);
                        }
                    }
                }
            });
            
            sectionDiv.appendChild(header);
            sectionDiv.appendChild(body);
            camposPrincipais.appendChild(sectionDiv);
        });
        
        const botoesDiv = document.createElement('div');
        botoesDiv.style.cssText = `
            margin-top: 20px;
            display: flex;
            flex-direction: column;
            gap: 10px;
        `;
        
        const btnGerar = document.querySelector('#btnGerarProva');
        if (btnGerar) {
            const btnClone = btnGerar.cloneNode(true);
            btnClone.style.cssText = `
                width: 100%;
                padding: 14px;
                font-size: 16px;
                margin: 0;
                border-radius: 40px;
            `;
            botoesDiv.appendChild(btnClone);
            btnGerar.style.display = 'none';
        }
        
        camposPrincipais.appendChild(botoesDiv);
        
        const formGrid = formContainer.querySelector('.form-grid');
        if (formGrid) {
            formGrid.style.display = 'none';
            formGrid.parentNode.insertBefore(camposPrincipais, formGrid.nextSibling);
        }
        
        const style = document.createElement('style');
        style.textContent = `
            @media (max-width: 768px) {
                .mobile-section-header:active {
                    opacity: 0.9;
                    transform: scale(0.99);
                }
                
                .mobile-form-section {
                    animation: fadeInUp 0.4s ease-out;
                }
                
                @keyframes fadeInUp {
                    from {
                        opacity: 0;
                        transform: translateY(20px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
                
                .mobile-section-body .form-control,
                .mobile-section-body select,
                .mobile-section-body input,
                .mobile-section-body textarea {
                    width: 100% !important;
                    font-size: 14px;
                    padding: 10px 12px;
                    box-sizing: border-box;
                }
                
                .mobile-help-btn {
                    position: fixed;
                    bottom: 20px;
                    left: 20px;
                    width: 44px;
                    height: 44px;
                    background: #4f46e5;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.4);
                    cursor: pointer;
                    z-index: 1000;
                    border: 2px solid white;
                }
            }
        `;
        document.head.appendChild(style);
        
        if (!document.querySelector('.mobile-help-btn')) {
            const helpBtn = document.createElement('div');
            helpBtn.className = 'mobile-help-btn';
            helpBtn.innerHTML = '<i class="fas fa-question"></i>';
            helpBtn.title = 'Dicas para preencher a prova';
            helpBtn.onclick = () => {
                mostrarAlertaGeral('💡 DICAS:\n\n• Clique em cada seção para expandir\n• Preencha todos os campos necessários\n• A duração é calculada automaticamente\n• Após preencher, clique em "Gerar Prova com IA"');
            };
            document.body.appendChild(helpBtn);
        }
        
        console.log('✅ Formulário organizado para mobile com todas as seções!');
    }
    
    function restaurarFormularioOriginal() {
        const formContainer = document.querySelector('#formNovaProva');
        if (!formContainer) return;
        
        formContainer.removeAttribute('data-mobile-organized');
        
        const formGrid = formContainer.querySelector('.form-grid');
        if (formGrid) {
            formGrid.style.display = '';
        }
        
        const mobileSections = formContainer.querySelector('.mobile-form-sections');
        if (mobileSections) mobileSections.remove();
        
        const btnGerar = document.querySelector('#btnGerarProva');
        if (btnGerar) btnGerar.style.display = '';
        
        const helpBtn = document.querySelector('.mobile-help-btn');
        if (helpBtn) helpBtn.remove();
        
        console.log('💻 Formulário restaurado para desktop');
    }
    
    document.addEventListener('DOMContentLoaded', () => setTimeout(organizarFormularioMobile, 500));
    window.addEventListener('resize', () => setTimeout(organizarFormularioMobile, 200));
    
    const observer = new MutationObserver(() => {
        const novaProvaTab = document.getElementById('nova-prova');
        if (novaProvaTab && novaProvaTab.classList.contains('active')) {
            setTimeout(organizarFormularioMobile, 100);
        }
    });
    const novaProvaTab = document.getElementById('nova-prova');
    if (novaProvaTab) observer.observe(novaProvaTab, { attributes: true });
    
})();
