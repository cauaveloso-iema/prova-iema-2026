// Regras = padrão (compartilhado) + arquivo próprio da instituição, se existir: regras/<slug>.js
const fs = require('fs'), path = require('path');
// provedores abertos ao público não identificam escola
const PUBLICOS = /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|aol|proton|protonmail|uol|bol|terra|ig)\./;

module.exports = inst => {
  const slug = String(inst.slug || '').replace(/[^a-z0-9-]/g, '');
  const arquivo = path.join(__dirname, slug + '.js');
  const proprias = slug && !['index', 'padrao'].includes(slug) && fs.existsSync(arquivo) ? require(arquivo) : {};
  const dominio = inst.dominioEmail ? { dominioEmail: inst.dominioEmail } : {};
  const r = { ...require('./padrao'), ...proprias, ...inst.regras, ...dominio };
  if (!r.dominioEmail) { // sem domínio informado: vale o do e-mail institucional da escola
    const d = String(inst.email || '').toLowerCase().trim().split('@')[1] || '';
    if (d && !PUBLICOS.test(d)) r.dominioEmail = d;
  }
  return r;
};
