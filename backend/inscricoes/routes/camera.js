// /api/inscricoes/camera — listas de turmas/cursos, termo da câmera e respostas dos responsáveis
'use strict';
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

const User = require('../../models/User');
const PasskeyCredencial = require('../models/PasskeyCredencial');
const FaceID = require('../../models/FaceID');
const CameraConsentimento = require('../models/CameraConsentimento');
const passkeyCrypto = require('../utils/passkeyCrypto');
const { soDigitos, hashCPF } = require('../utils/seguranca');
const { VERSAO, cameraAtiva, statusCamera, recebendoRespostas } = require('../utils/consentimentoCamera');
const CameraConfig = require('../models/CameraConfig');
const CameraAlerta = require('../models/CameraAlerta');
const { authenticateToken, podeConsultar, podeEditar } = require('../middlewares/auth-inscricoes');

const rpId = (req) => process.env.WEBAUTHN_RP_ID || req.headers.host?.split(':')[0] || 'localhost';
const escapar = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pendentes = new Map(); // challenge -> pedido (uso único, 5 min)

const usos = new Map();
function limitar(req, res, next) {
  const agora = Date.now();
  const u = usos.get(req.ip);
  if (!u || agora > u.ate) usos.set(req.ip, { n: 1, ate: agora + 10 * 60 * 1000 });
  else if (++u.n > 200) return res.status(429).json({ success: false, error: 'Muitas tentativas. Aguarde alguns minutos.' });
  next();
}
setInterval(() => {
  const agora = Date.now();
  for (const [k, v] of pendentes) if (agora > v.expira) pendentes.delete(k);
  for (const [k, v] of usos) if (agora > v.ate) usos.delete(k);
}, 60 * 1000).unref();

const rota = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (e) {
    console.error('❌ [CAMERA]', e);
    res.status(500).json({ success: false, error: 'Erro interno.' });
  }
};
const falha = (res, status, error) => res.status(status).json({ success: false, error });

// Lê os documentos de um model, se ele existir no projeto
async function ler(nome) {
  try {
    const Model = require(`../../models/${nome}`);
    return await Model.find({}).setOptions({ skipAutopopulate: true }).lean();
  } catch (e) {
    console.warn(`⚠️ [CAMERA] não li ${nome}:`, e.message);
    return [];
  }
}
const ordenar = (lista) => [...new Set(lista.filter(Boolean).map(v => String(v).trim()))]
  .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

// Turmas: coleção Turma, turmas dentro dos cursos e turmas gravadas nos alunos
router.get('/turmas', limitar, rota(async (req, res) => {
  const [turmas, cursos, dosAlunos] = await Promise.all([ler('Turma'), ler('Cursos'), User.distinct('turma', { role: 'aluno' })]);
  const nomes = [
    ...turmas.map(t => t.nome || t.codigo),
    ...cursos.flatMap(c => (c.turmas || []).map(t => t.codigo || t.nome)),
    ...dosAlunos
  ];
  res.json({ success: true, turmas: ordenar(nomes).map(nome => ({ nome })) });
}));

router.get('/cursos', limitar, rota(async (req, res) => {
  const [cursos, dosAlunos] = await Promise.all([ler('Cursos'), User.distinct('curso', { role: 'aluno' })]);
  res.json({ success: true, cursos: ordenar([...cursos.map(c => c.nome), ...dosAlunos]) });
}));

router.get('/alunos', limitar, rota(async (req, res) => {
  const { nome = '', turma = '', curso = '' } = req.query;
  if (!turma && String(nome).trim().length < 3) return res.json({ success: true, alunos: [] });
  const filtro = { role: 'aluno', ativo: { $ne: false } };
  if (nome) filtro.nome = new RegExp(escapar(nome), 'i');
  if (turma) filtro.turma = String(turma);
  if (curso) filtro.curso = String(curso);
  const lista = await User.find(filtro).select('nome turma curso').sort({ nome: 1 }).limit(60).lean();
  res.json({ success: true, alunos: lista.map(a => ({ id: a._id, nome: a.nome, turma: a.turma || '', curso: a.curso || '' })) });
}));

// Pede o desafio para assinar a resposta com a passkey do responsável
router.post('/iniciar', limitar, rota(async (req, res) => {
  if (!await recebendoRespostas()) return falha(res, 403, 'A escola não está recebendo respostas no momento.');
  const { alunoId, autorizado } = req.body || {};
  const cpf = soDigitos(req.body?.cpf);
  const nome = String(req.body?.nome || '').trim().slice(0, 150);
  if (!mongoose.Types.ObjectId.isValid(alunoId) || cpf.length !== 11 || !nome || typeof autorizado !== 'boolean') {
    return falha(res, 400, 'Preencha todos os campos.');
  }
  if (!await User.exists({ _id: alunoId, role: 'aluno' })) return falha(res, 404, 'Aluno não encontrado.');

  // Só quem respondeu primeiro pode mudar a resposta (a escola libera excluindo)
  const atual = await CameraConsentimento.findOne({ alunoId }).lean();
  if (atual && atual.responsavelCpfHash !== hashCPF(cpf)) {
    return falha(res, 409, 'Este aluno já tem resposta de outro responsável. Procure a escola.');
  }
  const creds = await PasskeyCredencial.find({ responsavelCpfHash: hashCPF(cpf), ativo: true })
    .select('credentialId transports').lean();
  if (!creds.length) return res.json({ success: true, cadastrar: true });

  const challenge = passkeyCrypto.gerarChallenge();
  pendentes.set(challenge, { alunoId, autorizado, nome, cpfHash: hashCPF(cpf), expira: Date.now() + 5 * 60 * 1000 });
  res.json({
    success: true,
    opcoes: {
      challenge, rpId: rpId(req), userVerification: 'required', timeout: 60000,
      allowCredentials: creds.map(c => ({ id: c.credentialId, transports: c.transports || [] }))
    }
  });
}));

