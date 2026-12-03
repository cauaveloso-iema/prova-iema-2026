// frontend/js/professor/nova-prova-anexos.js (extraído de index.js)

// ============================================
// FUNÇÕES PARA ANEXOS
// ============================================
let anexos = [];

let arquivosParaUpload = [];

function inicializarTabsAnexos() {
    const tabs = document.querySelectorAll('.anexo-tab');
    
    tabs.forEach(tab => {
        tab.removeAttribute('onclick');
        
        tab.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            
            const tipo = this.getAttribute('data-tipo');
            if (tipo) {
                mostrarTipoAnexo(tipo);
            }
        });
    });
}

function mostrarTipoAnexo(tipo) {
    console.log(`📎 Mostrando tab de anexos: ${tipo}`);
    
    document.querySelectorAll('.anexo-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    document.querySelectorAll('.tab-anexo-content').forEach(content => {
        content.style.display = 'none';
    });
    
    const tabAtiva = document.querySelector(`.anexo-tab[data-tipo="${tipo}"]`);
    if (tabAtiva) {
        tabAtiva.classList.add('active');
    }
    
    const conteudo = document.getElementById(`tab-${tipo}`);
    if (conteudo) {
        conteudo.style.display = 'block';
    }
}

function adicionarTexto() {
    const titulo = document.getElementById('textoTitulo').value.trim();
    const conteudo = document.getElementById('textoConteudo').value.trim();
    
    if (!titulo) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite um título para o texto', 'info');
        return;
    }
    
    if (!conteudo) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite o conteúdo do texto', 'info');
        return;
    }
    
    if (conteudo.length > 10000) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ O texto é muito longo (máx: 10,000 caracteres)', 'error');
        return;
    }
    
    const novoAnexo = {
        tipo: 'texto',
        titulo: titulo,
        conteudo: conteudo,
        descricao: document.getElementById('textoDescricao').value.trim(),
        data: new Date().toISOString()
    };
    
    anexos.push(novoAnexo);
    atualizarListaAnexos();
    
    document.getElementById('textoTitulo').value = '';
    document.getElementById('textoConteudo').value = '';
    document.getElementById('textoDescricao').value = '';
    document.getElementById('charCount').textContent = '10000';
    
    mostrarAlerta('mostrarAlertaGeralProva', `✅ Texto "${titulo}" adicionado!`, 'success');
}

function adicionarLink() {
    const titulo = document.getElementById('linkTitulo').value.trim();
    const url = document.getElementById('linkURL').value.trim();
    
    if (!titulo) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite um título para o link', 'info');
        return;
    }
    
    if (!url) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite a URL do link', 'info');
        return;
    }
    
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        mostrarAlerta('mostrarAlertaGeralProva', '⚠️ Digite uma URL válida (comece com http:// ou https://)', 'error');
        return;
    }
    
    const novoAnexo = {
        tipo: 'link',
        titulo: titulo,
        url: url,
        descricao: document.getElementById('linkDescricao').value.trim(),
        data: new Date().toISOString()
    };
    
    anexos.push(novoAnexo);
    atualizarListaAnexos();
    
    document.getElementById('linkTitulo').value = '';
    document.getElementById('linkURL').value = '';
    document.getElementById('linkDescricao').value = '';
    
    mostrarAlerta('mostrarAlertaGeralProva', `✅ Link "${titulo}" adicionado!`, 'success');
}

function handleFileSelect(e) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    console.log(`📁 ${files.length} arquivo(s) selecionado(s)`);
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        if (file.size > 10 * 1024 * 1024) {
            mostrarAlerta('mostrarAlertaGeralProva', `⚠️ Arquivo "${file.name}" muito grande (máx: 10MB)`, 'error');
            continue;
        }
        
        const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain', 
                            'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        const allowedExtensions = /\.(pdf|jpg|jpeg|png|gif|txt|doc|docx)$/i;
        
        if (!allowedTypes.includes(file.type) && !file.name.match(allowedExtensions)) {
            mostrarAlerta('mostrarAlertaGeralProva', `⚠️ Tipo de arquivo não permitido: "${file.name}"`, 'error');
            continue;
        }
        
        const arquivoExistente = arquivosParaUpload.find(f => 
            f.name === file.name && f.size === file.size
        );
        
        if (arquivoExistente) {
            console.log(`📄 Arquivo duplicado ignorado: ${file.name}`);
            continue;
        }
        
        arquivosParaUpload.push(file);
        console.log(`✅ Arquivo adicionado: ${file.name} (${formatFileSize(file.size)})`);
        
        mostrarPreviewArquivo(file);
    }
    
    atualizarContadorAnexos();
    
    console.log('📊 Estado atual dos arquivos para upload:', {
        total: arquivosParaUpload.length,
        arquivos: arquivosParaUpload.map(f => ({ name: f.name, size: f.size, type: f.type }))
    });
    
    e.target.value = '';
}

