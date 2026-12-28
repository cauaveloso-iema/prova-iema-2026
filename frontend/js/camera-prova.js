// Monitoramento por câmera durante a prova. Não grava nem envia imagens.
'use strict';
(function () {
  const API = '/api/inscricoes/camera';
  const CDN = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.2/';
  const AVISOS = {
    rosto_ausente: 'Seu rosto não está aparecendo na câmera.',
    mais_de_uma_pessoa: 'Há mais de uma pessoa na câmera.',
    desvio_olhar: 'Olhe para a tela.',
    outra_pessoa: 'Não foi possível confirmar que é você.',
    camera_indisponivel: 'Câmera indisponível. Isso será registrado para o professor.'
  };
  let provaId, video, acess = false, falhasId = 0, ultimaId = 0;
  const episodios = {}; // tipo -> { desde, avisado, enviado }

  function enviar(rota, corpo) {
    return fetch(`${API}/${rota}`, {
      method: 'POST', keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
      body: JSON.stringify({ provaId, ...corpo })
    }).then(r => r.json()).catch(() => ({ success: false }));
  }

  let relogioAviso;
  function avisar(texto) {
    let el = document.getElementById('avisoCamera');
    if (!el) {
      el = document.createElement('div');
      el.id = 'avisoCamera';
      el.setAttribute('role', 'alert');
      el.className = 'camera-aviso';
      document.body.appendChild(el);
    }
    el.textContent = texto;
    el.hidden = false;
    clearTimeout(relogioAviso);
    relogioAviso = setTimeout(() => { el.hidden = true; }, 6000);
  }

  // Um alerta por episódio, com a duração; episódios longos são enviados a cada 30s
  function marcar(tipo, acontecendo, minimo) {
    const e = episodios[tipo];
    const agora = Date.now();
    if (acontecendo) {
      if (!e) { episodios[tipo] = { desde: agora, avisado: false }; return; }
      const dur = (agora - e.desde) / 1000;
      if (dur >= minimo && !e.avisado) { e.avisado = true; avisar(AVISOS[tipo]); }
      if (dur >= 30) { registrar(tipo, dur); e.desde = agora; }
    } else if (e) {
      if (e.avisado) registrar(tipo, (agora - e.desde) / 1000);
      delete episodios[tipo];
    }
  }
  const registrar = (tipo, segundos) => enviar('alerta', { tipo, segundos: Math.round(segundos) });

  // Giro da cabeça pela posição do nariz entre os olhos e o queixo
  function desviou(l) {
    const p = l.positions;
    const lado = (p[30].x - p[0].x) / Math.max(1, p[16].x - p[0].x);
    const olhos = (p[36].y + p[45].y) / 2;
    const vertical = (p[30].y - olhos) / Math.max(1, p[8].y - olhos);
    return lado < 0.3 || lado > 0.7 || vertical > 0.55 || vertical < 0.15;
  }

  async function analisar() {
    try {
      const viva = video.srcObject.getVideoTracks()[0]?.readyState === 'live';
      marcar('camera_indisponivel', !viva, 5);
      if (viva && !document.hidden && video.readyState >= 2) {
        const opcoes = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });
        const rostos = await faceapi.detectAllFaces(video, opcoes).withFaceLandmarks();
        marcar('rosto_ausente', rostos.length === 0, acess ? 15 : 5);
        marcar('mais_de_uma_pessoa', rostos.length > 1, 3);
        marcar('desvio_olhar', !acess && rostos.length === 1 && desviou(rostos[0].landmarks), 5);

        // Confere a identidade a cada 60s (10s depois de uma falha)
        if (rostos.length === 1 && Date.now() - ultimaId > (falhasId ? 10000 : 60000)) {
          const d = await faceapi.detectSingleFace(video, opcoes).withFaceLandmarks().withFaceDescriptor();
          if (d) {
            ultimaId = Date.now();
            const r = await enviar('identidade', { descriptor: Array.from(d.descriptor) });
            falhasId = r.success && r.mesmo === false ? falhasId + 1 : 0;
            if (falhasId >= 2) { avisar(AVISOS.outra_pessoa); registrar('outra_pessoa', 0); falhasId = 0; }
          }
        }
      }
    } catch (e) { console.warn('[camera-prova]', e); }
    setTimeout(analisar, 1000);
  }

  async function carregarModelos() {
    if (!window.faceapi) {
      await new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = CDN + 'dist/face-api.min.js'; s.onload = ok; s.onerror = erro;
        document.head.appendChild(s);
      });
    }
    const url = CDN + 'model/';
    await Promise.all([faceapi.nets.tinyFaceDetector.load(url), faceapi.nets.faceLandmark68Net.load(url), faceapi.nets.faceRecognitionNet.load(url)]);
  }

  function falhou(e) {
    console.warn('[camera-prova] indisponível:', e);
    avisar(AVISOS.camera_indisponivel);
    registrar('camera_indisponivel', 0);
  }

  // Chamado ANTES do controle de foco, para o pedido de permissão não contar como saída
  async function iniciar(id) {
    if (video) return;
    provaId = id;
    const r = await enviar('prova', {});
    if (!r.success || !r.monitorar) return;
    acess = !!r.acessibilidade;
    try {
      const pedido = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
      const stream = await Promise.race([pedido, new Promise((_, n) => setTimeout(() => n(new Error('sem resposta')), 30000))]);
      video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.autoplay = true; video.srcObject = stream;
      video.setAttribute('aria-label', 'Sua câmera');
      video.className = 'camera-previa';
      document.body.appendChild(video);
      await video.play();
      carregarModelos().then(analisar).catch(falhou);
    } catch (e) { falhou(e); }
  }

  window.addEventListener('pagehide', () => { for (const t of Object.keys(episodios)) marcar(t, false, 0); });
  window.cameraProva = { iniciar };
})();