router.post('/responder', limitar, rota(async (req, res) => {
  if (!await recebendoRespostas()) return falha(res, 403, 'A escola não está recebendo respostas no momento.');
  const cred = req.body?.credential;
  const r = cred?.response;
  if (!r) return falha(res, 400, 'Biometria ausente.');
  let cliente;
  try { cliente = JSON.parse(passkeyCrypto.b64urlDecode(r.clientDataJSON).toString('utf8')); } catch (_) { return falha(res, 400, 'Dados inválidos.'); }
  const p = pendentes.get(cliente.challenge);
  pendentes.delete(cliente.challenge);
  if (!p || Date.now() > p.expira) return falha(res, 400, 'Tempo esgotado. Tente novamente.');

  const doc = await PasskeyCredencial.findOne({ credentialId: String(cred.id), responsavelCpfHash: p.cpfHash, ativo: true });
  const ok = doc && cliente.type === 'webauthn.get' && passkeyCrypto.origemAceita(cliente.origin, req)
    && passkeyCrypto.verificarAuthData(r.authenticatorData, rpId(req))
    && passkeyCrypto.verificarAssertion({ publicKeyJwk: doc.publicKeyJwk, clientDataJSON: r.clientDataJSON, authenticatorData: r.authenticatorData, signature: r.signature });
  if (!ok) return falha(res, 401, 'Biometria não confirmada.');

  const agora = new Date();
  await CameraConsentimento.updateOne(
    { alunoId: p.alunoId },
    {
      $set: {
        autorizado: p.autorizado, responsavelNome: p.nome, responsavelCpfHash: p.cpfHash, credentialId: doc.credentialId,
        versaoTermo: VERSAO, respondidoEm: agora, ip: req.ip, revogadoEm: null, revogadoPor: null
      },
      $push: { historico: { autorizado: p.autorizado, em: agora, versaoTermo: VERSAO } }
    },
    { upsert: true }
  );
  doc.ultimoUsoEm = agora;
  await doc.save();
  res.json({ success: true, autorizado: p.autorizado });
}));

// ---------- Receber respostas ----------
const semTemp = (req, res, next) => req.tokenTemp ? falha(res, 401, 'Conclua o login.') : next();

router.get('/aberto', limitar, rota(async (req, res) => {
  res.json({ success: true, aberto: await recebendoRespostas() });
}));
router.get('/config', authenticateToken, semTemp, podeConsultar, rota(async (req, res) => {
  res.json({ success: true, receber: await recebendoRespostas(), provaComFace: await cameraAtiva() });
}));
router.put('/config', authenticateToken, semTemp, podeEditar, rota(async (req, res) => {
  await CameraConfig.updateOne({ chave: 'camera' }, { $set: { receber: req.body?.receber === true, alteradoPor: req.userId } }, { upsert: true });
  res.json({ success: true });
}));

// ---------- Durante a prova ----------
// Sem limite por IP aqui: a escola inteira pode usar o mesmo endereço
async function alunoNaProva(req, res) {
  const { provaId } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(provaId)) { falha(res, 400, 'Prova inválida.'); return null; }
  const u = await User.findById(req.userId).select('role precisaAcessibilidade').lean();
  if (!u || u.role !== 'aluno' || !await cameraAtiva()) { res.json({ success: true, monitorar: false }); return null; }
  return { provaId, alunoId: req.userId, acessibilidade: !!u.precisaAcessibilidade };
}
async function gravar(a, tipo, segundos, continuacao) {
  const Resultado = require('../../models/Resultado');
  if (await Resultado.exists({ provaId: a.provaId, userId: a.alunoId })) return; // já entregue
  const filtro = { provaId: a.provaId, alunoId: a.alunoId, aberta: true };
  const tempo = Math.min(3600, Math.max(0, Number(segundos) || 0));
  // Continuação de um episódio longo: soma no mesmo registro, sem contar de novo
  if (continuacao && await CameraAlerta.findOneAndUpdate(
    { ...filtro, tipo }, { $inc: { segundos: tempo }, $set: { em: new Date() } }, { sort: { em: -1 } })) return;
  if (await CameraAlerta.countDocuments(filtro) >= 200) return;
  await CameraAlerta.create({ ...filtro, tipo, segundos: tempo });
}

