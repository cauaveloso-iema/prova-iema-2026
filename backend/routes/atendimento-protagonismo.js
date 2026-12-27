// backend/routes/atendimento-protagonismo.js
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const anoSvc = require('../services/ano-letivo-service'); // 🆕 ano letivo (configurado pelo admin)
const RegistroAtendimentoProtagonismo = require('../models/RegistroAtendimentoProtagonismo');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido.' });

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).json({ success: false, error: 'Token inválido.' });
    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.userNome = decoded.nome;
    next();
  });
};

const verificarProtagonismo = (req, res, next) => {
  const allowedRoles = ['protagonismo', 'super_admin', 'admin', 'gestao_geral'];
  if (!allowedRoles.includes(req.userRole)) {
    return res.status(403).json({ success: false, error: 'Acesso negado.' });
  }
  next();
};

// ============================================
// 🔒 PRIVACIDADE: super_admin só vê o conteúdo do que ele mesmo registrou
// ============================================
const MASCARA_TEXTO = '🔒 Conteúdo protegido (visível apenas para o profissional responsável)';
const ROLES_MASCARADOS = ['super_admin'];
const CAMPOS_TEXTO = ['motivoPrincipal', 'encaminhamentoRealizado', 'observacoesAdicionais', 'categoriaOutrosDescricao'];
const CAMPOS_ASSINATURA = ['assinaturaDigitalBase64'];

const podeAcessar = (criadorId, req) =>
  !ROLES_MASCARADOS.includes(req.userRole) || String(criadorId || '') === String(req.userId);

// criadorId = ID de quem registrou o atendimento
function mascarar(item, criadorId, req) {
  if (!item || podeAcessar(criadorId, req)) return item;
  const obj = item.toObject ? item.toObject({ getters: true }) : { ...item };
  CAMPOS_TEXTO.forEach(c => { if (obj[c]) obj[c] = MASCARA_TEXTO; });
  CAMPOS_ASSINATURA.forEach(c => { if (obj[c]) obj[c] = null; });
  obj._mascarado = true;
  return obj;
}

