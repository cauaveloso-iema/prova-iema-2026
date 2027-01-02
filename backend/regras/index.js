// Regras = padrão (compartilhado) + arquivo próprio da instituição, se existir: regras/<slug>.js
const fs = require('fs'), path = require('path');
module.exports = inst => {
  const slug = String(inst.slug || '').replace(/[^a-z0-9-]/g, '');
  const arquivo = path.join(__dirname, slug + '.js');
  const proprias = slug && !['index', 'padrao'].includes(slug) && fs.existsSync(arquivo) ? require(arquivo) : {};
  const dominio = inst.dominioEmail ? { dominioEmail: inst.dominioEmail } : {};
  return { ...require('./padrao'), ...proprias, ...inst.regras, ...dominio };
};