function handleFiles(files) {
    Array.from(files).forEach(file => {
        if (file.size > 10 * 1024 * 1024) {
            mostrarAlerta('mostrarAlertaGeralProva', `⚠️ Arquivo "${file.name}" muito grande (máx: 10MB)`, 'error');
            return;
        }
        
        const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain', 
                            'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        
        if (!allowedTypes.includes(file.type) && !file.name.match(/\.(pdf|jpg|jpeg|png|gif|txt|doc|docx)$/i)) {
            mostrarAlerta('mostrarAlertaGeralProva', `⚠️ Tipo de arquivo não permitido: "${file.name}"`, 'error');
            return;
        }
        
        arquivosParaUpload.push(file);
        mostrarPreviewArquivo(file);
    });
    
    document.getElementById('fileInput').value = '';
}

function mostrarPreviewArquivo(file) {
    const listaAnexos = document.getElementById('listaAnexos');
    const emptyAnexos = document.getElementById('emptyAnexos');
    
    if (emptyAnexos) {
        emptyAnexos.style.display = 'none';
    }
    
    let iconClass = 'fa-file';
    let iconColor = 'other';
    
    if (file.type === 'application/pdf') {
        iconClass = 'fa-file-pdf';
        iconColor = 'pdf';
    } else if (file.type.startsWith('image/')) {
        iconClass = 'fa-file-image';
        iconColor = 'image';
    } else if (file.type === 'text/plain') {
        iconClass = 'fa-file-alt';
        iconColor = 'text';
    } else if (file.type.includes('word')) {
        iconClass = 'fa-file-word';
        iconColor = 'text';
    }
    
    const fileSize = formatFileSize(file.size);
    const fileId = 'file-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
    
    const fileHTML = `
        <div class="file-preview" id="${fileId}">
            <div class="file-info">
                <div class="file-icon ${iconColor}">
                    <i class="fas ${iconClass}"></i>
                </div>
                <div class="file-details">
                    <div class="file-name">${file.name}</div>
                    <div class="file-size">${fileSize}</div>
                    <div style="margin-top: 5px; font-size: 0.8rem; color: #6b7280;">
                        <i class="fas fa-clock"></i> Será enviado ao gerar a prova
                    </div>
                </div>
                <button onclick="removerArquivoPreview('${fileId}', '${file.name}')" style="
                    background: #ef4444; 
                    color: white; 
                    border: none; 
                    width: 30px; 
                    height: 30px; 
                    border-radius: 50%; 
                    cursor: pointer; 
                    display: flex; 
                    align-items: center; 
                    justify-content: center;
                ">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        </div>
    `;
    
    listaAnexos.insertAdjacentHTML('afterbegin', fileHTML);
    atualizarContadorAnexos();
}

async function removerArquivoPreview(fileId, fileName) {
    const confirmar = await confirm(`Remover o arquivo "${fileName}" da lista?`);
    if (confirmar) {
        const element = document.getElementById(fileId);
        if (element) {
            element.remove();
        }
        
        arquivosParaUpload = arquivosParaUpload.filter(f => f.name !== fileName);
        atualizarContadorAnexos();
        
        if (arquivosParaUpload.length === 0 && anexos.length === 0) {
            const emptyAnexos = document.getElementById('emptyAnexos');
            if (emptyAnexos) {
                emptyAnexos.style.display = 'block';
            }
        }
    }
}

