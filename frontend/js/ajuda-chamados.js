// "Preciso de Ajuda": abre chamados, mostra o status e avisa sobre respostas
(function () {
    const CHAVE = 'educapleno_chamados';
    const STATUS = { aberto: 'Aberto', em_andamento: 'Em andamento', resolvido: 'Resolvido' };
    const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (_) { return {}; } };
    const gravar = d => { try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch (_) {} };
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    // Eventos e Inscrições são sistemas à parte: o chamado diz de qual sistema e tela veio
    const rota = location.pathname;
    const sistema = /\/eventos\//.test(rota) ? 'Eventos' : /\/inscricoes\//.test(rota) ? 'Inscrições' : '';
    const arquivo = rota.split('/').pop().replace(/\.html$/, '');
    const telas = {
        'eventos': 'Administração de eventos', 'avaliador': 'Portal do Avaliador', 'avaliacoes': 'Minhas Avaliações',
        'coordenador': 'Portal do Coordenador', 'inscricao': 'Inscrição em evento', 'minhas-inscricoes': 'Minhas Inscrições',
        'premiacao': 'Certificados e premiação', 'lgpd-eventos': 'Termo LGPD',
        'gerenciar': 'Gestão de Inscrições', 'inscricao-publica': 'Inscrição socioeconômica', 'vincular-biometria': 'Vincular Biometria',
        'autorizar-camera': 'Autorização de câmera (Face ID)', 'lgpd-inscricoes': 'Termo LGPD'
    };
    const origem = sistema ? `Sistema de ${sistema} | ${telas[arquivo] || document.title} | ${rota}` : '';
    // Nesses sistemas, só as telas de administração usam a conta do EducaPleno
    const publica = sistema ? !['eventos', 'gerenciar'].includes(arquivo)
        : /(login|cadastro-etapas|-publico|inscricao)/.test(rota) || !!document.querySelector('.whatsapp-link[data-suporte]');
    const token = !publica && (localStorage.getItem('auth_token') || localStorage.getItem('token'));
    const api = async (caminho, corpo) => {
        const arquivo = corpo instanceof FormData; // com anexo, o navegador define o Content-Type
        const headers = { ...(!arquivo && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) };
        const r = await fetch('/api/ajuda' + caminho, { headers, ...(corpo && { method: 'POST', body: arquivo ? corpo : JSON.stringify(corpo) }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        return d;
    };
    const campoArquivos = '<label>Anexos (opcional)<input type="file" name="arquivos" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx"><small>Até 3 arquivos de 5 MB. Eles são apagados depois de um tempo.</small></label>';
    // Reduz fotos grandes antes de enviar, para ocupar menos espaço no banco
    const reduzir = async f => {
        if (!/^image\//.test(f.type) || f.size < 500000) return f;
        try {
            const img = await createImageBitmap(f);
            const k = Math.min(1, 1600 / Math.max(img.width, img.height));
            const tela = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
            const ctx = tela.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, tela.width, tela.height);
            ctx.drawImage(img, 0, 0, tela.width, tela.height);
            const blob = await new Promise(ok => tela.toBlob(ok, 'image/jpeg', .8));
            return blob && blob.size < f.size ? new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
        } catch (_) { return f; }
    };
    const montar = async (dados, form) => {
        const arquivos = [...(form.querySelector('[type=file]')?.files || [])];
        delete dados.arquivos;
        if (!arquivos.length) return dados;
        if (arquivos.length > 3) throw new Error('Envie até 3 arquivos por mensagem.');
        const fd = new FormData();
        Object.entries(dados).forEach(([k, v]) => fd.append(k, v));
        for (const f of arquivos) fd.append('arquivos', await reduzir(f));
        return fd;
    };
    const anexosDe = m => (m.anexos || []).map(a => new Date(a.expiraEm) < new Date()
        ? `<br><small>📎 ${esc(a.nome)} (expirado)</small>`
        : `<br><a href="#" data-anexo="${a.id}" data-nome="${esc(a.nome)}">📎 ${esc(a.nome)}</a> <small>disponível até ${new Date(a.expiraEm).toLocaleDateString('pt-BR')}</small>`).join('');
    async function baixar(protocolo, link) {
        const r = await fetch(`/api/ajuda/${protocolo}/anexos/${link.dataset.anexo}`, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
        if (!r.ok) { aviso.textContent = 'Arquivo não encontrado ou já expirado.'; return; }
        const url = URL.createObjectURL(await r.blob());
        Object.assign(document.createElement('a'), { href: url, download: link.dataset.nome }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    const respostas = c => c.mensagens.filter(m => m.autor === 'equipe').length;

    const janela = document.createElement('dialog');
    janela.className = 'ch-janela';
    const estilo = document.createElement('style');
    estilo.textContent = `.ch-janela{position:fixed;inset:0;margin:auto;height:fit-content;width:min(92vw,520px);max-height:92vh;overflow:auto;padding:0;border:0;border-radius:20px;background:#fff;color:#334155;text-align:left;box-shadow:0 25px 60px rgba(0,0,0,.35)}
.ch-janela{font-family:'Segoe UI',Arial,sans-serif;line-height:1.5}
.ch-corpo button{width:auto;margin:0;text-transform:none;line-height:1.4}
.ch-corpo select{display:block;width:100%;margin-top:6px;padding:12px 14px;border:2px solid #e2e8f0;border-radius:10px;font:inherit;background:#f8fafc;color:#1f2937}
.ch-janela::backdrop{background:rgba(15,23,42,.7);backdrop-filter:blur(4px)}
.ch-topo{display:flex;align-items:center;gap:14px;padding:22px 24px;color:#fff;background:linear-gradient(135deg,#3b82f6,#2563eb)}
.ch-icone{width:50px;height:50px;flex-shrink:0;border-radius:50%;background:rgba(255,255,255,.25);display:grid;place-items:center;font-size:24px}
.ch-topo h3{margin:0;font-size:1.15rem;color:#fff}.ch-topo p{margin:3px 0 0;font-size:.82rem;color:#fff}
.ch-topo button{margin-left:auto;width:34px;height:34px;flex-shrink:0;border:0;border-radius:50%;cursor:pointer;color:#fff;background:rgba(255,255,255,.25)}
.ch-corpo{padding:24px;font-size:14px}.ch-corpo form{display:flex;flex-wrap:wrap;gap:10px}.ch-corpo form>*{flex:0 0 100%}
.ch-corpo label{display:block;font-size:13px;font-weight:600}
.ch-corpo input,.ch-corpo textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:12px 14px;border:2px solid #e2e8f0;border-radius:10px;font-family:inherit;font-size:14px;background:#f8fafc;color:#1f2937}
.ch-corpo input:focus,.ch-corpo textarea:focus{outline:0;border-color:#2563eb;background:#fff;box-shadow:0 0 0 3px rgba(37,99,235,.15)}
.ch-corpo button{border:0;border-radius:50px;padding:13px 20px;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;color:#fff;background:linear-gradient(135deg,#3b82f6,#2563eb)}
.ch-corpo button:disabled{opacity:.6}
.ch-corpo form>[type=submit]{order:2;flex:1}.ch-corpo form>.sec{order:1;flex:0 0 auto;background:#f1f5f9;color:#475569}
.ch-corpo form>.link{order:3;flex:0 0 100%;background:none;color:#2563eb;padding:8px}
.ch-corpo>.sec{background:#f1f5f9;color:#475569}.ch-corpo>button{margin:4px 6px 0 0}
.ch-corpo>.item{display:flex;justify-content:space-between;width:100%;margin-bottom:8px;border-radius:10px;background:#eff6ff;color:#1e40af}
.ch-info{margin:0;padding:12px 14px;border-radius:10px;background:#eff6ff;color:#1e40af;font-size:13px}
.ch-msg{padding:10px 12px;border-radius:10px;background:#f1f5f9;white-space:pre-wrap;overflow-wrap:anywhere}.ch-msg.equipe{background:#dbeafe}
/* Painel de chamados */
.ch-corpo .ch-totais{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}
.ch-corpo .ch-totais button{margin:0;padding:10px 4px;border-radius:12px;background:#f1f5f9;color:#475569;font-size:12px}
.ch-corpo .ch-totais button b{display:block;font-size:22px}
.ch-corpo .ch-totais button[aria-pressed=true]{background:#2563eb;color:#fff}
.ch-corpo button.ch-card{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:2px 8px;width:100%;margin:0 0 8px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;color:#334155;text-align:left;font-weight:400}
.ch-card small,.ch-cabeca small{display:block;font-size:11px;color:#64748b}
.ch-card b,.ch-cabeca b{font-size:15px;color:#1e40af;letter-spacing:.5px}
.ch-linha{flex:0 0 100%;font-size:12px;color:#64748b}
.ch-status{padding:3px 10px;border-radius:20px;font-size:12px;font-weight:700;background:#fee2e2;color:#991b1b}
.ch-status.em_andamento{background:#fef3c7;color:#92400e}.ch-status.resolvido{background:#dcfce7;color:#166534}
.ch-corpo form>.ch-cabeca{display:flex;flex:0 0 100%;align-items:center;gap:12px}
.ch-corpo .ch-cabeca button{margin-left:auto;padding:7px 14px;background:#f1f5f9;color:#475569}
.ch-corpo form>small{flex:0 0 100%;color:#64748b}
/* Confirmação de envio */
.ch-ok{text-align:center}.ch-ok h4{margin:12px 0 6px;font-size:1.2rem;color:#0f172a;outline:0}.ch-ok p{margin:0 auto;max-width:380px;color:#475569}
.ch-ok-icone{display:grid;place-items:center;width:64px;height:64px;margin:0 auto;border-radius:50%;background:#dcfce7;color:#16a34a;font-size:32px;font-weight:700}
.ch-ok-protocolo{margin:18px 0 12px;padding:16px;border:1px solid #bfdbfe;border-radius:14px;background:#eff6ff}
.ch-ok-protocolo small{display:block;color:#64748b}.ch-ok-protocolo>b{display:block;margin:2px 0 10px;font-size:26px;letter-spacing:2px;color:#1e40af}
.ch-corpo .ch-ok-protocolo button{padding:7px 16px;background:#fff;color:#1e40af;border:1px solid #bfdbfe;font-size:13px}
.ch-ok .ch-ok-nota{font-size:13px}
.ch-ok-acoes{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:18px}.ch-corpo .ch-ok-acoes .sec{background:#f1f5f9;color:#475569}
/* Só no computador: janela mais larga e campos em duas colunas */
@media (min-width:900px){.ch-janela{width:860px;max-height:94vh}.ch-topo{padding:22px 32px}.ch-corpo{padding:26px 32px;font-size:15px}
.ch-corpo form{column-gap:18px;row-gap:14px}.ch-corpo form>label{flex:1 1 calc(50% - 9px);min-width:0}
.ch-corpo form>label:has(textarea),.ch-corpo form>label:has([type=file]){flex-basis:100%}.ch-corpo form>.link{order:1;flex:0 0 auto;align-self:center;padding:8px 0;margin-right:4px}.ch-corpo form>.sec{order:2;margin-left:auto}.ch-corpo form>[type=submit]{order:3;flex:0 0 auto;padding-left:34px;padding-right:34px}.ch-corpo{padding-top:20px;padding-bottom:18px}.ch-topo{padding-top:16px;padding-bottom:16px}}`;
    // Visual profissional (sobrepõe as regras acima)
    estilo.textContent += `.ch-janela{border-radius:14px}.ch-topo{background:#0f2a4a;border-bottom:3px solid #2563eb}.ch-icone{border-radius:10px;background:rgba(255,255,255,.12);font-size:20px}
.ch-corpo input,.ch-corpo textarea,.ch-corpo select{border-width:1px;border-color:#cbd5e1;border-radius:8px;background:#fff}
.ch-corpo button{border-radius:8px}.ch-corpo form>[type=submit],.ch-corpo>[data-novo]{background:#2563eb}
.ch-corpo button:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
.ch-corpo .ch-totais button{border:1px solid #e2e8f0;border-radius:8px;background:#fff}
.ch-corpo .ch-totais button[aria-pressed=true]{border-color:#0f2a4a;background:#0f2a4a}
.ch-corpo button.ch-card{border-left:4px solid #dc2626;border-radius:8px;background:#fff}.ch-corpo button.ch-card.em_andamento{border-left-color:#d97706}.ch-corpo button.ch-card.resolvido{border-left-color:#16a34a}.ch-corpo button.ch-card:hover{background:#f8fafc}
.ch-corpo form>.ch-etapas{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:0;padding:0;list-style:none;font-size:12px;color:#64748b}
.ch-etapas li{border-top:4px solid #e2e8f0;padding-top:4px}.ch-etapas li.feito{border-color:#2563eb;color:#0f2a4a;font-weight:700}
.ch-corpo form>.ch-msg{flex:0 1 auto;max-width:85%;margin-right:15%;border:1px solid #e2e8f0;background:#f8fafc}
.ch-corpo form>.ch-msg:not(.equipe){margin:0 0 0 15%;background:#eff6ff;border-color:#bfdbfe}.ch-msg small{color:#64748b;font-weight:700}`;
    document.head.appendChild(estilo);
    janela.innerHTML = '<div class="ch-topo"><span class="ch-icone"><i class="fas fa-headset"></i></span><div><h3>Preciso de Ajuda</h3><p>' + (sistema ? 'Sistema de ' + sistema : 'Preencha os dados e fale conosco') + '</p></div><button type="button" aria-label="Fechar"><i class="fas fa-times"></i></button></div><div class="ch-corpo"></div><p role="status" style="margin:0;padding:0 20px 16px"></p>';
    document.body.appendChild(janela);
    const corpo = janela.querySelector('.ch-corpo');
    const aviso = janela.querySelector('[role=status]');
    janela.querySelector('.ch-topo button').onclick = () => janela.close();
    let aberto = null;
    // Nos perfis os chamados vêm da conta; nas páginas públicas, do aparelho
    const carregar = async () => token ? api('/meus').catch(() => [])
        : (await Promise.all(Object.keys(ler()).map(p => api('/' + p).catch(() => null)))).filter(Boolean);

    // Telefone: só números, no formato (00) 00000-0000
    corpo.addEventListener('input', ({ target }) => {
        if (target.name !== 'telefone') return;
        const n = target.value.replace(/\D/g, '').slice(0, 11);
        const meio = n.length > 10 ? 7 : 6;
        target.value = n.length < 3 ? n
            : `(${n.slice(0, 2)}) ${n.slice(2, meio)}${n.length > meio ? '-' + n.slice(meio) : ''}`;
    });

    // Nos perfis: painel "Meus chamados" com protocolo, totais e situação de cada um
    let filtro = '';
    const dataHora = d => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '-';
    async function painel() {
        aberto = null;
        aviso.textContent = '';
        corpo.innerHTML = 'Carregando seus chamados...';
        let itens;
        try { itens = await api('/meus'); }
        catch (e) {
            corpo.innerHTML = '<p>Não foi possível carregar seus chamados.</p><button data-de-novo>Tentar de novo</button> <button class="sec" data-novo>Abrir novo chamado</button>';
            corpo.querySelector('[data-de-novo]').onclick = painel;
            corpo.querySelector('[data-novo]').onclick = novo;
            return;
        }
        const total = s => itens.filter(c => !s || c.status === s).length;
        const visiveis = itens.filter(c => !filtro || c.status === filtro);
        corpo.innerHTML = '<div class="ch-totais">' + [['', 'Feitos'], ['aberto', 'Abertos'], ['em_andamento', 'Em andamento'], ['resolvido', 'Resolvidos']]
            .map(([v, r]) => `<button data-f="${v}" aria-pressed="${filtro === v}"><b>${total(v)}</b>${r}</button>`).join('') + '</div>' +
            (visiveis.length ? visiveis.map(c => `<button class="ch-card ${esc(c.status)}" data-p="${esc(c.protocolo)}">
                <span><small>Protocolo</small><b>${esc(c.protocolo)}</b></span><span class="ch-status ${esc(c.status)}">${STATUS[c.status]}</span>
                <span class="ch-linha">${esc(c.categoria || 'Outro') + (c.tema ? ' · Tema: ' + esc(c.tema) : '')} · aberto em ${dataHora(c.criadoEm)}</span>
                <span class="ch-linha">${c.status === 'resolvido' ? 'Resolvido' : 'Atualizado'} em ${dataHora(c.atualizadoEm)}${respostas(c) > (ler()[c.protocolo] || 0) ? ' · <b>nova resposta</b>' : ''}</span></button>`).join('')
                : `<p class="ch-info">${itens.length ? 'Nenhum chamado nesta situação.' : 'Você ainda não abriu nenhum chamado.'}</p>`) +
            '<button data-novo>Abrir novo chamado</button>';
        corpo.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filtro = b.dataset.f; painel(); });
        corpo.querySelectorAll('[data-p]').forEach(b => b.onclick = () => detalhe(b.dataset.p));
        corpo.querySelector('[data-novo]').onclick = novo;
    }

    async function lista() {
        if (token) return painel();
        aberto = null;
        aviso.textContent = '';
        corpo.innerHTML = 'Carregando seus chamados...';
        const itens = await carregar();
        if (!itens.length) return novo();
        corpo.innerHTML = '<p>Seus chamados</p>' + itens.map(c =>
            `<button class="item" data-p="${c.protocolo}"><span>${c.protocolo}</span><span>${STATUS[c.status]}${respostas(c) > (ler()[c.protocolo] || 0) ? ' • nova resposta' : ''}</span></button>`).join('') +
            '<button data-novo>Abrir novo chamado</button>' + (token ? '' : ' <button class="sec" data-consultar>Consultar protocolo</button> <button class="sec" data-recuperar>Perdi o protocolo</button>');
        corpo.querySelectorAll('[data-p]').forEach(b => b.onclick = () => detalhe(b.dataset.p));
        corpo.querySelector('[data-novo]').onclick = novo;
        corpo.querySelector('[data-consultar]')?.addEventListener('click', consultar);
        corpo.querySelector('[data-recuperar]')?.addEventListener('click', recuperar);
    }

    function formulario(html, enviar) {
        aviso.textContent = '';
        corpo.innerHTML = `<form>${html}</form>`;
        const form = corpo.firstChild;
        form.onsubmit = async e => {
            e.preventDefault();
            const botao = form.querySelector('[type=submit]');
            botao.disabled = true;
            try { await enviar(Object.fromEntries(new FormData(form)), form); }
            catch (erro) { aviso.textContent = erro.message; }
            botao.disabled = false;
        };
        const voltar = form.querySelector('[data-voltar]');
        if (voltar) voltar.onclick = lista;
    }

    function novo() {
        aberto = null;
        const temOutros = token || Object.keys(ler()).length;
        const campo = (rotulo, attrs) => `<label>${rotulo} *<input required ${attrs}></label>`;
        const pessoais = token ? '<p class="ch-info">Seus dados de cadastro vão junto com o chamado.</p>' :
            campo('Nome', 'name="nome" placeholder="Seu nome completo" minlength="3" maxlength="100"') +
            campo('Telefone', 'name="telefone" type="tel" inputmode="numeric" placeholder="(00) 00000-0000" minlength="14" maxlength="15"') +
            campo('E-mail', 'name="email" type="email" placeholder="seu@email.com" maxlength="120"') +
            (document.getElementById('ajudaTurma') ? campo('Turma', 'name="turma" placeholder="Ex: 101" maxlength="40"') + campo('Curso', 'name="curso" placeholder="Ex: Eventos" maxlength="60"') : '');
        formulario(`${pessoais}
            <label>Assunto *<select name="categoria" required><option value="">Selecione</option>${['Acesso e senha', 'Provas e notas', 'Cadastro', 'Inscrições e eventos', 'Outro'].map(o => `<option${sistema && o === 'Inscrições e eventos' ? ' selected' : ''}>${o}</option>`).join('')}</select></label>
            <label data-outro hidden style="display:none">Tema *<input name="tema" placeholder="Escreva o tema do chamado" minlength="3" maxlength="60" disabled></label>
            <label>Problema enfrentado *<textarea name="problema" placeholder="Descreva o que está acontecendo..." required minlength="10" maxlength="1000" rows="4"></textarea></label>
            ${campoArquivos}
            <input name="site" tabindex="-1" autocomplete="off" style="display:none">
            <button type="submit"><i class="fas fa-paper-plane"></i> Abrir chamado</button> <button type="button" class="sec" data-voltar>${temOutros ? 'Voltar' : 'Cancelar'}</button> ${token ? '' : '<button type="button" class="link" data-consultar>Já tenho protocolo</button><button type="button" class="link" data-recuperar>Perdi o protocolo</button>'}`,
            async (d, form) => {
                const c = await api('', await montar({ ...d, pagina: origem || document.title }, form));
                gravar({ ...ler(), [c.protocolo]: 0 });
                if (window.Notification?.permission === 'default') Notification.requestPermission();
                enviado(c);
            });
        // "Outro": mostra o campo e torna obrigatório dizer qual é
        const assunto = corpo.querySelector('[name=categoria]');
        const conferirOutro = () => {
            const outro = assunto.value === 'Outro', caixa = corpo.querySelector('[data-outro]'), campoOutro = caixa.querySelector('input');
            caixa.hidden = !outro;
            caixa.style.display = outro ? '' : 'none';
            campoOutro.disabled = !outro;
            campoOutro.required = outro;
        };
        assunto.addEventListener('change', conferirOutro);
        conferirOutro();
        if (!temOutros) corpo.querySelector('[data-voltar]').onclick = () => janela.close();
        corpo.querySelector('[data-consultar]')?.addEventListener('click', consultar);
        corpo.querySelector('[data-recuperar]')?.addEventListener('click', recuperar);
    }

    // Confirmação do envio: só o essencial
    function enviado(c) {
        aberto = null;
        aviso.textContent = '';
        corpo.innerHTML = `<div class="ch-ok">
            <span class="ch-ok-icone" aria-hidden="true">✓</span>
            <h4 tabindex="-1">Chamado enviado com sucesso</h4>
            <p>Recebemos sua solicitação. Agora é só aguardar: nossa equipe vai analisar e responder.</p>
            <div class="ch-ok-protocolo"><small>Protocolo</small><b>${esc(c.protocolo)}</b><button type="button" data-copiar>Copiar protocolo</button></div>
            <p class="ch-ok-nota">${token ? 'Acompanhe a resposta em <b>Solicitar chamado</b>.' : '<b>Anote o protocolo.</b> Ele é usado para consultar a resposta.'}</p>
            <div class="ch-ok-acoes"><button type="button" class="sec" data-fechar>Fechar</button><button type="button" data-ver>Acompanhar chamado</button></div></div>`;
        corpo.querySelector('h4').focus();
        corpo.querySelector('[data-copiar]').onclick = e => navigator.clipboard?.writeText(c.protocolo)
            .then(() => { e.target.textContent = 'Copiado ✓'; }).catch(() => {});
        corpo.querySelector('[data-fechar]').onclick = () => janela.close();
        corpo.querySelector('[data-ver]').onclick = () => detalhe(c.protocolo);
    }

    function recuperar() {
        formulario(`<label>Nome completo cadastrado<input name="nome" required minlength="3" maxlength="100"></label>
            <label>Telefone cadastrado, com DDD<input name="telefone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="(00) 00000-0000" required minlength="14" maxlength="15"></label>
            <button type="submit">Confirmar</button> <button type="button" class="sec" data-voltar>Voltar</button>`,
            async d => {
                const achados = await api('/recuperar', d);
                const salvos = ler();
                achados.forEach(c => { salvos[c.protocolo] ??= 0; });
                gravar(salvos);
                if (achados.length === 1) return detalhe(achados[0].protocolo);
                aviso.textContent = '';
                corpo.innerHTML = '<p>Confirmado. Escolha o protocolo:</p>' + achados.map(c =>
                    `<button class="item" data-p="${c.protocolo}"><span>${c.protocolo}, ${new Date(c.criadoEm).toLocaleDateString('pt-BR')}</span><span>${STATUS[c.status]}</span></button>`).join('');
                corpo.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => detalhe(b.dataset.p); });
            });
    }

    function consultar() {
        formulario('<label>Protocolo<input name="p" required placeholder="EP-XXXXXXX" maxlength="12"></label><button type="submit">Consultar</button> <button type="button" class="sec" data-voltar>Voltar</button>',
            async d => {
                const c = await api('/' + encodeURIComponent(d.p.trim().toUpperCase()));
                gravar({ [c.protocolo]: 0, ...ler() });
                await detalhe(c.protocolo);
            });
    }

    async function detalhe(protocolo) {
        const c = await api('/' + protocolo).catch(e => { aviso.textContent = e.message; });
        if (!c) return;
        aberto = protocolo;
        gravar({ ...ler(), [protocolo]: respostas(c) });
        marcar(false);
        const rascunho = corpo.querySelector('textarea[name=texto]')?.value || '';
        formulario(`<div class="ch-cabeca"><span><small>Protocolo</small><b>${c.protocolo}</b></span><span class="ch-status ${c.status}">${STATUS[c.status]}</span><button type="button" class="sec" data-copiar>Copiar</button></div>
            <small>${esc(c.categoria || 'Outro') + (c.tema ? ' · Tema: ' + esc(c.tema) : '')} · aberto em ${dataHora(c.criadoEm)}</small>
            <ol class="ch-etapas" aria-label="Situação do chamado">${Object.entries(STATUS).map(([k, n], i) => `<li class="${i <= Object.keys(STATUS).indexOf(c.status) ? 'feito' : ''}"${k === c.status ? ' aria-current="step"' : ''}>${n}</li>`).join('')}</ol>
            ${c.mensagens.map(m => `<div class="ch-msg ${m.autor}"><small>${m.autor === 'equipe' ? 'Suporte' : 'Você'}, ${new Date(m.data).toLocaleString('pt-BR')}</small><br>${esc(m.texto)}${anexosDe(m)}</div>`).join('')}
            <textarea name="texto" required maxlength="1000" rows="2" aria-label="Nova mensagem" placeholder="Escreva uma resposta"></textarea>
            ${campoArquivos}
            <button type="submit">Enviar mensagem</button> <button type="button" class="sec" data-voltar>Meus chamados</button>`,
            async (d, form) => {
                await api(`/${protocolo}/mensagens`, await montar(d, form));
                corpo.querySelector('textarea').value = '';
                await detalhe(protocolo);
            });
        corpo.querySelector('textarea').value = rascunho;
        corpo.querySelector('[data-copiar]').onclick = () => navigator.clipboard?.writeText(protocolo)
            .then(() => { aviso.textContent = 'Protocolo copiado.'; }).catch(() => {});
        corpo.querySelectorAll('[data-anexo]').forEach(a => a.onclick = e => { e.preventDefault(); baixar(protocolo, a); });
    }

    function marcar(tem) {
        document.querySelectorAll('.btn-ajuda-flutuante, [data-suporte]').forEach(b => { b.style.outline = tem ? '4px solid #ef4444' : ''; });
    }

    const avisados = {};
    async function verificar() {
        if (janela.open && aberto) {
            const c = await api('/' + aberto).catch(() => null);
            if (c && respostas(c) > ler()[aberto]) await detalhe(aberto);
            return;
        }
        let novas = false;
        for (const c of await carregar()) {
            const p = c.protocolo;
            if (respostas(c) <= (ler()[p] || 0)) continue;
            novas = true;
            if (avisados[p] !== respostas(c) && window.Notification?.permission === 'granted') {
                try { new Notification('EducaPleno', { body: `Seu chamado ${p} recebeu uma resposta.` }); } catch (_) {}
            }
            avisados[p] = respostas(c);
        }
        marcar(novas);
    }

    window.abrirAjuda = () => { if (!janela.open) janela.showModal(); lista(); };
    // Captura o clique antes dos modais antigos de cada página
    document.addEventListener('click', e => {
        if (!e.target.closest('.btn-ajuda-flutuante, [data-suporte]')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        window.abrirAjuda();
    }, true);
    // Garante a opção no menu do perfil, mesmo com o HTML antigo em cache
    const menu = document.getElementById('userDropdown');
    if (token && menu && !menu.querySelector('[data-suporte]')) {
        menu.insertAdjacentHTML('afterbegin', '<div class="dropdown-item" data-suporte style="cursor:pointer"><div class="icon-box bg-blue"><i class="fas fa-headset"></i></div><div class="item-text">Solicitar chamado</div></div>');
    }
    // Botão flutuante só onde o menu do perfil não tem a opção (fora de iframes)
    if (token && window.top === window && !document.querySelector('.btn-ajuda-flutuante, [data-suporte]')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-ajuda-flutuante';
        b.title = 'Solicitar chamado';
        b.innerHTML = '<i class="fas fa-headset"></i>';
        b.style.cssText = 'position:fixed;left:16px;bottom:90px;z-index:9000;width:52px;height:52px;border:0;border-radius:50%;background:#2563eb;color:#fff;font-size:22px;cursor:pointer';
        document.body.appendChild(b);
    }
    // Eventos, Inscrições e páginas públicas: o mesmo botão redondo, só com o ícone, em todas as telas (em iframe, vale o de fora)
    if (sistema || /(visitas|biblioteca|protagonismo)-publico/.test(rota)) {
        document.querySelectorAll('.btn-ajuda-flutuante').forEach(b => b.remove()); // botões antigos de cada página
        if (window.top === window) {
            if (!document.querySelector('link[href*="font-awesome"]')) {
                document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">');
            }
            estilo.textContent += `.ch-fab{position:fixed;left:16px;bottom:calc(90px + env(safe-area-inset-bottom,0px));z-index:9000;display:grid;place-items:center;width:52px;height:52px;margin:0;padding:0;border:0;border-radius:50%;background:#2563eb;color:#fff;font-size:22px;cursor:pointer}
@media print{.ch-fab,.ch-janela{display:none!important}}`;
            document.body.insertAdjacentHTML('beforeend', '<button type="button" class="ch-fab" data-suporte title="Solicitar chamado" aria-label="Solicitar chamado"><i class="fas fa-headset"></i></button>');
        }
    }
    // Link da notificação (#chamado=EP-XXXX) abre direto a conversa, só nos perfis
    const abrirDoLink = () => {
        const p = /^#chamado=([\w-]+)$/.exec(location.hash)?.[1];
        if (!p || !token) return;
        history.replaceState(null, '', location.pathname + location.search);
        if (!janela.open) janela.showModal();
        detalhe(p);
    };
    window.addEventListener('hashchange', abrirDoLink);
    abrirDoLink();
    verificar();
    setInterval(() => { if (!document.hidden) verificar(); }, 60000);
})();