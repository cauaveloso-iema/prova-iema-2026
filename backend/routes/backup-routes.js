// ============================================================================
// ROTAS DE BACKUP - EducaPleno
// Arquivo: routes/backup-routes.js
// ============================================================================
// Montado em routes/admin.js:
//     router.post('/backups/cron', backupRoutes.rotaCron);
//     router.use('/backups', authenticateTokenLocal, backupRoutes.rotasAutenticadas);
//
// Permissões:
//   admin + super_admin ........ listar, status, criar backup, acompanhar tarefa,
//                                validar, enviar cópia externa
//   somente super_admin ........ restaurar, baixar, excluir, recuperar registros,
//                                lixeira (dados sensíveis / ações destrutivas)
//   Tokens temporários de 2FA nunca são aceitos aqui.
// ============================================================================

'use strict';

const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const fs = require('fs');
const svc = require('../services/backup-service');

let logger;
try {
  logger = require('../utils/logger');
} catch (_) {
  logger = console;
}

const router = express.Router();

// o backup contém os dados de todas as escolas
const ROLES_OPERACAO = ['super_admin'];
const ROLES_CRITICO = ['super_admin'];
const PALAVRA_CONFIRMACAO = 'RESTAURAR';

const exigir = (roles) => (req, res, next) => {
  if (req.tokenTemp) {
    return res.status(403).json({ success: false, error: 'Conclua a verificação em duas etapas para usar esta função.' });
  }
  if (!roles.includes(req.userRole)) {
    return res.status(403).json({
      success: false,
      error: roles.length === 1
        ? 'Acesso negado. Apenas o Super Administrador pode executar esta ação.'
        : 'Acesso negado.'
    });
  }
  next();
};

const rota = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) logger.error(`❌ [Backup] ${req.method} ${req.originalUrl}: ${e.message}`);
    if (!res.headersSent) res.status(status).json({ success: false, error: e.message });
  }
};

const quemEsta = (req) => ({ id: req.userId, nome: req.userNome, role: req.userRole });

const OP = exigir(ROLES_OPERACAO);
const CRITICO = exigir(ROLES_CRITICO);

// tokens de confirmação de uso único
const tokensUsados = new Map(); // jti -> expira (ms)
function limparTokensUsados() {
  const agora = Date.now();
  for (const [k, exp] of tokensUsados) if (exp < agora) tokensUsados.delete(k);
}

// ----------------------------------------------------------------------------
// LISTAR / STATUS / TAREFAS
// ----------------------------------------------------------------------------
router.get('/', OP, rota(async (req, res) => {
  res.json({ success: true, backups: await svc.listarBackups() });
}));

router.get('/status', OP, rota(async (req, res) => {
  res.json({ success: true, status: await svc.obterStatus() });
}));

router.get('/job/:id', OP, rota(async (req, res) => {
  res.json({ success: true, job: svc.statusJob(req.params.id) });
}));

// ----------------------------------------------------------------------------
// CRIAR / VALIDAR / COPIA EXTERNA
// ----------------------------------------------------------------------------
router.post('/criar', OP, rota(async (req, res) => {
  const job = svc.executarJob('criar', req.userId, (atualizar) =>
    svc.criarBackup({ tipo: 'manual', usuario: req.userId, atualizar })
  );
  logger.info(`📦 [Backup] Backup manual iniciado por ${req.userId}`);
  res.status(202).json({ success: true, jobId: job.id });
}));

router.post('/validar/:arquivo', OP, rota(async (req, res) => {
  // Roda em segundo plano: um arquivo grande estourava o tempo da requisição (502)
  const job = svc.executarJob('validar', req.userId, (atualizar) => {
    atualizar({ fase: 'verificando', mensagem: 'Lendo o arquivo de backup' });
    return svc.validarBackup(req.params.arquivo);
  });
  res.status(202).json({ success: true, jobId: job.id });
}));

router.post('/enviar-offsite/:arquivo', OP, rota(async (req, res) => {
  if (!svc.offsiteConfigurado()) {
    return res.status(400).json({ success: false, error: 'Armazenamento externo não configurado (BACKUP_S3_*).' });
  }
  const offsite = await svc.enviarOffsiteManual(req.params.arquivo);
  res.json({ success: true, offsite });
}));

