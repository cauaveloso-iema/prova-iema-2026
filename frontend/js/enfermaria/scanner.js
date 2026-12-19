// frontend/js/enfermaria/scanner.js (extraído de enfermaria.js)

// ============================================
// SCANNER AUTOMÁTICO
// ============================================
async function iniciarScannerAutomatico() {
    const qrContainer = safeGet('qr-reader-auto');
    if (!qrContainer) return;
    // 📅 Ano letivo diferente do vigente: não liga a câmera, mostra o aviso
    if (await aplicarBloqueioAnoRegistro()) return;
    if (scannerAutoAtivo || __scannerIniciando) return;
    __scannerIniciando = true;
    
    qrContainer.innerHTML = '<div id="qr-reader-auto-new" style="width: 100%;"></div>';
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        qrContainer.innerHTML = `<div class="alert alert-warning m-3" style="border-radius: 12px;"><i class="fas fa-video-slash" style="font-size: 32px; display: block; margin-bottom: 10px;"></i><strong>Câmera não disponível</strong><br>Use o <strong>Modo Manual</strong>.<button class="btn btn-sm btn-primary mt-3" onclick="setModo('manual')" style="border-radius: 30px;"><i class="fas fa-users"></i> Modo Manual</button></div>`;
        __scannerIniciando = false;
        return;
    }
    
    try {
        scannerAuto = new Html5Qrcode("qr-reader-auto-new");
        const config = { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 };
        await scannerAuto.start({ facingMode: "environment" }, config, onScanSuccessAuto, () => {});
        scannerAutoAtivo = true;
    } catch (err) {
        let msg = 'Não foi possível acessar a câmera.';
        if (err.message?.includes('NotFoundError')) msg = 'Nenhuma câmera encontrada.';
        else if (err.message?.includes('NotAllowedError')) msg = 'Permissão de câmera negada.';
        else if (err.message?.includes('NotReadableError')) msg = 'Câmera em uso por outro app.';
        qrContainer.innerHTML = `<div class="alert alert-warning m-3" style="border-radius: 12px;"><i class="fas fa-video-slash" style="font-size: 32px; display: block; margin-bottom: 10px;"></i><strong>Câmera indisponível</strong><br><span style="font-size: 13px;">${msg}</span><button class="btn btn-sm btn-primary mt-3" onclick="setModo('manual')" style="border-radius: 30px;"><i class="fas fa-users"></i> Modo Manual</button></div>`;
        scannerAutoAtivo = false;
        scannerAuto = null;
    } finally {
        __scannerIniciando = false;
    }
}

async function pararScannerAutomatico() {
    if (!scannerAuto) { scannerAutoAtivo = false; __scannerIniciando = false; return; }
    try { if (scannerAutoAtivo) await scannerAuto.stop(); } catch (e) {}
    scannerAutoAtivo = false;
    scannerAuto = null;
    __scannerIniciando = false;
}

async function onScanSuccessAuto(decodedText) {
    const alunoId = extrairAlunoId(decodedText);
    if (!alunoId) { 
        if(typeof window.mostrarToast === 'function') window.mostrarToast('QR Code inválido'); 
        return; 
    }
    await pararScannerAutomatico();
    await buscarAluno(alunoId);
}

function extrairAlunoId(decodedText) {
    if (!decodedText || typeof decodedText !== 'string') return null;
    if (decodedText.match(/^[a-f0-9]{24}$/i)) return decodedText;
    const matchAluno = decodedText.match(/[?&]aluno=([a-f0-9]{24})/i);
    if (matchAluno) return matchAluno[1];
    const matchId = decodedText.match(/[?&]id=([a-f0-9]{24})/i);
    if (matchId) return matchId[1];
    return null;
}

function reiniciarScannerAutomatico() {
    setTimeout(() => { if (!scannerAutoAtivo && !__scannerIniciando && modoAtual === 'automatico') iniciarScannerAutomatico(); }, 1000);
}