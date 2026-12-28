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
  let desvios = 0, ultimoDesvio = 0, situacao;
  const MINIMO_DESVIO = 2; // segundos virado para os lados ou para cima
  const MINIMO_CABECA_BAIXA = 30; // tempo maior: o aluno pode estar fazendo conta
  let baixaDesde = 0, ultimaBaixa = 0;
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
      if (dur >= minimo && !e.avisado) { e.avisado = true; avisar(AVISOS[tipo === 'cabeca_baixa' ? 'desvio_olhar' : tipo]); if (tipo === 'desvio_olhar' || tipo === 'cabeca_baixa') desvios++; }
      if (dur >= 30) { registrar(tipo, dur); e.desde = agora; }
    } else if (e) {
      // ignora a sobra de menos de 1,5s depois de um envio de 30s
      if (e.avisado && agora - e.desde >= 1500) registrar(tipo, (agora - e.desde) / 1000);
      delete episodios[tipo];
    }
  }
  // Cabeça baixa é gravada como desvio do olhar (tipo que o servidor já aceita)
  const registrar = (tipo, segundos) => enviar('alerta', { tipo: tipo === 'cabeca_baixa' ? 'desvio_olhar' : tipo, segundos: Math.round(segundos) });

  // Giro da cabeça pela posição do nariz entre os olhos e o queixo
  function desviou(l) {
    const p = l.positions;
    const lado = (p[30].x - p[0].x) / Math.max(1, p[16].x - p[0].x);
    const olhos = (p[36].y + p[45].y) / 2;
    const vertical = (p[30].y - olhos) / Math.max(1, p[8].y - olhos);
    if (lado < 0.37 || lado > 0.63 || vertical < 0.15) return 'fora';
    return vertical > 0.55 ? 'baixo' : '';
  }

  async function analisar() {
    try {
      const viva = video.srcObject.getVideoTracks()[0]?.readyState === 'live';
      marcar('camera_indisponivel', !viva, 5);
      if (viva && !document.hidden && video.readyState >= 2) {
        const opcoes = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });
        const rostos = await faceapi.detectAllFaces(video, opcoes).withFaceLandmarks();
        const direcao = rostos.length === 1 ? desviou(rostos[0].landmarks) : '';
        const sumiu = rostos.length === 0;
        const agora = Date.now();
        // Rosto que some enquanto estava virado ou abaixado continua no mesmo movimento
        const virado = direcao === 'fora' || (sumiu && !!episodios.desvio_olhar && !episodios.rosto_ausente?.avisado);
        if (virado) ultimoDesvio = agora;
        if (direcao === 'baixo' || (sumiu && !virado && baixaDesde)) ultimaBaixa = agora;
        // Passagens de menos de 0,8s não zeram a contagem
        const baixa = !virado && agora - ultimaBaixa < 800;
        baixaDesde = baixa ? baixaDesde || agora : 0;
        const fazendoConta = baixa && agora - baixaDesde < MINIMO_CABECA_BAIXA * 1000;
        marcar('rosto_ausente', sumiu && !fazendoConta, acess ? 15 : 5);
        marcar('mais_de_uma_pessoa', rostos.length > 1, 3);
        marcar('desvio_olhar', !acess && agora - ultimoDesvio < 800, MINIMO_DESVIO);
        marcar('cabeca_baixa', !acess && baixa, MINIMO_CABECA_BAIXA);
        mostrarSituacao(rostos.length, virado, baixa);

        // Confere a identidade a cada 60s (10s depois de uma falha)
        if (rostos.length === 1 && !direcao && Date.now() - ultimaId > (falhasId ? 10000 : 60000)) {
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
    setTimeout(analisar, 300);
  }

  // Campo fixo da câmera, com a direção do olhar e a contagem de desvios
  function criarCampo() {
    const estilo = document.createElement('style');
    // Faixa fina no topo, com a câmera à direita: não cobre as questões
    estilo.textContent = `
      .campo-camera{position:fixed;left:0;right:0;top:0;z-index:9000;box-sizing:content-box;height:66px;padding:env(safe-area-inset-top,0px) 10px 0;display:flex;align-items:center;justify-content:flex-end;gap:10px;background:#fff;color:#111827;border-bottom:3px solid #10b981;font:600 12px/1.35 system-ui,sans-serif;text-align:right}
      .campo-camera.alerta{border-color:#ef4444}
      .campo-camera video{width:80px;height:60px;object-fit:cover;transform:scaleX(-1);border-radius:6px;background:#000;flex:none}
      body.camera-topo{padding-top:calc(69px + env(safe-area-inset-top,0px))}
      .camera-topo .monitor-panel,.camera-topo .menu-questoes-rapido{margin-top:69px}
      @media (max-width:700px){.campo-camera{height:52px;font-size:11px}.campo-camera video{width:61px;height:46px}body.camera-topo{padding-top:calc(55px + env(safe-area-inset-top,0px))}.camera-topo .monitor-panel,.camera-topo .menu-questoes-rapido{margin-top:55px}}
      .campo-camera.lateral{right:auto;box-sizing:border-box;height:auto;padding:8px;flex-direction:column-reverse;gap:6px;border:2px solid #10b981;border-radius:12px;text-align:center}
      .campo-camera.lateral.alerta{border-color:#ef4444}
      .campo-camera.lateral video{width:100%;max-width:220px;height:auto;aspect-ratio:4/3}`;
    const campo = document.createElement('section');
    campo.className = 'campo-camera';
    campo.id = 'campoCamera';
    campo.setAttribute('aria-label', 'Monitoramento por câmera');
    situacao = document.createElement('div');
    situacao.textContent = 'Iniciando câmera...';
    const total = document.createElement('div');
    total.id = 'totalDesvios';
    total.textContent = acess ? 'Olhar não avaliado (acessibilidade)' : 'Desvios de olhar: 0';
    const textos = document.createElement('div');
    textos.append(situacao, total);
    campo.append(textos, video);
    document.head.appendChild(estilo);
    document.body.appendChild(campo);
    posicionar();
    setInterval(posicionar, 500); // o quadro de questões é recriado durante a prova
    window.addEventListener('resize', posicionar);
  }

  // Computador: coluna da direita, abaixo do quadro "Questões". Tela estreita: faixa no topo.
  function posicionar() {
    const campo = document.getElementById('campoCamera');
    const r = document.getElementById('menuQuestoesRapido')?.getBoundingClientRect();
    const lateral = window.innerWidth > 900 && !!r && r.width > 0 && r.width < 400
      && r.left > window.innerWidth * 0.6 && r.bottom + 260 < window.innerHeight;
    campo.classList.toggle('lateral', lateral);
    document.body.classList.toggle('camera-topo', !lateral);
    campo.style.top = lateral ? `${r.bottom + 12}px` : '';
    campo.style.left = lateral ? `${r.left}px` : '';
    campo.style.width = lateral ? `${r.width}px` : '';
  }

  function mostrarSituacao(rostos, virado, baixa) {
    const longa = baixa && Date.now() - baixaDesde >= MINIMO_CABECA_BAIXA * 1000;
    const texto = rostos > 1 ? 'Mais de uma pessoa' : virado && !acess ? 'Olhar desviado'
      : baixa && !acess ? 'Cabeça baixa' : rostos === 0 ? 'Rosto não encontrado' : 'Olhando para a tela';
    situacao.textContent = texto;
    document.getElementById('campoCamera').classList.toggle('alerta', texto !== 'Olhando para a tela' && (texto !== 'Cabeça baixa' || longa));
    if (!acess) document.getElementById('totalDesvios').textContent = `Desvios de olhar: ${desvios}`;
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
      criarCampo();
      await video.play();
      carregarModelos().then(analisar).catch(falhou);
    } catch (e) { falhou(e); }
  }

  window.addEventListener('pagehide', () => { for (const t of Object.keys(episodios)) marcar(t, false, 0); });
  window.cameraProva = { iniciar };
})();