function atualizarListaAnexos() {
    const listaAnexos = document.getElementById('listaAnexos');
    const emptyAnexos = document.getElementById('emptyAnexos');
    
    if (anexos.length === 0 && arquivosParaUpload.length === 0) {
        if (emptyAnexos) {
            emptyAnexos.style.display = 'block';
        }
        listaAnexos.innerHTML = '';
        return;
    }
    
    if (emptyAnexos) {
        emptyAnexos.style.display = 'none';
    }
    
    let html = '';
    
    anexos.forEach((anexo, index) => {
        let icon, colorClass, tipoTexto;
        
        switch(anexo.tipo) {
            case 'texto':
                icon = 'fa-file-alt';
                colorClass = 'anexo-texto';
                tipoTexto = 'Texto';
                break;
            case 'link':
                icon = 'fa-link';
                colorClass = 'anexo-link';
                tipoTexto = 'Link';
                break;
            default:
                icon = 'fa-file';
                colorClass = 'anexo-outro';
                tipoTexto = 'Arquivo';
        }
        
        html += `
            <div class="anexo-card ${colorClass}">
                <div class="anexo-info">
                    <div class="anexo-titulo">
                        <i class="fas ${icon}"></i>
                        ${anexo.titulo}
                        <span style="font-size: 0.8rem; background: #e5e7eb; padding: 2px 8px; border-radius: 10px; color: #6b7280;">
                            ${tipoTexto}
                        </span>
                    </div>
                    
                    ${anexo.descricao ? `
                    <div class="anexo-descricao">${anexo.descricao}</div>
                    ` : ''}
                    
                    <div class="anexo-metadata">
                        ${anexo.url && anexo.tipo === 'link' ? 
                            `<span><i class="fas fa-external-link-alt"></i> <a href="${anexo.url}" target="_blank" style="color: #3b82f6;">Abrir link</a></span>` : 
                        anexo.conteudo ? 
                            `<span><i class="fas fa-text-height"></i> ${anexo.conteudo.length} caracteres</span>` : ''}
                    </div>
                </div>
                
                <div class="anexo-acoes">
                    <button onclick="removerAnexo(${index})" style="
                        background: #ef4444; 
                        color: white; 
                        border: none; 
                        width: 32px; 
                        height: 32px; 
                        border-radius: 50%; 
                        cursor: pointer; 
                        display: flex; 
                        align-items: center; 
                        justify-content: center;
                    ">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            </div>
        `;
    });
    
    listaAnexos.innerHTML = html;
    atualizarContadorAnexos();
}

async function removerAnexo(index) {
    const confirmar = await confirm('Remover este material?');
    if (confirmar) {
        anexos.splice(index, 1);
        atualizarListaAnexos();
    }
}

function configurarContadorTexto() {
    const textarea = document.getElementById('textoConteudo');
    if (textarea) {
        textarea.addEventListener('input', function() {
            const charCount = 10000 - this.value.length;
            const charCountElement = document.getElementById('charCount');
            if (charCountElement) {
                charCountElement.textContent = charCount;
                
                if (charCount < 0) {
                    charCountElement.style.color = '#ef4444';
                } else if (charCount < 100) {
                    charCountElement.style.color = '#f59e0b';
                } else {
                    charCountElement.style.color = '#6b7280';
                }
            }
        });
    }
}

function atualizarContadorAnexos() {
    const totalAnexos = anexos.length + arquivosParaUpload.length;
    const contadorElement = document.getElementById('contadorAnexos');
    if (contadorElement) {
        contadorElement.textContent = totalAnexos;
        
        if (arquivosParaUpload.length > 0) {
            contadorElement.style.background = '#f59e0b';
            contadorElement.title = `${arquivosParaUpload.length} arquivo(s) aguardando upload`;
        } else {
            contadorElement.style.background = '';
            contadorElement.title = '';
        }
    }
}

async function uploadArquivosPendentes() {
    const resultados = [];
    
    for (const file of arquivosParaUpload) {
        try {
            const resultado = await uploadArquivoIndividual(file);
            resultados.push(resultado);
        } catch (error) {
            console.error(`Erro ao fazer upload de ${file.name}:`, error);
            throw error;
        }
    }
    
    return resultados;
}