router.post('/prova', authenticateToken, semTemp, rota(async (req, res) => {
  const a = await alunoNaProva(req, res);
  if (!a) return;
  const monitorar = await statusCamera(a.alunoId) === 'autorizado';
  if (!monitorar) {
    await CameraAlerta.updateOne({ provaId: a.provaId, alunoId: a.alunoId, tipo: 'sem_camera', aberta: true }, { $setOnInsert: { em: new Date() } }, { upsert: true });
  }
  // O contador da tela começa do que já está gravado nesta tentativa
  const desvios = await CameraAlerta.countDocuments({ provaId: a.provaId, alunoId: a.alunoId, aberta: true, tipo: 'desvio_olhar' });
  res.json({ success: true, monitorar, acessibilidade: a.acessibilidade, desvios });
}));

router.post('/alerta', authenticateToken, semTemp, rota(async (req, res) => {
  const a = await alunoNaProva(req, res);
  if (!a) return;
  if (!CameraAlerta.TIPOS.includes(req.body.tipo) || req.body.tipo === 'sem_camera') return falha(res, 400, 'Tipo inválido.');
  await gravar(a, req.body.tipo, req.body.segundos, req.body.continuacao === true);
  res.json({ success: true });
}));

// Compara as medidas enviadas pelo aparelho com o cadastro (nenhuma imagem é enviada)
router.post('/identidade', authenticateToken, semTemp, rota(async (req, res) => {
  const a = await alunoNaProva(req, res);
  if (!a) return;
  const d = req.body.descriptor;
  if (!Array.isArray(d) || d.length !== 128 || !d.every(Number.isFinite)) return falha(res, 400, 'Dados inválidos.');
  if (await statusCamera(a.alunoId) !== 'autorizado') return res.json({ success: true });
  const face = await FaceID.findOne({ usuarioId: a.alunoId, ativo: { $ne: false }, versaoDescriptor: 2 }).lean();
  const modelos = face ? [face.faceDescriptor, ...(face.faceDescriptors || [])].filter(t => t?.length === 128) : [];
  if (!modelos.length) return res.json({ success: true });
  const menor = Math.min(...modelos.map(t => Math.hypot(...t.map((v, i) => v - d[i]))));
  res.json({ success: true, mesmo: menor <= (Number(process.env.FACE_LIMIAR_PROVA) || 0.6) });
}));

// ---------- Escola ----------
const idValido = (req, res, next) => mongoose.Types.ObjectId.isValid(req.params.id) ? next() : falha(res, 400, 'ID inválido.');
const resumo = (c) => ({
  id: c._id, aluno: c.alunoId?.nome || '(conta removida)', turma: c.alunoId?.turma || '', curso: c.alunoId?.curso || '',
  responsavel: c.responsavelNome, em: c.respondidoEm, revogadoEm: c.revogadoEm,
  situacao: c.revogadoEm ? 'Revogado' : c.autorizado ? 'Autorizado' : 'Não autorizado'
});

router.get('/admin', authenticateToken, podeConsultar, rota(async (req, res) => {
  const lista = await CameraConsentimento.find().sort({ respondidoEm: -1 }).populate('alunoId', 'nome turma curso').lean();
  res.json({ success: true, respostas: lista.map(resumo) });
}));

router.get('/admin/:id', authenticateToken, podeConsultar, idValido, rota(async (req, res) => {
  const c = await CameraConsentimento.findById(req.params.id).populate('alunoId', 'nome turma curso').lean();
  if (!c) return falha(res, 404, 'Resposta não encontrada.');
  res.json({ success: true, resposta: { ...resumo(c), versao: c.versaoTermo, ip: c.ip || '', historico: c.historico || [] } });
}));

async function alterar(req, res, dados) {
  const r = await CameraConsentimento.updateOne({ _id: req.params.id }, { $set: dados });
  if (!r.matchedCount) return falha(res, 404, 'Resposta não encontrada.');
  res.json({ success: true });
}

// Editar: só o nome. A decisão é do responsável e não pode ser trocada pela escola
router.put('/admin/:id', authenticateToken, podeEditar, idValido, rota(async (req, res) => {
  const nome = String(req.body?.responsavel || '').trim().slice(0, 150);
  if (!nome) return falha(res, 400, 'Informe o nome do responsável.');
  await alterar(req, res, { responsavelNome: nome });
}));
router.put('/admin/:id/revogar', authenticateToken, podeEditar, idValido, rota((req, res) =>
  alterar(req, res, { revogadoEm: new Date(), revogadoPor: req.userId })));
router.put('/admin/:id/reativar', authenticateToken, podeEditar, idValido, rota((req, res) =>
  alterar(req, res, { revogadoEm: null, revogadoPor: null })));
router.delete('/admin/:id', authenticateToken, podeEditar, idValido, rota(async (req, res) => {
  await CameraConsentimento.deleteOne({ _id: req.params.id });
  res.json({ success: true });
}));

module.exports = router;