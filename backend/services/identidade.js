// Troca nome, logo e domínio do IEMA pelos da instituição ao entregar telas e scripts.
// O IEMA Centro e os arquivos originais ficam como estão.
const fs = require('fs'), path = require('path'), jwt = require('jsonwebtoken'), mongoose = require('mongoose');
const RAIZ = path.resolve(__dirname, '../../frontend');

const limpo = v => String(v || '').replace(/[<>"'`\\${}\r\n]/g, '').trim();
function trocar(texto, inst) {
  const nome = limpo(inst.nome);
  let t = texto
    .replace(/Instituto Estadual de Educa[^"'`<\n]{0,50}Maranhão( — IEMA)?/g, () => nome)
    .replace(/IEMA Pleno São Luís( -)? Centro|IEMA PLENO SÃO LUÍS( -)? CENTRO|IEMA Pleno|IEMA PLENO|\bIEMA\b/g, () => nome);
  const dom = String(require('../regras')(inst).dominioEmail || '').replace(/[^a-z0-9.-]/gi, '');
  // sem domínio: não exige o do IEMA e não cria e-mails com ele
  if (!dom) t = t.replace(/endsWith\('@iemasaoluiscentro\.net'\)/g, "includes('@')");
  return t.replace(/iemasaoluiscentro\.net/g, dom || String(inst.slug).replace(/[^a-z0-9-]/g, '') + '.local');
}

const cookie = (req, n) => (req.headers.cookie || '').match(new RegExp('(?:^|; )' + n + '=([a-z0-9-]+)'))?.[1];
async function instituicaoDaTela(req) {
  let ref = req.query.instituicao;
  if (!ref) try { ref = new URL(req.headers.referer).searchParams.get('instituicao'); } catch (_) {}
  ref = String(ref || cookie(req, 'inst') || cookie(req, 'inst_vis') || cookie(req, 'inst_pub') || '');
  if (!/^[a-z0-9-]+$/.test(ref)) return null;
  const inst = await mongoose.model('Instituicao')
    .findOne(mongoose.isValidObjectId(ref) ? { _id: ref } : { slug: ref }).lean();
  return inst && inst.slug !== 'iema-centro' ? inst : null;
}

// no login, guarda a instituição do usuário para as próximas telas
function lembrar(req, res) {
  const enviar = res.json.bind(res);
  res.json = body => {
    if (!body?.token) return enviar(body); // só o login espera; as demais respostas seguem como antes
    (async () => {
      const d = jwt.verify(body.token, process.env.JWT_SECRET);
      if (d.temp) return;
      const u = await mongoose.model('User').collection.findOne({ _id: new mongoose.Types.ObjectId(d.id) }, { projection: { instituicao: 1, role: 1 } });
      if (u?.role !== 'super_admin' && u?.instituicao) res.cookie('inst_vis', String(u.instituicao), { sameSite: 'lax', maxAge: 30 * 864e5 });
      else res.clearCookie('inst_vis');
    })().catch(() => {}).finally(() => enviar(body));
    return res;
  };
}

module.exports = async (req, res, next) => {
  try {
    if (req.path.startsWith('/api/')) { lembrar(req, res); return next(); }
    const logo = req.path === '/uploads/logo-iema.png';
    if (req.method !== 'GET' || !(logo || /\.(html|js)$/.test(req.path))) return next();
    const inst = await instituicaoDaTela(req);
    if (!inst) return next();
    res.set('Cache-Control', 'no-store');
    if (logo) {
      const m = /^data:(image\/\w+);base64,(.+)$/.exec(inst.logo || '');
      return m ? res.type(m[1]).send(Buffer.from(m[2], 'base64')) : res.sendStatus(404);
    }
    const arquivo = path.join(RAIZ, decodeURIComponent(req.path));
    if (!arquivo.startsWith(RAIZ + path.sep) || !fs.existsSync(arquivo)) return next();
    let texto = trocar(await fs.promises.readFile(arquivo, 'utf8'), inst);
    if (arquivo.endsWith('.html') && !texto.includes('barra-instituicao.js'))
      texto = texto.replace(/<\/body>(?![\s\S]*<\/body>)/i, '<script src="/js/barra-instituicao.js"></script></body>');
    res.type(path.extname(arquivo)).send(texto);
  } catch (e) { next(e); }
};
module.exports.trocar = trocar;