async function uploadArquivoIndividual(file) {
    const formData = new FormData();
    formData.append('arquivo', file);
    
    const token = localStorage.getItem('auth_token');
    
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.addEventListener('load', () => {
            if (xhr.status === 200) {
                try {
                    const response = JSON.parse(xhr.responseText);
                    if (response.success) {
                        resolve({
                            tipo: response.file.tipo || 'arquivo',
                            titulo: response.file.nome || file.name,
                            nomeArquivo: response.file.nomeArquivo || file.name,
                            tamanho: response.file.tamanho || file.size,
                            url: response.file.url,
                            mimetype: file.type
                        });
                    } else {
                        reject(new Error(response.error || `Erro no upload de ${file.name}`));
                    }
                } catch (e) {
                    reject(new Error(`Resposta inválida do servidor para ${file.name}`));
                }
            } else {
                reject(new Error(`Erro HTTP ${xhr.status}: ${xhr.statusText}`));
            }
        });
        
        xhr.addEventListener('error', () => {
            reject(new Error(`Erro de rede ao fazer upload de ${file.name}`));
        });
        
        xhr.open('POST', '/api/upload/temp');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.send(formData);
    });
}

async function limparTodosAnexos() {
    const confirmar = await confirm('Tem certeza que deseja remover todos os materiais adicionados?');
    if (confirmar) {
        anexos = [];
        arquivosParaUpload = [];
        
        const listaAnexos = document.getElementById('listaAnexos');
        if (listaAnexos) {
            listaAnexos.innerHTML = '';
        }
        
        const emptyAnexos = document.getElementById('emptyAnexos');
        if (emptyAnexos) {
            emptyAnexos.style.display = 'block';
        }
        
        document.getElementById('textoTitulo').value = '';
        document.getElementById('textoConteudo').value = '';
        document.getElementById('textoDescricao').value = '';
        document.getElementById('linkTitulo').value = '';
        document.getElementById('linkURL').value = '';
        document.getElementById('linkDescricao').value = '';
        document.getElementById('fileInput').value = '';
        
        atualizarContadorAnexos();
        mostrarAlerta('mostrarAlertaGeralProva', '✅ Todos os materiais foram removidos', 'success');
    }
}

function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    const dropZone = document.getElementById('dropZone');
    if (dropZone) {
        dropZone.classList.add('drop-zone-active');
    }
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    const dropZone = document.getElementById('dropZone');
    if (dropZone) {
        dropZone.classList.remove('drop-zone-active');
    }
}

function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    const dropZone = document.getElementById('dropZone');
    if (dropZone) {
        dropZone.classList.remove('drop-zone-active');
    }
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFiles(files);
    }
}

