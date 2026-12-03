// frontend/js/secretaria/scanner.js (extraído de secretaria.js)

function extrairAlunoId(decodedText) {
    if (!decodedText || typeof decodedText !== 'string') return null;
    if (decodedText.match(/^[a-f0-9]{24}$/i)) return decodedText;
    const matchAluno = decodedText.match(/[?&]aluno=([a-f0-9]{24})/i);
    if (matchAluno) return matchAluno[1];
    const matchId = decodedText.match(/[?&]id=([a-f0-9]{24})/i);
    if (matchId) return matchId[1];
    return null;
}

// ============================================
// SCANNER QR CODE
// ============================================
async function iniciarScannerAutomatico() {
    const qrContainer = safeGet('qr-reader-auto');
    if (!qrContainer) return;
    if (scannerAutoAtivo) return;
    qrContainer.innerHTML = '<div id="qr-reader-auto-new" style="width: 100%;"></div>';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        qrContainer.innerHTML = `<div class="camera-error-box">
            <div class="camera-error-icon"><i class="fas fa-video-slash"></i></div>
            <h4>Câmera não suportada</h4>
            <p>Este navegador não oferece suporte à câmera.<br>Use o modo manual para consultar.</p>
            <button class="btn-manual-fallback" onclick="setModo('manual')">
                <i class="fas fa-users"></i> Usar Busca Manual</button></div>`;
        return;
    }
    try {
        scannerAuto = new Html5Qrcode("qr-reader-auto-new");
        await scannerAuto.start({ facingMode: "environment" },
            { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1.0 },
            onScanSuccessAuto, () => {});
        scannerAutoAtivo = true;
    } catch (err) {
        let msg = 'Não foi possível acessar a câmera.';
        if (err.message?.includes('NotFoundError')) msg = 'Nenhuma câmera encontrada neste dispositivo.';
        else if (err.message?.includes('NotAllowedError')) msg = 'Permissão de câmera foi negada.';
        else if (err.message?.includes('NotReadableError')) msg = 'A câmera está sendo usada por outro app.';
        qrContainer.innerHTML = `<div class="camera-error-box">
            <div class="camera-error-icon"><i class="fas fa-video-slash"></i></div>
            <h4>Câmera indisponível</h4>
            <p>${escapeHTML(msg)}<br>Use o modo manual para consultar.</p>
            <button class="btn-manual-fallback" onclick="setModo('manual')">
                <i class="fas fa-users"></i> Usar Busca Manual</button></div>`;
        scannerAutoAtivo = false;
    }
}

async function pararScannerAutomatico() {
    if (scannerAuto && scannerAutoAtivo) { try { await scannerAuto.stop(); } catch (e) {} }
    scannerAutoAtivo = false;
    scannerAuto = null;
}

async function onScanSuccessAuto(decodedText) {
    const alunoId = extrairAlunoId(decodedText);
    if (!alunoId) { notificar('QR Code inválido', 'error'); return; }
    await pararScannerAutomatico();
    await buscarAluno(alunoId);
}

function reiniciarScannerAutomatico() {
    setTimeout(() => { if (!scannerAutoAtivo && modoAtual === 'automatico') iniciarScannerAutomatico(); }, 1000);
}
