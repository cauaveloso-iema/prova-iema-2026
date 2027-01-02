// Rode UMA vez (após backup): node scripts-migrar-instituicoes.js
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs'), mongoose = require('mongoose');
mongoose.set('autoIndex', false);
mongoose.plugin(require('./services/tenant').plugin);
(async () => {
  for (const dir of ['models', 'eventos/models', 'inscricoes/models'])
    if (fs.existsSync(`./${dir}`)) fs.readdirSync(`./${dir}`).forEach(f => f.endsWith('.js') && require(`./${dir}/${f}`));
  // mesma escolha de banco que o server.js faz
  const env = process.env.NODE_ENV || 'development';
  const uri = env === 'production' ? (process.env.MONGODB_ATLAS_URI || process.env.MONGODB_URI)
    : env === 'development' ? (process.env.MONGODB_LOCAL_URI || 'mongodb://localhost:27017/provas_online')
    : process.env.MONGODB_URI;
  await mongoose.connect(uri);
  console.log(`Ambiente: ${env} | Banco: ${mongoose.connection.host}/${mongoose.connection.name}`);
  if (!['localhost', '127.0.0.1'].includes(mongoose.connection.host) && !process.argv.includes('--remoto')) {
    await mongoose.disconnect();
    throw new Error('Banco remoto: nada foi alterado. Se for mesmo a intenção, rode com --remoto.');
  }
  const Inst = mongoose.model('Instituicao');
  await Inst.createIndexes();
  const iema = await Inst.findOne({ slug: 'iema-centro' }) ||
    await Inst.create({ nome: 'IEMA Centro', slug: 'iema-centro', tipo: 'instituto', cidade: 'São Luís', perfis: require('./constants/perfis') });
  await Inst.updateOne({ _id: iema._id, 'modulos.0': { $exists: false } }, { $set: { modulos: ['turmas', 'cursos', 'eixos', 'matriculas', 'provas'] } });
  for (const M of Object.values(mongoose.models)) {
    if (['Instituicao', 'ParticipanteEvento'].includes(M.modelName)) continue;
    if (M.schema.path('instituicao')?.instance !== 'ObjectID' && M.schema.path('instituicao')?.instance !== 'ObjectId') {
      // campo de texto próprio: não mexer; desfaz o ID gravado por uma execução anterior
      const c = await M.collection.updateMany({ instituicao: { $type: 'objectId' } }, { $set: { instituicao: null } });
      if (c.modifiedCount) console.log(M.modelName, 'corrigidos', c.modifiedCount);
      continue;
    }
    const r = await M.collection.updateMany({ instituicao: null }, { $set: { instituicao: iema._id } });
    const novos = M.schema.indexes().filter(([, o]) => o.unique).map(([k]) => Object.keys(k).join());
    for (const ix of await M.collection.indexes().catch(() => [])) {
      const k = Object.keys(ix.key);
      if (ix.unique && k[0] !== '_id' && !k.includes('instituicao') && novos.includes([...k, 'instituicao'].join()))
        await M.collection.dropIndex(ix.name);
    }
    if (M.modelName === 'User') // e-mail, CPF etc. voltam a ser únicos no sistema inteiro
      for (const ix of await M.collection.indexes())
        if (ix.unique && 'instituicao' in ix.key) await M.collection.dropIndex(ix.name);
    await M.createIndexes().catch(e => console.warn(M.modelName, e.message));
    console.log(M.modelName, r.modifiedCount);
  }
  // participantes de eventos: a escola fica em "unidade" (segue a do evento; senão, IEMA Centro)
  const P = mongoose.model('ParticipanteEvento');
  for await (const e of mongoose.model('Evento').collection.find({}, { projection: { instituicao: 1 } }))
    await P.collection.updateMany({ eventoId: e._id, unidade: null }, { $set: { unidade: e.instituicao || iema._id } });
  await P.collection.updateMany({ unidade: null }, { $set: { unidade: iema._id } });
  await P.collection.dropIndex('emailHash_1').catch(() => {});
  await P.createIndexes().catch(e => console.warn('ParticipanteEvento', e.message));
  // coleções sem arquivo em models/ (ex.: ProvaRealizada, definida dentro do server.js)
  for (const { name } of await mongoose.connection.db.listCollections({ type: 'collection' }).toArray()) {
    if (name.startsWith('system.') || ['instituicaos', 'sessions', 'participanteeventos'].includes(name)) continue;
    const r = await mongoose.connection.db.collection(name).updateMany({ instituicao: null }, { $set: { instituicao: iema._id } });
    if (r.modifiedCount) console.log('coleção', name, r.modifiedCount);
  }
  await mongoose.disconnect();
})().catch(e => { console.error(e); process.exit(1); });