// ----------------------------------------------------------------------------
// RESTAURAR (2 etapas: prévia + confirmação digitada)
// ----------------------------------------------------------------------------
router.post('/restaurar/:arquivo', CRITICO, rota(async (req, res) => {
  const { arquivo } = req.params;
  const colecoes = Array.isArray(req.body && req.body.colecoes) ? req.body.colecoes.map(String) : null;

  const v = await svc.validarBackup(arquivo);
  if (!v.ok) return res.status(422).json({ success: false, error: `Backup inválido: ${v.erro}` });
  if (v.legado) return res.status(422).json({ success: false, error: v.aviso });

  if (colecoes) {
    for (const c of colecoes) {
      if (!v.colecoes[c]) return res.status(400).json({ success: false, error: `A coleção "${c}" não existe neste backup.` });
    }
  }

  const confirmToken = jwt.sign(
    { purpose: 'backup-restore', backup: arquivo, colecoes, uid: String(req.userId), jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );

  res.json({
    success: true,
    message: 'Backup validado. Confirme digitando a palavra de segurança para restaurar.',
    palavraConfirmacao: PALAVRA_CONFIRMACAO,
    preview: {
      arquivo,
      criadoEm: v.meta ? v.meta.criadoEm : null,
      checksum: v.checksum,
      totalDocumentos: v.totalDocumentos,
      colecoes: Object.entries(v.colecoes).map(([nome, i]) => ({ nome, documentos: i.documentos })),
      selecionadas: colecoes,
      snapshotAutomatico: true
    },
    confirmToken
  });
}));

router.post('/confirmar-restauracao', CRITICO, rota(async (req, res) => {
  const { token, confirmacao } = req.body || {};
  if (confirmacao !== PALAVRA_CONFIRMACAO) {
    return res.status(400).json({ success: false, error: `Digite ${PALAVRA_CONFIRMACAO} para confirmar.` });
  }

  let decoded;
  try {
    decoded = jwt.verify(String(token || ''), process.env.JWT_SECRET);
  } catch (_) {
    return res.status(400).json({ success: false, error: 'Confirmação expirada ou inválida. Reinicie a restauração.' });
  }
  if (decoded.purpose !== 'backup-restore') {
    return res.status(400).json({ success: false, error: 'Token inválido.' });
  }
  if (decoded.uid !== String(req.userId)) {
    return res.status(403).json({ success: false, error: 'Esta confirmação foi gerada por outro usuário.' });
  }

  limparTokensUsados();
  if (tokensUsados.has(decoded.jti)) {
    return res.status(409).json({ success: false, error: 'Esta confirmação já foi utilizada.' });
  }

  const job = svc.executarJob('restaurar', req.userId, (atualizar) =>
    svc.restaurarBackup({ nome: decoded.backup, colecoes: decoded.colecoes, usuario: req.userId, atualizar })
  );
  tokensUsados.set(decoded.jti, Date.now() + 15 * 60 * 1000);

  logger.warn(`♻️ [Backup] RESTAURAÇÃO de ${decoded.backup} iniciada por ${req.userId}` +
    (decoded.colecoes ? ` (coleções: ${decoded.colecoes.join(', ')})` : ' (todas as coleções)'));
  res.status(202).json({ success: true, jobId: job.id });
}));

// ----------------------------------------------------------------------------
// RECUPERAR UM REGISTRO ESPECÍFICO DE UM BACKUP
// ----------------------------------------------------------------------------
router.get('/registros/:arquivo', CRITICO, rota(async (req, res) => {
  const { arquivo } = req.params;
  const { colecao, busca, limite } = req.query;
  if (!colecao) {
    return res.json({ success: true, colecoes: await svc.listarColecoesDoBackup(arquivo) });
  }
  const registros = await svc.buscarRegistrosNoBackup({ nome: arquivo, colecao: String(colecao), busca, limite });
  res.json({ success: true, registros });
}));

router.post('/restaurar-registro', CRITICO, rota(async (req, res) => {
  const { arquivo, colecao, id } = req.body || {};
  const r = await svc.restaurarRegistro({ nome: String(arquivo || ''), colecao: String(colecao || ''), id: String(id || ''), usuario: quemEsta(req) });
  res.json({ success: true, ...r });
}));

// ----------------------------------------------------------------------------
// DOWNLOAD / EXCLUIR
// ----------------------------------------------------------------------------
router.get('/download/:arquivo', CRITICO, rota(async (req, res) => {
  const { arquivo } = req.params;
  const p = await svc.garantirLocal(arquivo); // baixa da nuvem se preciso
  const st = await fs.promises.stat(p);

  logger.info(`📥 [Backup] Download de ${arquivo} por ${req.userId}`);
  res.setHeader('Content-Type', arquivo.endsWith('.enc') ? 'application/octet-stream' : 'application/gzip');
  res.setHeader('Content-Disposition', `attachment; filename="${arquivo}"`);
  res.setHeader('Content-Length', st.size);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

  const rs = fs.createReadStream(p);
  rs.on('error', (e) => {
    logger.error(`❌ [Backup] Erro ao enviar ${arquivo}: ${e.message}`);
    if (!res.headersSent) res.status(500).json({ success: false, error: 'Erro ao enviar arquivo' });
    else res.destroy(e);
  });
  req.on('close', () => rs.destroy());
  rs.pipe(res);
}));

router.delete('/excluir/:arquivo', CRITICO, rota(async (req, res) => {
  await svc.excluirBackup(req.params.arquivo);
  logger.warn(`🗑️ [Backup] ${req.params.arquivo} excluído por ${req.userId}`);
  res.json({ success: true, message: 'Backup excluído com sucesso!' });
}));

// ----------------------------------------------------------------------------
// LIXEIRA
// Cada EXCLUSÃO vira um "lote" (quem apagou, quando, quantos registros, de qual
// coleção). Dá para restaurar o lote inteiro (inclusive uma coleção toda) ou 1 item.
// ----------------------------------------------------------------------------
router.get('/lixeira', CRITICO, rota(async (req, res) => {
  const { colecao, busca, limite, pagina } = req.query;
  res.json({ success: true, ...(await svc.listarLixeira({ colecao, busca, limite, pagina })) });
}));

router.get('/lixeira/lote/:loteId', CRITICO, rota(async (req, res) => {
  const { limite, pagina } = req.query;
  res.json({ success: true, ...(await svc.listarItensDoLote(req.params.loteId, { limite, pagina })) });
}));

router.post('/lixeira/lote/:loteId/restaurar', CRITICO, rota(async (req, res) => {
  const r = await svc.restaurarLote(req.params.loteId, quemEsta(req));
  res.json({ success: true, ...r });
}));

router.delete('/lixeira/lote/:loteId', CRITICO, rota(async (req, res) => {
  await svc.excluirLoteDaLixeira(req.params.loteId);
  logger.warn(`🗑️ [Lixeira] Lote ${req.params.loteId} excluído definitivamente por ${req.userId}`);
  res.json({ success: true });
}));

// ---------- em massa (selecionados / esvaziar lixeira) ----------
const MAX_LOTES_POR_CHAMADA = 100;

// Executa a ação lote a lote; a falha de um não interrompe os demais.
async function paraCadaLote(req, res, acao) {
  const lotes = req.body && req.body.lotes;
  if (!Array.isArray(lotes) || !lotes.length || lotes.length > MAX_LOTES_POR_CHAMADA ||
      !lotes.every((l) => typeof l === 'string' && l)) {
    return res.status(400).json({ success: false, error: `Envie de 1 a ${MAX_LOTES_POR_CHAMADA} lotes.` });
  }
  const resultado = { feitos: 0, falhas: 0, erro: '' };
  for (const loteId of new Set(lotes)) {
    try {
      await acao(loteId, resultado);
      resultado.feitos++;
    } catch (e) {
      resultado.falhas++;
      resultado.erro = e.message;
      logger.error(`❌ [Lixeira] Lote ${loteId}: ${e.message}`);
    }
  }
  res.json({ success: true, ...resultado });
}

router.post('/lixeira/excluir-lotes', CRITICO, rota(async (req, res) => {
  await paraCadaLote(req, res, async (loteId) => {
    try {
      await svc.excluirLoteDaLixeira(loteId);
    } catch (e) {
      if (e.status !== 404) throw e; // 404 = já não está na lixeira
    }
    logger.warn(`🗑️ [Lixeira] Lote ${loteId} excluído definitivamente por ${req.userId}`);
  });
}));

router.post('/lixeira/restaurar-lotes', CRITICO, rota(async (req, res) => {
  const soma = { restaurados: 0, jaExistiam: 0 };
  await paraCadaLote(req, res, async (loteId, resultado) => {
    const r = await svc.restaurarLote(loteId, quemEsta(req));
    soma.restaurados += Number(r.restaurados) || 0;
    soma.jaExistiam += Number(r.jaExistiam) || 0;
    Object.assign(resultado, soma);
  });
}));

router.post('/lixeira/:id/restaurar', CRITICO, rota(async (req, res) => {
  const sobrescrever = !!(req.body && req.body.sobrescrever);
  const r = await svc.restaurarDaLixeira(req.params.id, quemEsta(req), { sobrescrever });
  res.json({ success: true, ...r });
}));

router.delete('/lixeira/:id', CRITICO, rota(async (req, res) => {
  await svc.excluirDaLixeira(req.params.id);
  res.json({ success: true });
}));

// ----------------------------------------------------------------------------
// GATILHO EXTERNO (sem JWT; protegido por token secreto em header)
// Útil em hospedagem que "dorme" (ex.: Render grátis): um serviço de cron
// externo chama esta rota todo dia e o servidor acorda e roda o backup.
//   POST /api/admin/backups/cron      Header:  x-backup-token: <BACKUP_CRON_TOKEN>
// ----------------------------------------------------------------------------
const rotaCron = rota(async (req, res) => {
  const esperado = process.env.BACKUP_CRON_TOKEN;
  if (!esperado || esperado.length < 16) {
    return res.status(404).json({ success: false, error: 'Rota não encontrada' });
  }
  const recebido = String(req.headers['x-backup-token'] || '');
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ success: false, error: 'Token inválido' });
  }
  const r = await svc.verificarAgendamento();
  res.json({ success: true, ...r });
});

module.exports = { rotasAutenticadas: router, rotaCron };