// ============================================
// HELPERS DE DATA
// ============================================
function inicioDoDia(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function fimDoDia(d) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
function inicioDaSemana(d) {
  // Segunda-feira como início da semana
  const x = inicioDoDia(d);
  const dia = x.getDay(); // 0=dom, 1=seg...
  const diff = dia === 0 ? 6 : dia - 1;
  x.setDate(x.getDate() - diff);
  return x;
}
function inicioDoMes(d) {
  const x = new Date(d);
  return new Date(x.getFullYear(), x.getMonth(), 1, 0, 0, 0, 0);
}


function getDataHojeBR() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

// ============================================
// 🆕 ANO LETIVO (habilitado pelo admin em Configurações > Ano Letivo)
// req.anoLetivo = null  -> recurso desabilitado: tudo funciona como antes
// ============================================
const CAMPO_DATA_ANO = 'dataAtendimento';
const turmaParaAno = (turma, req) => anoSvc.turmaParaAno(turma, req.anoLetivo, req.anoLetivoConfig);
const turmaOrigemParaAno = (turma, req) => anoSvc.turmaOrigemParaAno(turma, req.anoLetivo, req.anoLetivoConfig);
function exibirTurma(turma, req) {
  const r = turmaParaAno(turma, req);
  return r === null ? `Sem turma em ${req.anoLetivo}` : r;
}
const filtroAnoReq = (req) => anoSvc.filtroAnoLetivo(req.anoLetivo, { campoData: CAMPO_DATA_ANO });
const comAno = (filtro, req) => anoSvc.comAno(filtro, req.anoLetivo, { campoData: CAMPO_DATA_ANO });

// Turmas do ano: as que já tiveram atendimento + as do cadastro (convertidas)
async function listarTurmasDoAno(req) {
  const ano = req.anoLetivo;
  const doAno = await RegistroAtendimentoProtagonismo.distinct('alunoTurma', filtroAnoReq(req));
  // Turmas criadas no sistema (cadastro) convertidas para o ano escolhido, em QUALQUER ano:
  // 2026 mostra as turmas antigas (101, 201...), 2027 as atuais (201, 301...). Quem ainda não existia vira null e sai.
  const turmasUsuarios = await User.distinct('turma', {
    role: 'aluno', ativo: true, turma: { $nin: [null, '', 'Não informada'] }
  });
  const doCadastro = turmasUsuarios.map(t => turmaParaAno(t, req)).filter(Boolean);
  // Ano das turmas do cadastro (ou recurso desligado): só as turmas que existem hoje
  if (!ano || ano === req.anoLetivoConfig.anoBaseTurmas) {
    return [...new Set(doCadastro.filter(t => t !== 'Não informada'))].sort();
  }
  return [...new Set([
    ...doAno.filter(t => t && t !== 'Não informada'),
    ...doCadastro
  ])].sort();
}

// 🆕 Ano letivo diferente do vigente = SOMENTE CONSULTA (não registra novos atendimentos)
function anoSomenteConsulta(req, res) {
  const vigente = Number(req.anoLetivoConfig && req.anoLetivoConfig.anoVigente);
  const selecionado = Number(req.anoLetivo);
  if (req.anoLetivo && vigente && selecionado !== vigente) {
    res.status(403).json({
      success: false,
      error: `O ano letivo ${selecionado} é somente para consulta. Selecione o ano vigente (${vigente}) para registrar atendimentos.`
    });
    return true;
  }
  return false;
}

// Data de referência do dashboard: ano passado => 31/12 daquele ano; ano futuro => 01/01
function dataReferenciaDashboard(req) {
  const ano = req.anoLetivo;
  const hoje = getDataHojeBR();
  const anoAtual = parseInt(hoje.substring(0, 4), 10);
  if (!ano || ano === anoAtual) return hoje;
  return ano < anoAtual ? `${ano}-12-31` : `${ano}-01-01`;
}

// 🆕 Define req.anoLetivo a partir de ?anoLetivo= (só se o admin habilitou o recurso)
router.use(anoSvc.middleware);

// ============================================
// LISTAR TURMAS DISPONÍVEIS (para o select)
// ============================================
router.get('/turmas', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const turmas = await listarTurmasDoAno(req);
    const turmasValidas = (turmas || [])
      .filter(t => t && String(t).trim() !== '')
      .map(t => String(t).trim())
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));

    res.json({ success: true, turmas: turmasValidas });
  } catch (error) {
    console.error('[atendimento-protagonismo/turmas]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// LISTAR CURSOS DISPONÍVEIS (para o select)
// ============================================
// Regex exato, sem diferenciar maiúsculas/minúsculas (Curso.nome é gravado em MAIÚSCULAS)
const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const regexExatoIgnoraCaixa = (str) => new RegExp('^' + escapeRegex(String(str).trim()) + '$', 'i');

router.get('/cursos', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    // 🆕 Fonte principal: coleção de cursos cadastrados (Cursos > ativo)
    let cursos = [];
    try {
      const Curso = mongoose.model('Curso');
      const doBanco = await Curso.find({ ativo: true }).select('nome').lean();
      cursos = doBanco.map(c => c.nome);
    } catch (e) {
      console.warn('[atendimento-protagonismo/cursos] model Curso indisponível:', e.message);
    }
    // Fallback: se não houver cursos cadastrados, usa os que aparecem nos alunos ativos
    if (!cursos.length) {
      cursos = await User.distinct('curso', { role: 'aluno', ativo: true });
    }
    const cursosValidos = (cursos || [])
      .filter(c => c && String(c).trim() !== '')
      .map(c => String(c).trim())
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));

    res.json({ success: true, cursos: cursosValidos });
  } catch (error) {
    console.error('[atendimento-protagonismo/cursos]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR ALUNOS (Para o Autocomplete — legado, mantido)
// ============================================
router.get('/buscar-alunos', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const { termoBusca } = req.query;
    let query = { role: 'aluno', ativo: true };

    if (termoBusca && termoBusca.trim().length >= 3) {
      query.$or = [
        { nome: { $regex: termoBusca.trim(), $options: 'i' } },
        { matricula: { $regex: termoBusca.trim(), $options: 'i' } }
      ];
    }

    const alunos = await User.find(query)
      .select('nome matricula turma curso fotoPerfil')
      .limit(20)
      .sort({ nome: 1 });

    res.json({
      success: true,
      alunos: alunos.map(a => ({ ...(a.toObject ? a.toObject() : a), turma: exibirTurma(a.turma, req) }))
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// BUSCAR ALUNOS POR TURMA / CURSO / TERMO
// ============================================
router.get('/alunos-por-turma', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const { turma, curso, termo } = req.query;

    const query = { role: 'aluno', ativo: true };

    if (turma && String(turma).trim() !== '') {
      // 🆕 a turma escolhida no ano corresponde a outra turma no cadastro (201 em 2027 = 101 em 2026)
      const turmaOrigem = turmaOrigemParaAno(String(turma).trim(), req);
      query.turma = turmaOrigem === null ? '__sem_turma_neste_ano__' : turmaOrigem;
    }
    if (curso && String(curso).trim() !== '') {
      query.curso = regexExatoIgnoraCaixa(curso);
    }
    if (termo && String(termo).trim().length >= 2) {
      const regex = new RegExp(String(termo).trim(), 'i');
      query.$or = [
        { nome: regex },
        { matricula: regex }
      ];
    }

    const alunos = await User.find(query)
      .select('nome matricula turma curso fotoPerfil')
      .sort({ nome: 1 })
      .limit(500)
      .lean();

    res.json({
      success: true,
      alunos: alunos.map(a => ({ ...(a.toObject ? a.toObject() : a), turma: exibirTurma(a.turma, req) }))
    });
  } catch (error) {
    console.error('[atendimento-protagonismo/alunos-por-turma]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// REGISTRAR ATENDIMENTO
// ============================================
router.post('/registrar', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    if (anoSomenteConsulta(req, res)) return; // 🆕 ano letivo somente consulta
    const {
      alunoId, alunoNome, alunoMatricula, alunoTurma, alunoCurso,
      dataAtendimento, categoriaAtendimento, categoriaOutrosDescricao,
      motivoPrincipal, encaminhamentoRealizado, observacoesAdicionais,
      assinaturaDigitalBase64, assinadoPorNome
    } = req.body;

    if (!alunoNome || !dataAtendimento || !categoriaAtendimento || !motivoPrincipal) {
      return res.status(400).json({ success: false, error: 'Preencha os campos obrigatórios.' });
    }

    // Gerar Código (Ex: ATP-20261126-001)
    const dataStr = new Date(dataAtendimento).toISOString().slice(0, 10).replace(/-/g, '');
    const countHoje = await RegistroAtendimentoProtagonismo.countDocuments({
      dataAtendimento: {
        $gte: inicioDoDia(dataAtendimento),
        $lte: fimDoDia(dataAtendimento)
      }
    });
    const codigoProtocolo = `ATP-${dataStr}-${String(countHoje + 1).padStart(3, '0')}`;

    // 🆕 Turma gravada = a do ano letivo selecionado, derivada do cadastro (igual à enfermaria).
    // Evita gravar textos de exibição como "Sem turma em 2027" vindos do frontend.
    let turmaDoAno = alunoTurma || '';
    if (alunoId) {
      const alunoCadastro = await User.findById(alunoId).select('turma').lean().catch(() => null);
      if (alunoCadastro) turmaDoAno = turmaParaAno(alunoCadastro.turma, req) || '';
    }

    const registro = new RegistroAtendimentoProtagonismo({
      codigoProtocolo,
      registradoPor: req.userId,
      registradoPorNome: req.userNome,
      alunoId: alunoId || null,
      alunoNome,
      alunoMatricula: alunoMatricula || '',
      alunoTurma: turmaDoAno,
      alunoCurso: alunoCurso || '',
      anoLetivo: req.anoLetivo || undefined,
      dataAtendimento: new Date(dataAtendimento),
      categoriaAtendimento,
      categoriaOutrosDescricao: categoriaAtendimento === 'outros' ? categoriaOutrosDescricao : '',
      motivoPrincipal,
      encaminhamentoRealizado: encaminhamentoRealizado || '',
      observacoesAdicionais: observacoesAdicionais || '',
      assinaturaDigitalBase64: assinaturaDigitalBase64 || null,
      assinadoPorNome: assinadoPorNome || '',
      assinadoEm: assinaturaDigitalBase64 ? new Date() : null
    });

    await registro.save();

    res.json({ success: true, message: 'Atendimento registrado com sucesso!', registro });
  } catch (error) {
    console.error('Erro ao registrar atendimento:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// LISTAR ATENDIMENTOS
// ============================================
router.get('/listar', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const { paginaAtual = 1, limiteRegistros = 15, termoBusca = '', mesReferencia = '' } = req.query;
    const skip = (parseInt(paginaAtual) - 1) * parseInt(limiteRegistros);

    let query = {};

    if (termoBusca) {
      query.$or = [
        { alunoNome: { $regex: termoBusca, $options: 'i' } },
        { codigoProtocolo: { $regex: termoBusca, $options: 'i' } }
      ];
    }

    if (mesReferencia) {
      const [ano, mesNum] = mesReferencia.split('-');
      const inicio = new Date(parseInt(ano), parseInt(mesNum) - 1, 1);
      const fim = new Date(parseInt(ano), parseInt(mesNum), 0, 23, 59, 59);
      query.dataAtendimento = { $gte: inicio, $lte: fim };
    }

    const totalRegistros = await RegistroAtendimentoProtagonismo.countDocuments(comAno(query, req));
    const registros = await RegistroAtendimentoProtagonismo.find(comAno(query, req))
      .sort({ dataAtendimento: -1, createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limiteRegistros));

    res.json({
      success: true,
      registros: registros.map(r => mascarar(r, r.registradoPor, req)),
      paginacao: {
        paginaAtual: parseInt(paginaAtual),
        limiteRegistros: parseInt(limiteRegistros),
        totalRegistros,
        totalPaginas: Math.ceil(totalRegistros / parseInt(limiteRegistros))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🆕 DASHBOARD — métricas + séries para os gráficos
// ============================================
router.get('/dashboard', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    // 🆕 Ano letivo: em ano passado o "hoje" vira 31/12 daquele ano
    const refStr = dataReferenciaDashboard(req);
    const filtroAno = filtroAnoReq(req);
    const agora = (!req.anoLetivo || refStr === getDataHojeBR()) ? new Date() : new Date(refStr + 'T12:00:00.000-03:00');
    const inicioHoje = inicioDoDia(agora);
    const inicioSemana = inicioDaSemana(agora);
    const inicioMes = inicioDoMes(agora);

    // Totais rápidos em paralelo
    const [totalHoje, totalSemana, totalMes, totalGeral] = await Promise.all([
      RegistroAtendimentoProtagonismo.countDocuments({ ...filtroAno, dataAtendimento: { $gte: inicioHoje, $lte: fimDoDia(agora) } }),
      RegistroAtendimentoProtagonismo.countDocuments({ ...filtroAno, dataAtendimento: { $gte: inicioSemana, $lte: fimDoDia(agora) } }),
      RegistroAtendimentoProtagonismo.countDocuments({ ...filtroAno, dataAtendimento: { $gte: inicioMes, $lte: fimDoDia(agora) } }),
      RegistroAtendimentoProtagonismo.countDocuments(filtroAno)
    ]);

    // Por categoria
    const porCategoriaRaw = await RegistroAtendimentoProtagonismo.aggregate([
      { $match: filtroAno },
      {
        $group: {
          _id: '$categoriaAtendimento',
          total: { $sum: 1 }
        }
      },
      { $sort: { total: -1 } }
    ]);

    // Por mês — últimos 6 meses (incluindo o atual)
    const seisMesesAtras = new Date(agora.getFullYear(), agora.getMonth() - 5, 1);
    const porMesRaw = await RegistroAtendimentoProtagonismo.aggregate([
      { $match: { ...filtroAno, dataAtendimento: { $gte: seisMesesAtras, $lte: fimDoDia(agora) } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m', date: '$dataAtendimento' }
          },
          total: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Por turma
    const porTurmaRaw = await RegistroAtendimentoProtagonismo.aggregate([
      { $match: { ...filtroAno, alunoTurma: { $ne: '', $exists: true } } },
      {
        $group: {
          _id: '$alunoTurma',
          total: { $sum: 1 }
        }
      },
      { $sort: { total: -1 } },
      { $limit: 15 }
    ]);

    // Alunos reincidentes (3+ atendimentos) — prioriza por matrícula; se não tiver, por nome
    const reincidentesRaw = await RegistroAtendimentoProtagonismo.aggregate([
      { $match: { ...filtroAno, alunoNome: { $ne: '', $exists: true } } },
      {
        $group: {
          _id: {
            alunoMatricula: { $ifNull: ['$alunoMatricula', ''] },
            alunoNome: '$alunoNome'
          },
          alunoNome: { $first: '$alunoNome' },
          alunoTurma: { $first: '$alunoTurma' },
          alunoMatricula: { $first: '$alunoMatricula' },
          total: { $sum: 1 }
        }
      },
      { $match: { total: { $gte: 3 } } },
      { $sort: { total: -1 } },
      { $limit: 20 }
    ]);

    res.json({
      success: true,
      dashboard: {
        totalHoje,
        totalSemana,
        totalMes,
        totalGeral,
        porCategoria: porCategoriaRaw.map(c => ({
          _id: c._id || 'outros',
          total: c.total
        })),
        porMes: porMesRaw.map(m => ({
          _id: m._id,
          total: m.total
        })),
        porTurma: porTurmaRaw.map(t => ({
          _id: t._id,
          total: t.total
        })),
        reincidentes: reincidentesRaw.map(r => ({
          alunoNome: r.alunoNome,
          alunoTurma: r.alunoTurma,
          alunoMatricula: r.alunoMatricula,
          total: r.total
        }))
      }
    });
  } catch (error) {
    console.error('[atendimento-protagonismo/dashboard]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🆕 RELATÓRIO — lista filtrada, sem paginação (para exportar)
// ============================================
router.get('/relatorio', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const {
      dataInicio = '',
      dataFim = '',
      categoria = '',
      turma = '',
      curso = '',
      busca = ''
    } = req.query;

    const query = {};

    if (dataInicio || dataFim) {
      query.dataAtendimento = {};
      if (dataInicio) query.dataAtendimento.$gte = inicioDoDia(dataInicio);
      if (dataFim) query.dataAtendimento.$lte = fimDoDia(dataFim);
    }

    if (categoria && String(categoria).trim() !== '') {
      query.categoriaAtendimento = String(categoria).trim();
    }
    if (turma && String(turma).trim() !== '') {
      query.alunoTurma = String(turma).trim();
    }
    if (curso && String(curso).trim() !== '') {
      query.alunoCurso = regexExatoIgnoraCaixa(curso);
    }
    if (busca && String(busca).trim() !== '') {
      const regex = new RegExp(String(busca).trim(), 'i');
      query.$or = [
        { alunoNome: regex },
        { alunoMatricula: regex },
        { codigoProtocolo: regex }
      ];
    }

    // Limite de segurança para não estourar memória em relatórios gigantes
    const LIMITE_SEGURANCA = 5000;

    const registros = await RegistroAtendimentoProtagonismo.find(comAno(query, req))
      .sort({ dataAtendimento: -1, createdAt: -1 })
      .limit(LIMITE_SEGURANCA)
      .lean();

    res.json({
      success: true,
      registros: registros.map(r => mascarar(r, r.registradoPor, req)),
      total: registros.length,
      truncado: registros.length === LIMITE_SEGURANCA
    });
  } catch (error) {
    console.error('[atendimento-protagonismo/relatorio]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🆕 DETALHAR ATENDIMENTO (usado pelo "Verificar" e "Editar")
// ============================================
router.get('/detalhar/:id', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const registro = await RegistroAtendimentoProtagonismo.findById(req.params.id);
    if (!registro) return res.status(404).json({ success: false, error: 'Atendimento não encontrado.' });
    res.json({ success: true, registro: mascarar(registro, registro.registradoPor, req) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🆕 ATUALIZAR ATENDIMENTO (Editar)
// ============================================
router.put('/:id', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const {
      alunoNome, alunoMatricula, alunoTurma, alunoCurso,
      dataAtendimento, categoriaAtendimento, categoriaOutrosDescricao,
      motivoPrincipal, encaminhamentoRealizado, observacoesAdicionais,
      assinaturaDigitalBase64, assinadoPorNome
    } = req.body;

    if (!alunoNome || !dataAtendimento || !categoriaAtendimento || !motivoPrincipal) {
      return res.status(400).json({ success: false, error: 'Preencha os campos obrigatórios.' });
    }

    const registro = await RegistroAtendimentoProtagonismo.findById(req.params.id);
    if (!registro) return res.status(404).json({ success: false, error: 'Atendimento não encontrado.' });

    if (!podeAcessar(registro.registradoPor, req)) {
      return res.status(403).json({ success: false, error: 'Você não pode editar atendimentos registrados por outros profissionais.' });
    }

    registro.alunoNome = alunoNome;
    registro.alunoMatricula = alunoMatricula || '';
    registro.alunoTurma = alunoTurma || '';
    registro.alunoCurso = alunoCurso || '';
    registro.dataAtendimento = new Date(dataAtendimento);
    registro.categoriaAtendimento = categoriaAtendimento;
    registro.categoriaOutrosDescricao = categoriaAtendimento === 'outros' ? (categoriaOutrosDescricao || '') : '';
    registro.motivoPrincipal = motivoPrincipal;
    registro.encaminhamentoRealizado = encaminhamentoRealizado || '';
    registro.observacoesAdicionais = observacoesAdicionais || '';

    // Assinatura: só atualiza se vier uma nova; se vier null, mantém a existente
    if (assinaturaDigitalBase64) {
      registro.assinaturaDigitalBase64 = assinaturaDigitalBase64;
      registro.assinadoPorNome = assinadoPorNome || registro.assinadoPorNome || 'Aluno';
      registro.assinadoEm = new Date();
    }

    registro.atualizadoEm = new Date();
    registro.atualizadoPor = req.userId;
    registro.atualizadoPorNome = req.userNome;

    await registro.save();

    res.json({ success: true, message: 'Atendimento atualizado com sucesso!', registro });
  } catch (error) {
    console.error('Erro ao atualizar atendimento:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// 🆕 EXCLUIR ATENDIMENTO
// ============================================
router.delete('/:id', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const registro = await RegistroAtendimentoProtagonismo.findById(req.params.id);
    if (!registro) return res.status(404).json({ success: false, error: 'Atendimento não encontrado.' });
    if (!podeAcessar(registro.registradoPor, req)) {
      return res.status(403).json({ success: false, error: 'Você não pode excluir atendimentos registrados por outros profissionais.' });
    }
    await registro.deleteOne();
    res.json({ success: true, message: 'Atendimento excluído com sucesso!' });
  } catch (error) {
    console.error('Erro ao excluir atendimento:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// DETALHAR ATENDIMENTO (legado — mantido para compatibilidade)
// ⚠️ Deve ser a ÚLTIMA rota GET /:id para não capturar as demais
// ============================================
router.get('/:id', authenticateToken, verificarProtagonismo, async (req, res) => {
  try {
    const registro = await RegistroAtendimentoProtagonismo.findById(req.params.id);
    if (!registro) return res.status(404).json({ success: false, error: 'Atendimento não encontrado.' });
    res.json({ success: true, registro: mascarar(registro, registro.registradoPor, req) });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;