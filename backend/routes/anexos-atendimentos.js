// routes/anexos-atendimento.js — montado em /api/gestao-atendimento/anexos
const express = require('express');
const jwt = require('jsonwebtoken');
const { Anexo, Vinculo } = require('../models/AnexoAtendimento');
let QRCode = null;
try { QRCode = require('qrcode'); } catch (e) {}

const TIPOS = ['atestado', 'boletim_ocorrencia', 'declaracao', 'laudo', 'documento_pessoal', 'outros'];
const GRUPO = /^([a-f0-9]{24}|tmp-[a-z0-9-]{16,60})$/;
// Chave própria: o token do link NÃO serve como login
const chave = () => process.env.JWT_SECRET + ':anexos';
const corpo = express.raw({ type: () => true, limit: '8mb' });

function detectarMime(b) {
  if (!Buffer.isBuffer(b) || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b.slice(1, 4).toString() === 'PNG') return 'image/png';
  if (b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.slice(0, 4).toString() === '%PDF') return 'application/pdf';
  return null;
}

async function salvar(req, res, grupo, enviadoPor) {
  try {
    const mime = detectarMime(req.body);
    if (!mime) return res.status(400).json({ success: false, error: 'Envie uma foto (JPG, PNG, WEBP) ou um PDF.' });
    const v = await Vinculo.findOne({ grupo });
    if (v) grupo = v.atendimentoId;
    if (await Anexo.countDocuments({ grupo }) >= 15) {
      return res.status(400).json({ success: false, error: 'Limite de 15 documentos atingido.' });
    }
    await Anexo.create({
      grupo, mime, enviadoPor, dados: req.body, tamanho: req.body.length,
      tipo: TIPOS.includes(req.query.tipo) ? req.query.tipo : 'outros',
      nome: String(req.query.nome || 'documento').slice(0, 120),
      expiraEm: grupo.startsWith('tmp-') ? new Date(Date.now() + 86400000) : undefined
    });
    res.json({ success: true });
  } catch (e) {
    console.error('Erro ao salvar anexo:', e);
    res.status(500).json({ success: false, error: 'Não foi possível salvar o documento.' });
  }
}

const rota = fn => (req, res) => fn(req, res).catch(e => {
  console.error('Anexos:', e);
  res.status(500).json({ success: false, error: 'Erro ao processar o documento.' });
});

