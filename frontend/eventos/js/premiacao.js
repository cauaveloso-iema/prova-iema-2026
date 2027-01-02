/* Premiação: certificados (PDF pela impressão do navegador) e artes em PNG */
(function () {
    'use strict';

    const parametros = new URLSearchParams(location.search);
    const eventoId = parametros.get('evento');
    const inscricaoId = parametros.get('inscricao');       // participante vendo o próprio certificado
    const token = inscricaoId
        ? localStorage.getItem('participante_eventos_token')
        : (localStorage.getItem('avaliador_token') || localStorage.getItem('token') || localStorage.getItem('auth_token'));
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const CORES = {
        1: { cor: '#b8860b', texto: '#7a5900', nome: '1º lugar' },
        2: { cor: '#7d8794', texto: '#4a525e', nome: '2º lugar' },
        3: { cor: '#a5622a', texto: '#7c4518', nome: '3º lugar' },
        0: { cor: '#1f4e8c', texto: '#163a6b', nome: 'Participação' }
    };
    const estilo = (r) => CORES[r.posicao >= 1 && r.posicao <= 3 ? r.posicao : 0];
    const nomeDe = (r) => r.equipe || r.nome || 'Participante';
    const CAMPOS = ['cfg-titulo', 'cfg-org', 'cfg-data', 'cfg-ass1', 'cfg-ass2'];

    let linhas = [];
    let logo = null;
    let comAvaliacao = true;
    let publicado = null;
    let emails = [];
    let fixo = null;                                        // textos definidos por quem liberou

    const cfg = () => fixo || ({
        titulo: $('cfg-titulo').value.trim(),
        org: $('cfg-org').value.trim(),
        data: $('cfg-data').value.trim(),
        assinaturas: [$('cfg-ass1').value.trim(), $('cfg-ass2').value.trim()].filter(Boolean),
        nota: $('f-nota').checked
    });

    function guardar() {
        try { localStorage.setItem('premiacao_' + eventoId, JSON.stringify(Object.fromEntries(CAMPOS.map(id => [id, $(id).value])))); } catch (_) {}
    }

    function frase(r) {
        const onde = r.categoria ? ` na modalidade ${r.categoria}` : '';
        if (r.posicao >= 1 && r.posicao <= 3) return `conquistou o ${r.posicao}º lugar${onde}`;
        const colocacao = r.posicao ? `, classificando-se em ${r.posicao}º lugar` : '';
        return comAvaliacao ? `participou da competição${onde}${colocacao}` : `participou${onde}`;
    }

    function filtradas() {
        const categoria = fixo ? '*' : $('f-categoria').value;
        const tipo = fixo ? 'todos' : $('f-tipo').value;
        return linhas.filter(r => (categoria === '*' || r.categoria === categoria)
            && (tipo === 'todos' || (tipo === 'podio') === (r.posicao >= 1 && r.posicao <= 3)));
    }

    function desenharCertificados() {
        const c = cfg();
        const lista = filtradas();
        $('certificados').innerHTML = lista.map(r => {
            const e = estilo(r);
            return `
            <article class="item">
                <div class="folha" style="--cor:${e.cor};--cor-texto:${e.texto}">
                    <div class="moldura">
                        ${logo ? `<img class="logo" src="${logo.src}" alt="">` : ''}
                        ${c.org ? `<p class="org">${esc(c.org)}</p>` : ''}
                        <h2 class="titulo">${r.posicao >= 1 && r.posicao <= 3 ? 'Certificado de Premiação' : 'Certificado de Participação'}</h2>
                        <div class="medalha">${r.posicao >= 1 && r.posicao <= 3 ? r.posicao + 'º' : '★'}</div>
                        <p class="texto">Certificamos que</p>
                        <p class="equipe">${esc(nomeDe(r))}</p>
                        ${r.integrantes?.length ? `<p class="nomes">${r.integrantes.map(esc).join(' • ')}</p>` : ''}
                        <p class="texto">${esc(frase(r))} ${comAvaliacao ? 'em' : 'do evento'} <strong>${esc(c.titulo)}</strong>.${c.nota && r.mediaFinal ? ` Pontuação: ${esc(r.mediaFinal.replace('.', ','))}.` : ''}</p>
                        <p class="texto">${esc(c.data)}</p>
                        <div class="rodape">${c.assinaturas.map(a => `<div class="assinatura">${esc(a)}</div>`).join('')}</div>
                    </div>
                </div>
                <button type="button" data-arte="${esc(r.inscricaoId)}">Baixar arte (PNG)</button>
            </article>`;
        }).join('') || '<p class="item">Nenhuma equipe neste filtro.</p>';
    }

    function desenharClassificacao() {
        const c = cfg();
        const categoria = $('f-categoria').value;
        const grupos = [...new Set(linhas.map(r => r.categoria))].filter(g => categoria === '*' || g === categoria);
        $('classificacao').innerHTML = `<h1>${esc(c.titulo)}: classificação</h1>` + grupos.map(g => `
            <h2>${esc(g || 'Geral')}</h2>
            <table>
                <thead><tr><th>Posição</th><th>Equipe</th><th>Integrantes</th><th>Pontuação</th></tr></thead>
                <tbody>${linhas.filter(r => r.categoria === g).map(r => `
                    <tr>
                        <td>${r.posicao ? r.posicao + 'º' : (comAvaliacao ? 'avaliação incompleta' : '—')}</td>
                        <td>${esc(nomeDe(r))}</td>
                        <td>${(r.integrantes || []).map(esc).join(', ')}</td>
                        <td>${esc(String(r.mediaFinal ?? '—').replace('.', ','))}</td>
                    </tr>`).join('')}
                </tbody>
            </table>`).join('');
    }

    // ---------------- artes ----------------
    function texto(ctx, str, x, y, { tam, peso = 400, cor = '#fff', fonte = 'system-ui, sans-serif', largura = 940 }) {
        let t = tam;
        do { ctx.font = `${peso} ${t}px ${fonte}`; t -= 2; } while (ctx.measureText(str).width > largura && t > 16);
        ctx.fillStyle = cor;
        ctx.fillText(str, x, y, largura);
    }

    function fundo(largura, altura, cor) {
        const canvas = document.createElement('canvas');
        canvas.width = largura;
        canvas.height = altura;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#101a33';
        ctx.fillRect(0, 0, largura, altura);
        // raios de luz atrás do destaque
        ctx.save();
        ctx.translate(largura / 2, altura * 0.36);
        ctx.fillStyle = cor;
        ctx.globalAlpha = 0.13;
        for (let i = 0; i < 18; i++) {
            ctx.rotate(Math.PI / 9);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-90, -1600);
            ctx.lineTo(90, -1600);
            ctx.fill();
        }
        ctx.restore();
        ctx.strokeStyle = cor;
        ctx.lineWidth = 12;
        ctx.strokeRect(30, 30, largura - 60, altura - 60);
        ctx.textAlign = 'center';
        return { canvas, ctx };
    }

    function cabecalho(ctx, c) {
        if (logo) {
            const h = 90, w = Math.min(320, logo.width * h / logo.height);
            ctx.drawImage(logo, 540 - w / 2, 55, w, logo.height * w / logo.width);
        }
        texto(ctx, c.titulo, 540, 200, { tam: 52, peso: 700 });
        if (c.org) texto(ctx, c.org, 540, 245, { tam: 30, cor: '#c3cbe0' });
    }

    function medalha(ctx, x, y, raio, cor, rotulo) {
        ctx.beginPath();
        ctx.arc(x, y, raio, 0, Math.PI * 2);
        ctx.fillStyle = cor;
        ctx.fill();
        ctx.lineWidth = raio * 0.07;
        ctx.strokeStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, raio * 0.82, 0, Math.PI * 2);
        ctx.stroke();
        texto(ctx, rotulo, x, y + raio * 0.27, { tam: raio * 0.78, peso: 700, fonte: 'Georgia, serif', largura: raio * 1.5 });
    }

    function baixar(canvas, nome) {
        canvas.toBlob(blob => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_') + '.png';
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        });
    }

    function arteEquipe(r) {
        const c = cfg();
        const e = estilo(r);
        const podio = r.posicao >= 1 && r.posicao <= 3;
        const { canvas, ctx } = fundo(1080, 1080, e.cor);
        cabecalho(ctx, c);
        medalha(ctx, 540, 440, 140, e.cor, podio ? r.posicao + 'º' : '★');
        texto(ctx, e.nome.toUpperCase(), 540, 660, { tam: 60, peso: 800 });
        if (r.categoria) texto(ctx, r.categoria, 540, 715, { tam: 36, cor: '#c3cbe0' });
        texto(ctx, nomeDe(r), 540, 830, { tam: 76, peso: 800, fonte: 'Georgia, serif' });
        (r.integrantes || []).slice(0, 6).join(' • ') && texto(ctx, r.integrantes.slice(0, 6).join(' • '), 540, 890, { tam: 30 });
        if (c.nota && r.mediaFinal) texto(ctx, `${r.mediaFinal.replace('.', ',')} pontos`, 540, 950, { tam: 38, peso: 700 });
        texto(ctx, c.data, 540, 1010, { tam: 26, cor: '#c3cbe0' });
        baixar(canvas, `${r.categoria || 'geral'}-${podio || r.posicao ? r.posicao + '-lugar' : 'participacao'}-${nomeDe(r)}`);
    }

    function artePodio(categoria) {
        const c = cfg();
        const podio = linhas.filter(r => r.categoria === categoria && r.posicao >= 1 && r.posicao <= 3);
        if (!podio.length) return false;
        const { canvas, ctx } = fundo(1080, 1350, CORES[1].cor);
        cabecalho(ctx, c);
        texto(ctx, categoria || 'Classificação geral', 540, 340, { tam: 64, peso: 800, fonte: 'Georgia, serif' });
        // ordem visual do pódio: 2º, 1º, 3º (empates dividem o degrau em linhas)
        [{ p: 2, x: 210, topo: 850 }, { p: 1, x: 540, topo: 720 }, { p: 3, x: 870, topo: 940 }].forEach(({ p, x, topo }) => {
            const equipes = podio.filter(r => r.posicao === p);
            if (!equipes.length) return;
            ctx.fillStyle = CORES[p].cor;
            ctx.fillRect(x - 155, topo, 310, 1220 - topo);
            texto(ctx, `${p}º`, x, topo + 110, { tam: 96, peso: 800, fonte: 'Georgia, serif' });
            equipes.slice(0, 3).forEach((r, i) => {
                const y = topo - 40 - (Math.min(equipes.length, 3) - 1 - i) * 90;
                texto(ctx, nomeDe(r), x, y - (c.nota ? 36 : 0), { tam: 40, peso: 700, largura: 300 });
                if (c.nota) texto(ctx, `${r.mediaFinal.replace('.', ',')} pontos`, x, y, { tam: 28, cor: '#c3cbe0', largura: 300 });
            });
        });
        texto(ctx, c.data, 540, 1285, { tam: 28, cor: '#c3cbe0' });
        baixar(canvas, `podio-${categoria || 'geral'}`);
        return true;
    }

    // ---------------- início ----------------
    function redesenhar() {
        if (!fixo) guardar();
        desenharCertificados();
        desenharClassificacao();
    }

    async function api(url, opcoes = {}) {
        const res = await fetch(url, { ...opcoes, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
        return data;
    }

    function carregarLogo(src) {
        if (!src) return;
        const img = new Image();
        img.onload = () => { logo = img; redesenhar(); };
        img.src = src;
    }

    function situacao() {
        $('situacao').textContent = publicado
            ? `Liberado aos participantes em ${new Date(publicado.publicadoEm).toLocaleString('pt-BR')}. Se algo mudar, libere de novo.`
            : 'Os participantes ainda não veem os certificados.';
        $('btn-recolher').hidden = !publicado;
        $('btn-liberar').textContent = publicado ? 'Atualizar certificados liberados' : 'Enviar certificados aos participantes';
    }

    async function iniciarParticipante() {
        document.body.classList.add('participante');
        const data = await api(`/api/eventos/publico/minhas-inscricoes/${encodeURIComponent(inscricaoId)}/certificado`);
        const c = data.certificado;
        fixo = { titulo: c.titulo, org: c.org, data: c.data, assinaturas: c.assinaturas || [], nota: c.mostrarPontuacao };
        comAvaliacao = c.comAvaliacao;
        linhas = [data.linha];
        redesenhar();
        carregarLogo(c.logo);
    }

    async function iniciarGestor() {
        const data = await api(`/api/eventos/avaliacoes/certificados/${encodeURIComponent(eventoId)}`);
        linhas = data.linhas || [];
        comAvaliacao = data.comAvaliacao;
        publicado = data.publicado;
        emails = data.emails || [];

        let salvo = {};
        try { salvo = JSON.parse(localStorage.getItem('premiacao_' + eventoId) || '{}'); } catch (_) {}
        if (publicado) {
            salvo = { 'cfg-titulo': publicado.titulo, 'cfg-org': publicado.org, 'cfg-data': publicado.data,
                'cfg-ass1': publicado.assinaturas?.[0] || '', 'cfg-ass2': publicado.assinaturas?.[1] || '' };
            $('f-nota').checked = publicado.mostrarPontuacao;
        }
        const dia = data.evento.data ? new Date(data.evento.data) : new Date();
        const padrao = {
            'cfg-titulo': data.evento.titulo,
            'cfg-data': [data.evento.local, dia.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })].filter(Boolean).join(', ')
        };
        CAMPOS.forEach(id => { $(id).value = salvo[id] ?? padrao[id] ?? ''; });

        const categorias = [...new Set(linhas.map(r => r.categoria))];
        $('f-categoria').innerHTML = '<option value="*">Todas</option>'
            + categorias.map(g => `<option value="${esc(g)}">${esc(g || 'Geral')}</option>`).join('');
        document.body.classList.toggle('sem-avaliacao', !comAvaliacao);

        const avisos = [];
        if (data.incompletas) avisos.push(`${data.incompletas} equipe(s) com avaliação incompleta, ainda sem posição.`);
        if (data.fora) avisos.push(`${data.fora} inscrição(ões) sem certificado (${comAvaliacao ? 'sem avaliação' : 'não confirmadas nem presentes'}).`);
        $('aviso').textContent = avisos.length ? 'Atenção: ' + avisos.join(' ') : '';
        situacao();
        redesenhar();
        carregarLogo(publicado?.logo);
    }

    async function iniciar() {
        if ((!eventoId && !inscricaoId) || !token) {
            $('aviso').textContent = 'Entre no sistema e abra esta página pelo botão de certificados.';
            return;
        }
        try { await (inscricaoId ? iniciarParticipante() : iniciarGestor()); }
        catch (err) { $('aviso').textContent = err.message; }
    }

    /** O logo é reduzido antes de ir para o servidor. */
    function logoReduzido() {
        if (!logo) return null;
        const escala = Math.min(1, 500 / Math.max(logo.width, logo.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(logo.width * escala));
        canvas.height = Math.max(1, Math.round(logo.height * escala));
        canvas.getContext('2d').drawImage(logo, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    }

    $('btn-liberar').addEventListener('click', async () => {
        if (!confirm(`Liberar ${linhas.length} certificado(s) para os participantes?`)) return;
        const c = cfg();
        try {
            const r = await api(`/api/eventos/avaliacoes/certificados/${encodeURIComponent(eventoId)}`, {
                method: 'POST',
                body: JSON.stringify({ titulo: c.titulo, org: c.org, data: c.data, assinaturas: c.assinaturas, mostrarPontuacao: c.nota, logo: logoReduzido() })
            });
            publicado = { publicadoEm: new Date() };
            situacao();
            $('aviso').textContent = r.mensagem;
        } catch (err) { $('aviso').textContent = err.message; }
    });
    $('btn-recolher').addEventListener('click', async () => {
        if (!confirm('Os participantes deixarão de ver os certificados. Continuar?')) return;
        try {
            const r = await api(`/api/eventos/avaliacoes/certificados/${encodeURIComponent(eventoId)}`, { method: 'DELETE' });
            publicado = null;
            situacao();
            $('aviso').textContent = r.mensagem;
        } catch (err) { $('aviso').textContent = err.message; }
    });
    $('btn-email').addEventListener('click', () => {
        if (!emails.length) { $('aviso').textContent = 'Nenhum e-mail de participante encontrado.'; return; }
        const corpo = `Olá!\n\nSeu certificado de ${cfg().titulo} está disponível. Entre em ${location.origin}/eventos/minhas-inscricoes.html${window.epQuery || ''} e clique em "Certificado".\n\nObrigado pela participação!`;
        if (navigator.clipboard) navigator.clipboard.writeText(emails.join(', ')).catch(() => {});
        $('aviso').textContent = `${emails.length} e-mail(s) copiados. Se o programa de e-mail abrir sem destinatários, cole no campo Cco.`;
        const cco = emails.join(',');
        location.href = `mailto:?${cco.length < 1500 ? 'bcc=' + encodeURIComponent(cco) + '&' : ''}subject=${encodeURIComponent('Certificado: ' + cfg().titulo)}&body=${encodeURIComponent(corpo)}`;
    });
    $('btn-meu-pdf').addEventListener('click', () => window.print());

    document.addEventListener('input', (e) => {
        if (e.target.matches('.painel input:not([type=file]), .painel select')) redesenhar();
    });
    $('cfg-logo').addEventListener('change', (e) => {
        const arquivo = e.target.files[0];
        if (!arquivo) { logo = null; redesenhar(); return; }
        const leitor = new FileReader();
        leitor.onload = () => carregarLogo(leitor.result);
        leitor.readAsDataURL(arquivo);
    });
    $('certificados').addEventListener('click', (e) => {
        const id = e.target.dataset?.arte;
        const r = id && linhas.find(l => l.inscricaoId === id);
        if (r) arteEquipe(r);
    });
    $('btn-certificados').addEventListener('click', () => { document.body.classList.remove('so-classificacao'); window.print(); });
    $('btn-classificacao').addEventListener('click', () => { document.body.classList.add('so-classificacao'); window.print(); });
    $('btn-podios').addEventListener('click', () => {
        const escolhida = $('f-categoria').value;
        const grupos = [...new Set(linhas.map(r => r.categoria))].filter(g => escolhida === '*' || g === escolhida);
        const feitas = grupos.filter(artePodio).length;
        if (!feitas) $('aviso').textContent = 'Ainda não há posições definidas para montar o pódio.';
    });

    iniciar();
})();