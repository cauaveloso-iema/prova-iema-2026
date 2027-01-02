const router = require('express').Router();
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const tenant = require('../services/tenant');
const svc = require('../services/backup-escola');

router.use(auth, admin);
const rota = fn => (req, res) => fn(req, res, tenant.atual()).catch(e =>
  res.status(e.status || 500).json({ success: false, error: e.message }));
const superAdmin = (req, res, next) => req.userRole === 'super_admin' ? next()
  : res.status(403).json({ success: false, error: 'Apenas o Super Administrador.' });

router.get('/', rota(async (req, res, escola) => res.json({ success: true, backups: await svc.listar(escola) })));
router.post('/', rota(async (req, res, escola) => res.json({ success: true, ...await svc.criar(escola) })));
router.post('/:nome/recuperar', rota(async (req, res, escola) =>
  res.json({ success: true, ...await svc.recuperar(escola, req.params.nome) })));
router.get('/:nome/download', superAdmin, rota(async (req, res, escola) =>
  res.download(svc.arquivo(escola, req.params.nome))));
router.delete('/:nome', superAdmin, rota(async (req, res, escola) => {
  await svc.excluir(escola, req.params.nome);
  res.json({ success: true });
}));

module.exports = router;
