// frontend/js/protagonismo/qrcode-link.js (extraído de protagonismo.js)

// ============================================
// LINK PÚBLICO E UTILITÁRIOS
// ============================================
function copiarLinkPublico() {
    const input = safeGet('linkPublicoInput');
    if (!input) return;
    
    input.select();
    input.setSelectionRange(0, 99999);
    
    try {
        navigator.clipboard.writeText(input.value);
        mostrarToast('Link copiado para a área de transferência!', 'success');
    } catch (e) {
        document.execCommand('copy');
        mostrarToast('Link copiado!', 'success');
    }
}

async function abrirModalQRCode() {
    const linkPublico = window.location.origin + '/protagonismo-publico.html';
    
    safeGet('qrCodeUrlTexto').textContent = linkPublico;
    
    safeGet('qrCodeLoading').style.display = 'flex';
    safeGet('qrCodeImg').style.display = 'none';
    
    if (!modalQRCode) {
        modalQRCode = new bootstrap.Modal(document.getElementById('modalQRCode'));
    }
    modalQRCode.show();
    
    try {
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=10&data=${encodeURIComponent(linkPublico)}`;
        
        const img = new Image();
        img.onload = () => {
            safeGet('qrCodeImg').src = qrUrl;
            safeGet('qrCodeImg').style.display = 'block';
            safeGet('qrCodeLoading').style.display = 'none';
        };
        img.onerror = () => {
            safeGet('qrCodeLoading').innerHTML = `
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #ef4444;"></i>
                <p style="color: #6b7280; margin-top: 10px; font-size: 13px;">
                    Erro ao gerar QR Code.<br>Verifique sua conexão.
                </p>
            `;
        };
        img.src = qrUrl;
    } catch (error) {
        console.error('Erro ao gerar QR Code:', error);
        mostrarToast('Erro ao gerar QR Code', 'error');
    }
}

async function baixarQRCode() {
    const linkPublico = window.location.origin + '/protagonismo-publico.html';
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=1000x1000&margin=20&data=${encodeURIComponent(linkPublico)}`;
    
    try {
        mostrarToast('Preparando download...', 'info');
        
        const response = await fetch(qrUrl);
        const blob = await response.blob();
        
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `qrcode-protagonismo-${new Date().toISOString().split('T')[0]}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        
        mostrarToast('✅ QR Code baixado!', 'success');
    } catch (error) {
        console.error('Erro ao baixar QR Code:', error);
        mostrarToast('Erro ao baixar. Tente novamente.', 'error');
    }
}

function imprimirQRCode() {
    const linkPublico = window.location.origin + '/protagonismo-publico.html';
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=20&data=${encodeURIComponent(linkPublico)}`;
    
    const janelaImpressao = window.open('', '_blank', 'width=800,height=900');
    janelaImpressao.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>QR Code - Protagonismo</title>
            <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body {
                    font-family: 'Segoe UI', sans-serif;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    min-height: 100vh;
                    padding: 40px;
                    background: white;
                }
                .card {
                    text-align: center;
                    padding: 50px;
                    border: 4px dashed #e11d48;
                    border-radius: 30px;
                    max-width: 600px;
                }
                .icone {
                    font-size: 60px;
                    color: #e11d48;
                    margin-bottom: 20px;
                }
                h1 {
                    font-size: 32px;
                    color: #1f2937;
                    margin-bottom: 8px;
                }
                .subtitulo {
                    font-size: 16px;
                    color: #6b7280;
                    margin-bottom: 30px;
                }
                .qr-wrapper {
                    background: white;
                    padding: 20px;
                    border-radius: 20px;
                    border: 3px solid #e11d48;
                    display: inline-block;
                    margin-bottom: 24px;
                }
                .qr-wrapper img {
                    display: block;
                    width: 100%;
                    max-width: 400px;
                }
                .instrucoes {
                    font-size: 18px;
                    color: #4b5563;
                    font-weight: 600;
                    margin-bottom: 15px;
                }
                .instrucoes i {
                    color: #e11d48;
                }
                .rodape {
                    margin-top: 30px;
                    padding-top: 20px;
                    border-top: 2px solid #f3f4f6;
                    font-size: 12px;
                    color: #9ca3af;
                }
                @media print {
                    body { padding: 0; }
                    .card { border-color: #e11d48; page-break-inside: avoid; }
                }
            </style>
        </head>
        <body>
            <div class="card">
                <div class="icone">
                    <i class="fas fa-star"></i>
                </div>
                <h1>Protagonismo Estudantil</h1>
                <p class="subtitulo">Escaneie o QR Code e participe!</p>
                
                <div class="qr-wrapper">
                    <img src="${qrUrl}" alt="QR Code">
                </div>
                
                <p class="instrucoes">
                    <i class="fas fa-mobile-alt"></i>
                    Aponte a câmera do celular para o QR Code
                </p>
                
                <div class="rodape">
                    <i class="fas fa-graduation-cap"></i> EducaPleno • 2026
                </div>
            </div>
            
            <script>
                window.onload = function() {
                    setTimeout(function() {
                        window.print();
                    }, 500);
                };
            <\/script>
        </body>
        </html>
    `);
    janelaImpressao.document.close();
}

async function copiarLinkDoQR() {
    const linkPublico = window.location.origin + '/protagonismo-publico.html';
    
    try {
        await navigator.clipboard.writeText(linkPublico);
        mostrarToast('✅ Link copiado!', 'success');
    } catch (e) {
        const input = document.createElement('input');
        input.value = linkPublico;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        mostrarToast('✅ Link copiado!', 'success');
    }
}