// podeAcessarAtendimento(atendimentoId, req): regra de privacidade definida por quem monta a rota
module.exports = (autenticar, soGestao, leitura, podeAcessarAtendimento) => {
  const router = express.Router();

  // grupo = ID do atendimento ou tmp-... (atendimento ainda não registrado)
  async function liberado(grupo, req) {
    const v = await Vinculo.findOne({ grupo });
    const id = v ? String(v.atendimentoId) : String(grupo);
    return id.startsWith('tmp-') || podeAcessarAtendimento(id, req);
  }
  const negar = res => res.status(403).json({ success: false, error: '🔒 Documento protegido (visível apenas para o profissional responsável).' });

  // ---------- PÚBLICO (link do celular) ----------
  const lerLink = (req, res, next) => {
    try { req.link = jwt.verify(req.params.token, chave()); next(); }
    catch (e) { res.status(403).type('text').send('Link expirado ou inválido. Peça um novo link.'); }
  };
  router.get('/publico.js', (req, res) => res.type('application/javascript').send(`
(${paginaCelular.toString()})();`));
  router.get('/publico/:token', lerLink, (req, res) => {
    const nome = String(req.link.n || '').replace(/[<>&"]/g, '');
    res.set('Cache-Control', 'no-store').set('Referrer-Policy', 'no-referrer').type('html').send(`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Enviar documento</title><style>
body{font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:20px;color:#1f2937}
select,label{display:block;width:100%;box-sizing:border-box;padding:14px;margin:12px 0;font-size:16px;border-radius:8px}
label{background:#1e3c72;color:#fff;text-align:center}input{display:none}</style></head><body>
<h2>Enviar documento</h2><p>Atendimento de <strong>${nome}</strong></p>
<select id="tipo"><option value="atestado">Atestado</option><option value="boletim_ocorrencia">Boletim de ocorrência</option><option value="declaracao">Declaração</option><option value="laudo">Laudo</option><option value="documento_pessoal">Documento pessoal</option><option value="outros">Outros</option></select>
<label>📷 Tirar foto<input type="file" accept="image/*" capture="environment"></label>
<label>📎 Escolher arquivo<input type="file" accept="image/*,application/pdf"></label>
<p id="status" role="status"></p><script src="../publico.js"></script></body></html>`);
  });
  router.post('/publico/:token', lerLink, corpo, (req, res) => salvar(req, res, req.link.g, 'Link público'));

  // ---------- GESTÃO (enviar, link, vincular, excluir) ----------
  const validarGrupo = (req, res, next) => GRUPO.test(req.params.grupo)
    ? next() : res.status(400).json({ success: false, error: 'Identificador inválido' });
  const protegerGrupo = (req, res, next) => liberado(req.params.grupo, req)
    .then(ok => ok ? next() : negar(res))
    .catch(e => { console.error('Anexos:', e); res.status(500).json({ success: false, error: 'Erro ao verificar permissão.' }); });

  router.post('/:grupo/link', autenticar, soGestao, validarGrupo, protegerGrupo, express.json(), rota(async (req, res) => {
    const token = jwt.sign({ g: req.params.grupo, n: String(req.body?.alunoNome || '').slice(0, 80) }, chave(), { expiresIn: '30m' });
    const url = `${req.get('x-forwarded-proto') || req.protocol}://${req.get('host')}${req.baseUrl}/publico/${token}`;
    res.json({ success: true, url, qr: QRCode ? await QRCode.toDataURL(url) : null });
  }));
  router.post('/:grupo/vincular', autenticar, soGestao, validarGrupo, protegerGrupo, express.json(), rota(async (req, res) => {
    const id = String(req.body?.atendimentoId || '');
    if (!/^[a-f0-9]{24}$/.test(id)) return res.status(400).json({ success: false, error: 'ID inválido' });
    if (!(await liberado(id, req))) return negar(res);
    await Vinculo.updateOne({ grupo: req.params.grupo }, { atendimentoId: id }, { upsert: true });
    await Anexo.updateMany({ grupo: req.params.grupo }, { $set: { grupo: id }, $unset: { expiraEm: 1 } });
    res.json({ success: true });
  }));

  // ---------- LEITURA (gestão e supervisão) ----------
  router.get('/arquivo/:id', autenticar, leitura, rota(async (req, res) => {
    const a = await Anexo.findById(req.params.id);
    if (!a) return res.status(404).json({ success: false, error: 'Documento não encontrado' });
    if (!(await liberado(a.grupo, req))) return negar(res);
    res.set({ 'Content-Type': a.mime, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    res.send(a.dados);
  }));
  router.delete('/arquivo/:id', autenticar, soGestao, rota(async (req, res) => {
    const a = await Anexo.findById(req.params.id).select('grupo');
    if (a && !(await liberado(a.grupo, req))) return negar(res);
    await Anexo.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  }));
  router.get('/:grupo', autenticar, leitura, validarGrupo, rota(async (req, res) => {
    if (!(await liberado(req.params.grupo, req))) return res.json({ success: true, anexos: [], _mascarado: true });
    const anexos = await Anexo.find({ grupo: req.params.grupo }).select('-dados').sort({ criadoEm: 1 }).lean();
    res.json({ success: true, anexos });
  }));
  router.post('/:grupo', autenticar, soGestao, validarGrupo, protegerGrupo, corpo, (req, res) => salvar(req, res, req.params.grupo, req.userNome));

  return router;
};

module.exports.apagarDoAtendimento = id => Anexo.deleteMany({ grupo: String(id) });

// Roda no celular (é enviada como texto em /publico.js)
function paginaCelular() {
  const status = document.getElementById('status');
  async function reduzir(f) {
    if (!f.type.startsWith('image/')) return f;
    try {
      const img = await createImageBitmap(f);
      const k = Math.min(1, 1800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8));
    } catch (e) { return f; }
  }
  document.querySelectorAll('input[type=file]').forEach(input => input.onchange = async () => {
    const f = input.files[0];
    if (!f) return;
    status.textContent = 'Enviando...';
    try {
      const q = new URLSearchParams({ tipo: document.getElementById('tipo').value, nome: f.name });
      const r = await fetch(location.pathname + '?' + q, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: await reduzir(f) });
      const d = await r.json().catch(() => ({}));
      status.textContent = d.success ? '✅ Enviado! Você pode enviar outro.' : '❌ ' + (d.error || 'Falha no envio (arquivo grande ou link expirado).');
    } catch (e) { status.textContent = '❌ Sem conexão. Tente novamente.'; }
    input.value = '';
  });
}