async function uploadArquivo(file, fileId) {
    const formData = new FormData();
    formData.append('arquivo', file);
    
    const token = localStorage.getItem('auth_token');
    
    try {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
                const percentComplete = (e.loaded / e.total) * 100;
                const progressBar = document.getElementById(`progress-${fileId}`);
                if (progressBar) {
                    progressBar.style.width = percentComplete + '%';
                }
            }
        });
        
        xhr.addEventListener('load', () => {
            if (xhr.status === 200) {
                const response = JSON.parse(xhr.responseText);
                if (response.success) {
                    const anexo = {
                        tipo: response.file.tipo,
                        titulo: response.file.nome,
                        nomeArquivo: response.file.nomeArquivo,
                        tamanho: response.file.tamanho,
                        url: response.file.url,
                        mimetype: file.type,
                        status: 'uploaded'
                    };
                    
                    if (response.file.tipo === 'texto' && response.file.conteudo) {
                        anexo.conteudo = response.file.conteudo;
                    }
                    
                    anexos.push(anexo);
                    atualizarContadorAnexos();
                    
                    const progressBar = document.getElementById(`progress-${fileId}`);
                    if (progressBar) {
                        progressBar.style.background = '#10b981';
                    }
                    
                    arquivosParaUpload = arquivosParaUpload.filter(f => f.name !== file.name);
                }
            }
        });
        
        xhr.addEventListener('error', () => {
            mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro ao fazer upload de "${file.name}"`, 'error');
            
            const progressBar = document.getElementById(`progress-${fileId}`);
            if (progressBar) {
                progressBar.style.background = '#ef4444';
            }
        });
        
        xhr.open('POST', '/api/upload/temp');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.send(formData);
        
    } catch (error) {
        console.error('Erro no upload:', error);
        mostrarAlerta('mostrarAlertaGeralProva', `❌ Erro ao fazer upload: ${error.message}`, 'error');
    }
}

async function removerArquivoUpload(fileId, fileName) {
    const confirmar = await confirm(`Remover o arquivo "${fileName}"?`);
    if (confirmar) {
        const element = document.getElementById(fileId);
        if (element) {
            element.remove();
        }
        
        arquivosParaUpload = arquivosParaUpload.filter(f => f.name !== fileName);
        anexos = anexos.filter(a => a.nomeArquivo !== fileName);
        atualizarContadorAnexos();
        
        if (anexos.length === 0 && arquivosParaUpload.length === 0) {
            const emptyAnexos = document.getElementById('emptyAnexos');
            if (emptyAnexos) {
                emptyAnexos.style.display = 'block';
            }
        }
    }
}

async function processarAnexosParaEnvio() {
    const todosAnexos = [];
    
    console.log(`📦 Processando anexos para envio:`);
    console.log(`   - Textos/Links: ${anexos.length}`);
    console.log(`   - Arquivos para upload: ${arquivosParaUpload.length}`);
    
    anexos.forEach(anexo => {
        console.log(`   ↳ Anexo já existente: ${anexo.tipo} - "${anexo.titulo}"`);
        
        const anexoCopia = { ...anexo };
        todosAnexos.push(anexoCopia);
    });
    
    if (arquivosParaUpload.length > 0) {
        console.log(`📤 Iniciando upload de ${arquivosParaUpload.length} arquivo(s)`);
        
        const token = localStorage.getItem('auth_token');
        if (!token) {
            console.error('❌ Token de autenticação não encontrado');
            return todosAnexos;
        }
        
        const uploadPromises = arquivosParaUpload.map(async (file, index) => {
            try {
                console.log(`⬆️ Uploading arquivo ${index + 1}/${arquivosParaUpload.length}: ${file.name} (${formatFileSize(file.size)})`);
                
                const formData = new FormData();
                formData.append('arquivo', file);
                
                const response = await fetch('/api/upload/temp', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData
                });
                
                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(`HTTP ${response.status}: ${errorText}`);
                }
                
                const result = await response.json();
                
                if (result.success && result.file) {
                    console.log(`✅ Upload concluído: ${file.name}`);
                    
                    return {
                        tipo: result.file.tipo || 'arquivo',
                        titulo: result.file.nome || file.name,
                        nomeArquivo: result.file.nomeArquivo || file.name,
                        tamanho: result.file.tamanho || file.size,
                        url: result.file.url,
                        mimetype: file.type,
                        data: new Date().toISOString()
                    };
                } else {
                    throw new Error(result.error || `Upload falhou para ${file.name}`);
                }
                
            } catch (error) {
                console.error(`❌ Erro ao processar arquivo ${file.name}:`, error);
                return null;
            }
        });
        
        try {
            const resultados = await Promise.all(uploadPromises);
            
            const anexosArquivos = resultados.filter(r => r !== null);
            todosAnexos.push(...anexosArquivos);
            
            console.log(`✅ ${anexosArquivos.length}/${arquivosParaUpload.length} arquivos processados com sucesso`);
            
        } catch (error) {
            console.error('❌ Erro geral no upload de arquivos:', error);
        }
    }
    
    console.log(`📤 Total de anexos para envio: ${todosAnexos.length}`);
    console.log('📝 Lista completa de anexos:', todosAnexos.map(a => ({
        tipo: a.tipo,
        titulo: a.titulo,
        tamanho: a.tamanho || 'N/A',
        url: a.url || 'N/A'
    })));
    
    return todosAnexos;
}

function mostrarTabAnexo(tipo) {
    console.log(`📎 Mostrando tab de anexos: ${tipo}`);
    
    document.querySelectorAll('.anexo-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    document.querySelectorAll('.tab-anexo-content').forEach(content => {
        content.style.display = 'none';
    });
    
    const tabAtiva = document.querySelector(`.anexo-tab[onclick*="${tipo}"]`);
    if (tabAtiva) {
        tabAtiva.classList.add('active');
    }
    
    const conteudo = document.getElementById(`tab-${tipo}`);
    if (conteudo) {
        conteudo.style.display = 'block';
    }
}
