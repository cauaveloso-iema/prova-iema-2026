// ============================================================================
// chatbot-tools.js — Ferramentas de consulta do chatbot (somente leitura)
// ============================================================================
// Como funciona:
//   1. A IA recebe a lista de ferramentas do PAPEL do usuário (vindo do JWT).
//   2. Se a pergunta é sobre dados reais ("tenho prova pendente?"), a IA chama
//      a ferramenta; o backend consulta o banco e devolve o resultado.
//   3. A IA escreve a resposta final com base nesse resultado.
//
// Regras de segurança (não quebrar):
//   • O userId vem SEMPRE do JWT (auth.userId). Nenhuma ferramenta aceita
//     userId/alunoId/professorId como argumento — a IA não escolhe de quem
//     são os dados.
//   • O conjunto de ferramentas é decidido pelo papel do JWT, nunca pela rota
//     ou pelo "perfil" enviado pelo frontend (que o usuário pode forjar).
//   • Somente leitura. Listas com limite. Retorno enxuto (nada de gabarito,
//     respostas, e-mail, CPF, etc.).
//
// Para adicionar um perfil novo: crie as ferramentas e registre em REGISTRO
// (no final do arquivo) com a chave igual ao papel (user.role) normalizado.
// ============================================================================

// ---------------------------------------------------------------------------
// ⚠️ AJUSTAR: nomes de campos que NÃO aparecem no server.js
// (confira em models/Prova.js e models/Turma.js)
// ---------------------------------------------------------------------------
const CAMPOS = {
  // Prova.js: o dono da prova é `userId` (confirmado no model)
  provaProfessor: 'userId',
  // Turma.js ainda não foi enviado. Se esse campo NÃO existir no schema da Turma, é
  // ignorado (as turmas do professor passam a vir só das provas que ele criou).
  turmaProfessor: 'professorId'
};

const STATUS_ENTREGUE = ['finalizada', 'corrigida', 'aguardando_correcao'];
const FUSO = 'America/Sao_Paulo';

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------
function normalizar(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

function limitar(n, padrao, max) {
  const v = parseInt(n, 10);
  if (!Number.isFinite(v) || v < 1) return padrao;
  return Math.min(v, max);
}

// Texto vindo do banco pode conter qualquer coisa: corta e tira quebras de linha
function txt(v, max = 120) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function fmtData(d) {
  if (!d) return null;
  const dt = new Date(d);
  if (isNaN(dt)) return null;
  return dt.toLocaleString('pt-BR', {
    timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

// aceita ObjectId OU documento populado (o hook de Turma popula `alunos`)
const ids = (lista) => [...new Set(lista.filter(Boolean).map(x => String(x && x._id ? x._id : x)))];

function nomeCurto(nome) {
  const p = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return 'Aluno';
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return p.length === 1 ? cap(p[0]) : `${cap(p[0])} ${p[p.length - 1].charAt(0).toUpperCase()}.`;
}

// ---------------------------------------------------------------------------
// Fábrica (recebe getModel para facilitar testes)
// ---------------------------------------------------------------------------
function criarFerramentas(getModel) {
  // 🔒 Wrapper "fail-closed": antes de qualquer consulta, confere se TODOS os campos
  // do filtro existem no schema. Motivo: com `strictQuery` ligado (padrão do Mongoose 6),
  // um campo inexistente é REMOVIDO do filtro em silêncio e a consulta vira `{}`,
  // devolvendo dados de todo mundo. Aqui, campo inexistente = erro (e nada vaza).
  function protegido(model) {
    const campoExiste = (k) => {
      if (!model.schema) return false;
      if (model.schema.path(k)) return true;
      // subcampos de arrays de subdocumentos (ex.: 'professores.professorId')
      return typeof model.schema.pathType === 'function' && model.schema.pathType(k) === 'real';
    };
    const checar = (filtro) => {
      for (const k of Object.keys(filtro || {})) {
        if (k.startsWith('$')) { [].concat(filtro[k] || []).forEach(f => f && typeof f === 'object' && checar(f)); continue; }
        if (!campoExiste(k)) throw new Error(`campo "${k}" não existe no schema de ${model.modelName || 'model'}`);
      }
    };
    // Turma.js tem um hook que POPULA professorId e alunos (nome, e-mail, matrícula,
    // dados de acessibilidade) em TODA consulta. Aqui desligamos: queremos só os ids.
    const semAuto = (q) => (model.modelName === 'Turma' ? q.setOptions({ skipAutopopulate: true }) : q);
    return {
      find: (f = {}, ...r) => { checar(f); return semAuto(model.find(f, ...r)); },
      findOne: (f = {}, ...r) => { checar(f); return semAuto(model.findOne(f, ...r)); },
      countDocuments: (f = {}) => { checar(f); return model.countDocuments(f); },
      findById: (id) => semAuto(model.findById(id)),
      temCampo: (k) => campoExiste(k),
      // rótulos amigáveis dos statics do model (ex.: getMotivoLabel)
      rotulo: (fn, valor) => (typeof model[fn] === 'function' ? model[fn](valor) : valor),
      // reutiliza a regra do próprio model (ex.: RodizioRefeicao.turmaPodeAlmocarHoje)
      estatico: (fn, ...args) => model[fn](...args)
    };
  }
  const M = (nome) => protegido(getModel(nome));

  // ===== Helpers de domínio =====

  async function turmasDoAluno(userId) {
    const [user, turmas] = await Promise.all([
      M('User').findById(userId).select('turmaId').lean(),
      M('Turma').find({ alunos: userId }).select('nome').lean()
    ]);
    const lista = [...turmas];
    if (user && user.turmaId && !lista.some(t => String(t._id) === String(user.turmaId))) {
      const extra = await M('Turma').findById(user.turmaId).select('nome').lean();
      if (extra) lista.push(extra);
    }
    return lista;
  }

  // Turmas do professor = Turma.professorId + User.turmas + turmas das provas que ele criou
  async function turmasDoProfessor(userId) {
    const Turma = M('Turma');
    const [diretas, user, provas] = await Promise.all([
      CAMPOS.turmaProfessor && Turma.temCampo(CAMPOS.turmaProfessor)
        ? Turma.find({ [CAMPOS.turmaProfessor]: userId }).select('nome alunos ativa').lean()
        : [],
      M('User').findById(userId).select('turmas').lean(),
      M('Prova').find({ [CAMPOS.provaProfessor]: userId }).select('turmaId').limit(300).lean()
    ]);
    const conhecidas = new Set(diretas.map(t => String(t._id)));
    const extrasIds = ids([...((user && user.turmas) || []), ...provas.map(p => p.turmaId)]).filter(id => !conhecidas.has(id));
    const extras = extrasIds.length
      ? await Turma.find({ _id: { $in: extrasIds } }).select('nome alunos ativa').lean()
      : [];
    return [...diretas, ...extras].filter(t => t.ativa !== false);
  }

  async function provasDoProfessor(userId) {
    return M('Prova').find({ [CAMPOS.provaProfessor]: userId })
      .select('titulo turmaId status publicada dataLimite horarioInicio')
      .sort({ dataLimite: -1 }).limit(200).lean();
  }

  function situacaoProva(p, agora) {
    if (!p.publicada) return 'rascunho (não publicada)';
    if (p.status === 'concluida') return 'encerrada';
    if (p.status === 'ativa') return (!p.dataLimite || new Date(p.dataLimite) >= agora) ? 'ativa' : 'encerrada';
    return txt(p.status, 30) || 'encerrada';
  }

  // O sistema guarda a entrega em DOIS models quase iguais: Resultado (userId) e
  // ProvaRealizada (alunoId, com `sincronizadoEm`). Aqui eles são reunidos por aluno:
  //   • Resultado só existe depois da entrega (nota é obrigatória) → entregue, exceto 'cancelada'
  //   • ProvaRealizada: 'finalizada/corrigida/aguardando_correcao' = entregue; 'em_andamento'
  //   • 'cancelada' (violação/prazo) = prova anulada: não conta como pendente
  // Retorna Map `${provaId}|${alunoId}` -> estado
  async function estadoDosAlunos(provaFiltro, alunoId = null) {
    const fr = { provaId: provaFiltro }, fp = { provaId: provaFiltro };
    if (alunoId) { fr.userId = alunoId; fp.alunoId = alunoId; }
    const [res, prs] = await Promise.all([
      M('Resultado').find(fr).select('provaId userId status nota temDiscursivas').limit(5000).lean(),
      M('ProvaRealizada').find(fp).select('provaId alunoId status nota').limit(5000).lean()
    ]);
    const mapa = new Map();
    const get = (p, a) => {
      const k = `${p}|${a}`;
      if (!mapa.has(k)) mapa.set(k, { provaId: String(p), alunoId: String(a), entregue: false, anulada: false, andamento: false, aguardandoCorrecao: false, nota: null });
      return mapa.get(k);
    };
    for (const r of prs) {
      const e = get(r.provaId, r.alunoId);
      if (STATUS_ENTREGUE.includes(r.status)) {
        e.entregue = true;
        if (r.status === 'aguardando_correcao') e.aguardandoCorrecao = true;
        if (r.status === 'corrigida' && typeof r.nota === 'number') e.nota = r.nota;
      } else if (r.status === 'em_andamento') e.andamento = true;
      else if (r.status === 'cancelada') e.anulada = true;
    }
    for (const r of res) {
      const e = get(r.provaId, r.userId);
      if (r.status === 'cancelada') { if (!e.entregue) e.anulada = true; continue; }
      e.entregue = true; e.anulada = false;
      if (r.status === 'aguardando_correcao') e.aguardandoCorrecao = true;
      // nota só entra na média se já estiver definitiva (corrigida ou prova sem discursiva)
      else if ((r.status === 'corrigida' || !r.temDiscursivas) && typeof r.nota === 'number') e.nota = r.nota;
    }
    return mapa;
  }

  // O aluno só pode saber a nota se ela foi LIBERADA (nota automática ou manual).
  function notaVisivel(r) {
    if (r.status === 'cancelada') return { nota: null, situacao: 'prova anulada' };
    if (r.status === 'aguardando_correcao') return { nota: null, situacao: 'aguardando correção do professor' };
    if (r.notaManual != null) {
      return r.notaManualLiberada === true
        ? { nota: r.notaManual, situacao: 'nota liberada' }
        : { nota: null, situacao: 'aguardando liberação da nota' };
    }
    if (r.notaLiberada === true && typeof r.nota === 'number') return { nota: r.nota, situacao: 'nota liberada' };
    return { nota: null, situacao: 'aguardando liberação da nota' };
  }

  // =========================================================================
  // FERRAMENTAS DO ALUNO
  // =========================================================================
  const aluno = [
    {
      nome: 'minhas_provas_pendentes',
      descricao: 'Lista as provas publicadas e ainda abertas para o aluno logado que ele ainda NÃO entregou, com prazo. Use para "tenho prova pendente?", "o que tenho pra fazer?", "qual o prazo da prova?".',
      parametros: { type: 'object', properties: {}, additionalProperties: false },
      async executar(_args, auth) {
        const agora = new Date();
        const meuId = String(auth.userId);
        const turmas = await turmasDoAluno(auth.userId);
        const turmaIds = turmas.map(t => t._id);
        const alvo = [{ alunosAtribuidos: auth.userId }];
        if (turmaIds.length) alvo.push({ turmaId: { $in: turmaIds } });

        // NÃO carrega `questoes` (contém o gabarito): usa quantidadeQuestoes.
        // dataLimite é opcional no model: prova sem prazo continua aberta.
        const provas = await M('Prova').find({
          publicada: true, status: 'ativa',
          $and: [{ $or: alvo }, { $or: [{ dataLimite: { $gte: agora } }, { dataLimite: null }] }]
        }).select('titulo disciplina dataLimite horarioInicio horarioTermino quantidadeQuestoes turmaId alunosAtribuidos')
          .sort({ dataLimite: 1 }).limit(40).lean();

        // Prova atribuída a alunos específicos vale SÓ para eles; sem atribuição vale para a turma.
        const minhas = provas.filter(p => {
          const atribuidos = ids(p.alunosAtribuidos || []);
          return atribuidos.length
            ? atribuidos.includes(meuId)
            : turmaIds.some(t => String(t) === String(p.turmaId));
        });

        if (!minhas.length && !turmas.length) return { aviso: 'O aluno não está vinculado a nenhuma turma.', pendentes: [] };

        const estados = minhas.length ? await estadoDosAlunos({ $in: minhas.map(p => p._id) }, auth.userId) : new Map();
        const nomeTurma = new Map(turmas.map(t => [String(t._id), t.nome]));

        const pendentes = minhas
          .filter(p => { const e = estados.get(`${p._id}|${meuId}`); return !(e && (e.entregue || e.anulada)); })
          .map(p => {
            const e = estados.get(`${p._id}|${meuId}`);
            return {
              titulo: txt(p.titulo),
              disciplina: txt(p.disciplina, 60) || null,
              turma: txt(nomeTurma.get(String(p.turmaId)), 60) || null,
              prazoFinal: fmtData(p.dataLimite) || 'sem prazo definido',
              horario: p.horarioInicio ? `${p.horarioInicio}${p.horarioTermino ? ' às ' + p.horarioTermino : ''}` : null,
              questoes: p.quantidadeQuestoes || null,
              situacao: e && e.andamento ? 'em andamento (já iniciada)' : 'não iniciada'
            };
          });

        return { total: pendentes.length, pendentes };
      }
    },
    {
      nome: 'minhas_notas',
      descricao: 'Mostra os resultados recentes do aluno logado. Só traz a nota das provas cuja nota já foi LIBERADA; as demais aparecem como "aguardando". Use para "qual minha nota?", "já saiu o resultado?".',
      parametros: {
        type: 'object',
        properties: { limite: { type: 'integer', description: 'Quantas provas mostrar (1 a 10). Padrão 5.' } },
        additionalProperties: false
      },
      async executar(args, auth) {
        const limite = limitar(args.limite, 5, 10);
        const [res, prs] = await Promise.all([
          M('Resultado').find({ userId: auth.userId })
            .select('provaId status nota notaLiberada notaManual notaManualLiberada dataEntrega').sort({ dataEntrega: -1 }).limit(20).lean(),
          M('ProvaRealizada').find({ alunoId: auth.userId, status: { $in: STATUS_ENTREGUE } })
            .select('provaId status nota notaLiberada notaManual notaManualLiberada dataRealizacao').sort({ dataRealizacao: -1 }).limit(20).lean()
        ]);
        // junta por prova; Resultado (fonte da nota) tem prioridade sobre ProvaRealizada
        const porProva = new Map();
        for (const r of prs) porProva.set(String(r.provaId), { ...r, quando: r.dataRealizacao });
        for (const r of res) porProva.set(String(r.provaId), { ...r, quando: r.dataEntrega });
        const lista = [...porProva.values()].sort((a, b) => new Date(b.quando || 0) - new Date(a.quando || 0)).slice(0, limite);

        const provas = lista.length
          ? await M('Prova').find({ _id: { $in: lista.map(r => r.provaId) } }).select('titulo').lean()
          : [];
        const titulo = new Map(provas.map(p => [String(p._id), p.titulo]));

        return {
          total: lista.length,
          resultados: lista.map(r => {
            const v = notaVisivel(r);
            return { prova: txt(titulo.get(String(r.provaId))) || 'Prova', entregueEm: fmtData(r.quando), nota: v.nota, situacao: v.situacao };
          })
        };
      }
    },
    {
      nome: 'minha_turma',
      descricao: 'Informa a(s) turma(s) em que o aluno logado está matriculado.',
      parametros: { type: 'object', properties: {}, additionalProperties: false },
      async executar(_args, auth) {
        const turmas = await turmasDoAluno(auth.userId);
        return { turmas: turmas.map(t => txt(t.nome, 60)) };
      }
    }
  ];

  // =========================================================================
  // FERRAMENTAS DO PROFESSOR (sempre limitadas ao que é DELE)
  // =========================================================================
  const professor = [
    {
      nome: 'minhas_turmas',
      descricao: 'Lista as turmas do professor logado, com quantidade de alunos e de provas ativas. Use para "quais são minhas turmas?", "quantos alunos tenho na turma X?".',
      parametros: { type: 'object', properties: {}, additionalProperties: false },
      async executar(_args, auth) {
        const agora = new Date();
        const [turmas, provas] = await Promise.all([turmasDoProfessor(auth.userId), provasDoProfessor(auth.userId)]);
        return {
          total: turmas.length,
          turmas: turmas.slice(0, 40).map(t => ({
            nome: txt(t.nome, 60),
            alunos: Array.isArray(t.alunos) ? t.alunos.length : null,
            provasAtivas: provas.filter(p => String(p.turmaId) === String(t._id) && situacaoProva(p, agora) === 'ativa').length
          }))
        };
      }
    },
    {
      nome: 'minhas_provas',
      descricao: 'Lista as provas criadas pelo professor logado, com turma, prazo e quantos alunos já entregaram. Use para "quais provas estão ativas?", "minhas provas da turma X", "provas encerradas".',
      parametros: {
        type: 'object',
        properties: {
          filtro: { type: 'string', enum: ['ativas', 'encerradas', 'rascunhos', 'todas'], description: 'Padrão: ativas.' },
          turma: { type: 'string', description: 'Parte do nome da turma (opcional).' },
          limite: { type: 'integer', description: '1 a 15. Padrão 8.' }
        },
        additionalProperties: false
      },
      async executar(args, auth) {
        const agora = new Date();
        const filtro = ['ativas', 'encerradas', 'rascunhos', 'todas'].includes(args.filtro) ? args.filtro : 'ativas';
        const limite = limitar(args.limite, 8, 15);
        const [turmas, provas] = await Promise.all([turmasDoProfessor(auth.userId), provasDoProfessor(auth.userId)]);
        const nomeTurma = new Map(turmas.map(t => [String(t._id), t.nome]));
        const quer = normalizar(args.turma);

        const alvo = provas.filter(p => {
          const sit = situacaoProva(p, agora);
          const okFiltro = filtro === 'todas'
            || (filtro === 'ativas' && sit === 'ativa')
            || (filtro === 'encerradas' && sit === 'encerrada')
            || (filtro === 'rascunhos' && sit.startsWith('rascunho'));
          const okTurma = !quer || normalizar(nomeTurma.get(String(p.turmaId))).includes(quer);
          return okFiltro && okTurma;
        });

        const pagina = alvo.slice(0, limite);
        const estados = pagina.length ? await estadoDosAlunos({ $in: pagina.map(p => p._id) }) : new Map();
        const contagem = new Map();
        for (const e of estados.values()) if (e.entregue) contagem.set(e.provaId, (contagem.get(e.provaId) || 0) + 1);

        return {
          totalEncontradas: alvo.length,
          mostrando: pagina.length,
          provas: pagina.map(p => ({
            titulo: txt(p.titulo),
            turma: txt(nomeTurma.get(String(p.turmaId)), 60) || null,
            situacao: situacaoProva(p, agora),
            prazoFinal: fmtData(p.dataLimite) || 'sem prazo definido',
            entregas: contagem.get(String(p._id)) || 0
          }))
        };
      }
    },
    {
      nome: 'situacao_prova',
      descricao: 'Mostra o andamento de UMA prova do professor logado: quantos alunos entregaram, estão fazendo, ainda não começaram, aguardam correção e a média. Pode listar quem ainda não entregou. Use para "como está a prova X?", "quem ainda não fez?".',
      parametros: {
        type: 'object',
        properties: {
          prova: { type: 'string', description: 'Parte do título da prova.' },
          listar_pendentes: { type: 'boolean', description: 'true só se o professor pediu para saber QUEM ainda não entregou.' }
        },
        required: ['prova'],
        additionalProperties: false
      },
      async executar(args, auth) {
        const busca = normalizar(args.prova);
        if (!busca) return { erro: 'Informe o nome da prova.' };

        const agora = new Date();
        const provas = await provasDoProfessor(auth.userId);
        const achadas = provas.filter(p => normalizar(p.titulo).includes(busca));

        if (!achadas.length) {
          return { erro: 'Nenhuma prova sua com esse nome.', provasRecentes: provas.slice(0, 5).map(p => txt(p.titulo)) };
        }
        if (achadas.length > 1) {
          const turmas = await M('Turma').find({ _id: { $in: ids(achadas.map(p => p.turmaId)) } }).select('nome').lean();
          const nomeTurma = new Map(turmas.map(t => [String(t._id), t.nome]));
          return {
            ambiguo: true,
            instrucao: 'Peça ao professor para escolher uma das opções.',
            opcoes: achadas.slice(0, 6).map(p => `${txt(p.titulo)} (${txt(nomeTurma.get(String(p.turmaId)), 40) || 'sem turma'}, ${situacaoProva(p, agora)})`)
          };
        }

        const prova = achadas[0];
        const [turma, extra, estados] = await Promise.all([
          prova.turmaId ? M('Turma').findById(prova.turmaId).select('nome alunos').lean() : null,
          M('Prova').findById(prova._id).select('alunosAtribuidos').lean(),
          estadoDosAlunos(prova._id)
        ]);
        // público-alvo: alunos atribuídos (se houver) senão a turma
        const atribuidos = ids((extra && extra.alunosAtribuidos) || []);
        const alunosIds = atribuidos.length ? atribuidos : ids((turma && turma.alunos) || []);

        let entregues = 0, andamento = 0, aguardando = 0, anuladas = 0;
        const notas = [];
        const naoEntregaram = [];
        for (const id of alunosIds) {
          const e = estados.get(`${prova._id}|${id}`);
          if (e && e.entregue) {
            entregues++;
            if (e.aguardandoCorrecao) aguardando++;
            else if (typeof e.nota === 'number') notas.push(e.nota);
          } else {
            if (e && e.andamento) andamento++;
            else if (e && e.anulada) anuladas++;
            naoEntregaram.push({ id, andamento: !!(e && e.andamento), anulada: !!(e && e.anulada) });
          }
        }

        const resposta = {
          prova: txt(prova.titulo),
          turma: txt(turma && turma.nome, 60) || null,
          situacao: situacaoProva(prova, agora),
          prazoFinal: fmtData(prova.dataLimite) || 'sem prazo definido',
          totalAlunos: alunosIds.length,
          entregaram: entregues,
          fazendoAgora: andamento,
          provasAnuladas: anuladas,
          naoIniciaram: alunosIds.length - entregues - andamento - anuladas,
          aguardandoCorrecao: aguardando,
          mediaDasNotasDefinitivas: notas.length ? Number((notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(2)) : null,
          qtdNaMedia: notas.length
        };

        if (args.listar_pendentes === true && naoEntregaram.length) {
          const users = await M('User').find({ _id: { $in: naoEntregaram.map(n => n.id).slice(0, 40) } }).select('nome').lean();
          const info = new Map(naoEntregaram.map(n => [n.id, n]));
          resposta.alunosQueNaoEntregaram = users.map(u => {
            const n = info.get(String(u._id));
            return nomeCurto(u.nome) + (n && n.andamento ? ' (fazendo agora)' : n && n.anulada ? ' (prova anulada)' : '');
          });
          if (naoEntregaram.length > 40) resposta.observacao = `Lista cortada: mostrando 40 de ${naoEntregaram.length}.`;
        }
        return resposta;
      }
    }
  ];

  // =========================================================================
  // UTILITÁRIOS DE PERÍODO / AGRUPAMENTO
  // (server.js força TZ=America/Sao_Paulo, então Date local = horário de Brasília)
  // =========================================================================
  const PERIODOS = ['hoje', '7dias', '30dias', 'ano'];
  const P_PERIODO = { type: 'string', enum: PERIODOS, description: 'Padrão: hoje.' };
  const P_ANO = { type: 'integer', description: 'Ano (só com periodo "ano"). Padrão: ano atual.' };

  function intervalo(periodo, ano) {
    const h = new Date();
    const y = h.getFullYear(), m = h.getMonth(), d = h.getDate();
    const a = parseInt(ano, 10);
    const anoOk = Number.isInteger(a) && a >= 2000 && a <= 2100 ? a : y;
    switch (periodo) {
      case '7dias': return { ini: new Date(y, m, d - 6), fim: new Date(y, m, d + 1), rotulo: 'últimos 7 dias' };
      case '30dias': return { ini: new Date(y, m, d - 29), fim: new Date(y, m, d + 1), rotulo: 'últimos 30 dias' };
      case 'ano': return { ini: new Date(anoOk, 0, 1), fim: new Date(anoOk + 1, 0, 1), rotulo: `ano ${anoOk}` };
      default: return { ini: new Date(y, m, d), fim: new Date(y, m, d + 1), rotulo: 'hoje' };
    }
  }

  const fmtDia = (dt) => (dt ? new Date(dt).toLocaleDateString('pt-BR', { timeZone: FUSO }) : null);

  function agrupar(lista, chaveFn, rotuloFn, max = 8) {
    const mapa = new Map();
    for (const item of lista) {
      for (const k of [].concat(chaveFn(item) || [])) mapa.set(k, (mapa.get(k) || 0) + 1);
    }
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]).slice(0, max)
      .map(([k, total]) => ({ nome: txt(rotuloFn ? rotuloFn(k) : k, 60), total }));
  }

  // =========================================================================
  // 🔒 SETORES SIGILOSOS (Supervisão, Psicologia, Assistente Social, Enfermaria)
  // REGRAS:
  //   • SÓ NÚMEROS. Nenhum nome de aluno, nenhuma descrição, queixa, gravidade ou
  //     observação (esses campos são criptografados e confidenciais).
  //   • .select() com lista EXPLÍCITA de campos não sigilosos. Nunca ler campos
  //     criptografados: com .lean() eles voltariam como texto cifrado.
  //   • porTurma só onde fizer sentido (grupos pequenos podem identificar o aluno).
  // =========================================================================
  function ferramentasAtendimento({ chave, modelo, titulo, statusAberto, temTipo, temRemarcacao, temAssinatura, porTurma }) {
    return [
      {
        nome: `resumo_${chave}`,
        descricao: `Números do setor ${titulo} (sem dados individuais): atendimentos no período, quantos estão em andamento agora${temTipo ? ' e distribuição por tipo' : ''}${porTurma ? ' e por turma' : ''}. Use para "quantos atendimentos hoje?", "resumo da semana".`,
        parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
        async executar(args) {
          const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
          const Mod = M(modelo);
          const filtro = { 'entrada.dataHora': { $gte: ini, $lt: fim } };
          const [noPeriodo, emAndamento] = await Promise.all([
            Mod.countDocuments(filtro), Mod.countDocuments({ status: statusAberto })
          ]);
          const r = { setor: titulo, periodo: rotulo, atendimentosNoPeriodo: noPeriodo, emAndamentoAgora: emAndamento };
          if (temTipo || porTurma) {
            const campos = [temTipo && 'tipoTarefa', porTurma && 'alunoTurma'].filter(Boolean).join(' ');
            const docs = await Mod.find(filtro).select(campos).limit(5000).lean();
            if (temTipo) r.porTipo = agrupar(docs, d => d.tipoTarefa, t => Mod.rotulo('getTipoTarefaLabel', t));
            if (porTurma) r.porTurma = agrupar(docs, d => d.alunoTurma);
          }
          return r;
        }
      },
      {
        nome: `pendencias_${chave}`,
        descricao: `Pendências do setor ${titulo} (só contagens): atendimentos abertos há mais de 24h sem reconhecimento${temRemarcacao ? ', remarcações pendentes' : ''}${temAssinatura ? ', assinaturas pendentes' : ''} e há quanto tempo está o atendimento aberto mais antigo.`,
        parametros: { type: 'object', properties: {}, additionalProperties: false },
        async executar() {
          const Mod = M(modelo);
          const limite24h = new Date(Date.now() - 24 * 3600 * 1000);
          const [alerta24h, remarc, assin, maisAntigo] = await Promise.all([
            Mod.countDocuments({ status: statusAberto, alerta24hReconhecido: false, 'entrada.dataHora': { $lte: limite24h } }),
            temRemarcacao ? Mod.countDocuments({ temRemarcacaoPendente: true }) : null,
            temAssinatura ? Mod.countDocuments({ 'entrada.statusAssinatura': 'pendente' }) : null,
            Mod.find({ status: statusAberto }).select('entrada.dataHora').sort({ 'entrada.dataHora': 1 }).limit(1).lean()
          ]);
          const r = { setor: titulo, abertosHaMaisDe24hSemReconhecimento: alerta24h };
          if (temRemarcacao) r.remarcacoesPendentes = remarc;
          if (temAssinatura) r.assinaturasPendentes = assin;
          const desde = maisAntigo[0] && maisAntigo[0].entrada && maisAntigo[0].entrada.dataHora;
          r.atendimentoAbertoMaisAntigoHaMinutos = desde ? Math.round((Date.now() - new Date(desde)) / 60000) : null;
          return r;
        }
      }
    ];
  }

  const supervisao = ferramentasAtendimento({ chave: 'supervisao', modelo: 'AtendimentoSupervisao', titulo: 'Supervisão', statusAberto: 'em_andamento', temTipo: true, temRemarcacao: true, temAssinatura: true, porTurma: true });
  const psicologia = ferramentasAtendimento({ chave: 'psicologia', modelo: 'AtendimentoPsicologia', titulo: 'Psicologia', statusAberto: 'em_andamento', temTipo: true, temRemarcacao: true, temAssinatura: true, porTurma: false });
  const assistenteSocial = ferramentasAtendimento({ chave: 'assistente_social', modelo: 'AtendimentoAssistenteSocial', titulo: 'Assistência Social', statusAberto: 'em_andamento', temTipo: true, temRemarcacao: true, temAssinatura: true, porTurma: false });
  const enfermaria = ferramentasAtendimento({ chave: 'enfermaria', modelo: 'AtendimentoEnfermaria', titulo: 'Enfermaria', statusAberto: 'em_atendimento', temTipo: false, temRemarcacao: false, temAssinatura: false, porTurma: true });

  // =========================================================================
  // GESTÃO GERAL (atendimentos + atrasos de alunos) — agregados, sem nomes
  // =========================================================================
  const gestaoGeral = [
    {
      nome: 'resumo_gestao_geral',
      descricao: 'Números dos atendimentos da Gestão Geral (aluno e responsável): total no período, por tipo, por motivo, por providência e assinaturas pendentes. Sem nomes de alunos.',
      parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
      async executar(args) {
        const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
        const Mod = M('AtendimentoGestaoGeral');
        const filtro = { dataAtendimento: { $gte: ini, $lt: fim } };
        const [docs, pendResp, pendAluno] = await Promise.all([
          Mod.find(filtro).select('tipoAtendimento motivos motivo providenciasList providencias').limit(5000).lean(),
          Mod.countDocuments({ statusAssinatura: 'pendente' }),
          Mod.countDocuments({ statusAssinaturaAluno: 'pendente' })
        ]);
        return {
          periodo: rotulo,
          total: docs.length,
          porTipo: agrupar(docs, d => d.tipoAtendimento, t => (t === 'responsavel' ? 'Responsável' : 'Aluno')),
          porMotivo: agrupar(docs, d => (d.motivos && d.motivos.length ? d.motivos : [d.motivo]), m => Mod.rotulo('getMotivoLabel', m)),
          porProvidencia: agrupar(docs, d => (d.providenciasList && d.providenciasList.length ? d.providenciasList : [d.providencias]), p => Mod.rotulo('getProvidenciaLabel', p)),
          assinaturasPendentesResponsavel: pendResp,
          assinaturasPendentesAluno: pendAluno
        };
      }
    },
    {
      nome: 'atrasos_alunos',
      descricao: 'Números dos atrasos de alunos registrados: total no período, por motivo e assinaturas pendentes. Sem nomes.',
      parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
      async executar(args) {
        const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
        const Mod = M('Atraso');
        const [docs, pendResp, pendAluno] = await Promise.all([
          Mod.find({ dataHora: { $gte: ini, $lt: fim } }).select('motivos motivo').limit(5000).lean(),
          Mod.countDocuments({ statusAssinatura: 'pendente' }),
          Mod.countDocuments({ statusAssinaturaAluno: 'pendente' })
        ]);
        return {
          periodo: rotulo,
          total: docs.length,
          porMotivo: agrupar(docs, d => (d.motivos && d.motivos.length ? d.motivos : [d.motivo]), m => Mod.rotulo('getMotivoLabel', m)),
          assinaturasPendentesResponsavel: pendResp,
          assinaturasPendentesAluno: pendAluno
        };
      }
    }
  ];

  // =========================================================================
  // BIBLIOTECA
  // =========================================================================
  const bibliotecaStatus = {
    nome: 'biblioteca_status',
    descricao: 'Informa se a biblioteca está aberta para visitas agora e o horário de funcionamento. Use para "a biblioteca está aberta?", "que horas fecha?".',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar() {
      const cfg = await M('ConfiguracaoBiblioteca').findOne({}).select('visitasAbertas horarioAbertura horarioFechamento mensagemFechado').lean();
      if (!cfg) return { aviso: 'A biblioteca ainda não tem configuração cadastrada.' };
      return {
        visitasAbertas: cfg.visitasAbertas !== false,
        horarioAbertura: cfg.horarioAbertura || null,
        horarioFechamento: cfg.horarioFechamento || null,
        mensagemQuandoFechada: cfg.visitasAbertas === false ? txt(cfg.mensagemFechado, 200) : null
      };
    }
  };

  const bibliotecaResumo = {
    nome: 'biblioteca_resumo',
    descricao: 'Números da biblioteca: visitas no período, quantos estão na biblioteca agora, motivos, tempo médio e livros emprestados. Pode listar quem está lá agora (só se pedirem).',
    parametros: {
      type: 'object',
      properties: { periodo: P_PERIODO, ano: P_ANO, listar_em_visita: { type: 'boolean', description: 'true só se pediram para saber QUEM está na biblioteca agora.' } },
      additionalProperties: false
    },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
      const Mod = M('AtendimentoBiblioteca');
      const [docs, agora] = await Promise.all([
        Mod.find({ 'entrada.dataHora': { $gte: ini, $lt: fim } })
          .select('motivoVisita status duracaoMinutos saida.livrosEmprestados visitanteExterno').limit(5000).lean(),
        Mod.countDocuments({ status: 'em_visita' })
      ]);
      const duracoes = docs.filter(d => d.status === 'finalizado' && d.duracaoMinutos > 0).map(d => d.duracaoMinutos);
      const r = {
        periodo: rotulo,
        visitas: docs.length,
        naBibliotecaAgora: agora,
        visitantesExternos: docs.filter(d => d.visitanteExterno).length,
        porMotivo: agrupar(docs, d => d.motivoVisita, m => Mod.rotulo('getMotivoLabel', m)),
        tempoMedioMinutos: duracoes.length ? Math.round(duracoes.reduce((a, b) => a + b, 0) / duracoes.length) : null,
        livrosEmprestados: docs.reduce((s, d) => s + ((d.saida && d.saida.livrosEmprestados) ? d.saida.livrosEmprestados.length : 0), 0)
      };
      if (args.listar_em_visita === true && agora > 0) {
        const quem = await Mod.find({ status: 'em_visita' }).select('alunoNome alunoTurma entrada.dataHora')
          .sort({ 'entrada.dataHora': 1 }).limit(30).lean();
        r.quemEstaAgora = quem.map(q => ({ nome: nomeCurto(q.alunoNome), turma: txt(q.alunoTurma, 40) || null, desde: fmtData(q.entrada && q.entrada.dataHora) }));
      }
      return r;
    }
  };

  // =========================================================================
  // SECRETARIA (autorizações aguardando visto)
  // Não devolve o MOTIVO (pode ser de saúde). Só tipo, turma e data.
  // =========================================================================
  const secretaria = [{
    nome: 'autorizacoes_pendentes_visto',
    descricao: 'Autorizações, justificativas, segundas chamadas e uniformes que ainda NÃO receberam o visto da secretaria: total e por tipo. Pode listar os primeiros (só se pedirem).',
    parametros: { type: 'object', properties: { listar: { type: 'boolean', description: 'true só se pediram a lista.' } }, additionalProperties: false },
    async executar(args) {
      const Mod = M('Autorizacao');
      const base = { ativo: true, vistoSecretaria: false };
      const [total, docs] = await Promise.all([
        Mod.countDocuments(base),
        Mod.find(base).select('tipo alunoNome alunoTurma data').sort({ data: -1 }).limit(1000).lean()
      ]);
      const NOMES = { autorizacao: 'Autorização', justificativa: 'Justificativa', segunda_chamada: 'Segunda chamada', uniforme: 'Uniforme' };
      const r = { totalSemVisto: total, porTipo: agrupar(docs, d => d.tipo, t => NOMES[t] || t) };
      if (total > docs.length) r.observacao = 'Por tipo: considerando as 1000 mais recentes.';
      if (args.listar === true) {
        r.maisRecentes = docs.slice(0, 10).map(d => ({ aluno: nomeCurto(d.alunoNome), turma: txt(d.alunoTurma, 40), tipo: NOMES[d.tipo] || d.tipo, data: fmtDia(d.data) }));
      }
      return r;
    }
  }];

  // =========================================================================
  // PROTAGONISMO (clubes, eleição, acolhimento, aniversários)
  // NÃO existe ferramenta de votos/resultado parcial da eleição (sigilo do voto).
  // =========================================================================
  const clubesEInscricoes = {
    nome: 'clubes_e_inscricoes',
    descricao: 'Mostra o que está aberto no Protagonismo (inscrição de clubes, eleição de líder, acolhimento) com prazos e a lista de clubes com vagas restantes, dia e horário.',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar() {
      const [cfg, clubes] = await Promise.all([
        M('ConfiguracaoProtagonismo').findOne({ chave: 'config_global' }).select(
          'inscricoesClubesAbertas eleicaoLiderAberta acolhimentoAberto dataAberturaInscricoes dataFechamentoInscricoes ' +
          'dataAberturaEleicao dataFechamentoEleicao dataAberturaAcolhimento dataFechamentoAcolhimento avisoPublico avisoAcolhimento'
        ).lean(),
        M('Clube').find({ ativo: true }).select('nome vagas vagasOcupadas diaSemana horario local inscricoesAbertas').sort({ nome: 1 }).limit(20).lean()
      ]);
      const c = cfg || {};
      return {
        inscricaoDeClubes: { aberta: !!c.inscricoesClubesAbertas, abreEm: fmtData(c.dataAberturaInscricoes), fechaEm: fmtData(c.dataFechamentoInscricoes) },
        eleicaoDeLider: { aberta: !!c.eleicaoLiderAberta, abreEm: fmtData(c.dataAberturaEleicao), fechaEm: fmtData(c.dataFechamentoEleicao) },
        acolhimento: { aberto: !!c.acolhimentoAberto, abreEm: fmtData(c.dataAberturaAcolhimento), fechaEm: fmtData(c.dataFechamentoAcolhimento), aviso: txt(c.avisoAcolhimento, 300) || null },
        avisoGeral: txt(c.avisoPublico, 300) || null,
        clubes: clubes.map(k => ({
          nome: txt(k.nome, 60),
          vagasRestantes: Math.max(0, (k.vagas || 0) - (k.vagasOcupadas || 0)),
          diaEHorario: [txt(k.diaSemana, 20), txt(k.horario, 20)].filter(Boolean).join(' ') || null,
          local: txt(k.local, 60) || null,
          inscricoesAbertas: !!k.inscricoesAbertas
        }))
      };
    }
  };

  const minhaInscricaoAcolhimento = {
    nome: 'minha_inscricao_acolhimento',
    descricao: 'Situação da inscrição do aluno logado para ser acolhedor (pendente, aprovado, rejeitado ou cancelado). Use para "fui aprovado como acolhedor?".',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar(_args, auth) {
      const ultima = await M('Acolhedor').find({ alunoId: auth.userId }).select('status createdAt aprovadoEm').sort({ createdAt: -1 }).limit(1).lean();
      if (!ultima.length) return { inscrito: false };
      // O motivo de rejeição não é repassado: o aluno vê no painel.
      return { inscrito: true, situacao: ultima[0].status, inscritoEm: fmtDia(ultima[0].createdAt), decididoEm: fmtDia(ultima[0].aprovadoEm) };
    }
  };

  const acolhedoresResumo = {
    nome: 'acolhedores_resumo',
    descricao: 'Quantidade de inscrições de acolhedores por situação (pendente, aprovado, rejeitado, cancelado). Sem nomes.',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar() {
      const Mod = M('Acolhedor');
      const [pendente, aprovado, rejeitado, cancelado] = await Promise.all(
        ['pendente', 'aprovado', 'rejeitado', 'cancelado'].map(s => Mod.countDocuments({ status: s }))
      );
      return { pendentesDeAprovacao: pendente, aprovados: aprovado, rejeitados: rejeitado, cancelados: cancelado };
    }
  };

  const aniversariantes = {
    nome: 'aniversariantes',
    descricao: 'Aniversariantes de hoje, dos próximos 7 dias ou do mês (nome abreviado e turma).',
    parametros: { type: 'object', properties: { quando: { type: 'string', enum: ['hoje', 'semana', 'mes'], description: 'Padrão: hoje.' } }, additionalProperties: false },
    async executar(args) {
      const h = new Date();
      const y = h.getFullYear(), m = h.getMonth(), d = h.getDate();
      const quando = ['hoje', 'semana', 'mes'].includes(args.quando) ? args.quando : 'hoje';
      let pares;
      if (quando === 'mes') {
        pares = null;
      } else {
        pares = new Set();
        for (let i = 0; i < (quando === 'semana' ? 7 : 1); i++) {
          const x = new Date(y, m, d + i);
          pares.add(`${x.getMonth() + 1}-${x.getDate()}`);
        }
      }
      const meses = quando === 'mes' ? [m + 1] : [...new Set([...pares].map(p => Number(p.split('-')[0])))];
      const todos = await M('Aniversario').find({ ativo: true, mes: { $in: meses } }).select('nome mes dia turma').limit(500).lean();
      const lista = todos.filter(a => (pares ? pares.has(`${a.mes}-${a.dia}`) : true)).sort((a, b) => a.mes - b.mes || a.dia - b.dia);
      return {
        quando, total: lista.length,
        aniversariantes: lista.slice(0, 40).map(a => ({ nome: nomeCurto(a.nome), turma: txt(a.turma, 40) || null, dia: `${String(a.dia).padStart(2, '0')}/${String(a.mes).padStart(2, '0')}` }))
      };
    }
  };

  // =========================================================================
  // COMUM A QUASE TODOS: cardápio do dia (informação pública da escola)
  // =========================================================================
  const cardapio = {
    nome: 'cardapio_do_dia',
    descricao: 'Cardápio da escola (lanche da manhã, almoço e lanche da tarde) de um dia. Padrão: hoje. Use para "o que tem no almoço?".',
    parametros: { type: 'object', properties: { data: { type: 'string', description: 'Data AAAA-MM-DD (opcional).' } }, additionalProperties: false },
    async executar(args) {
      const h = new Date();
      const hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
      const alvo = /^\d{4}-\d{2}-\d{2}$/.test(String(args.data || '')) ? args.data : hoje;
      const base = Date.parse(`${alvo}T00:00:00Z`);
      if (isNaN(base)) return { erro: 'Data inválida.' };
      const docs = await M('Cardapio').find({
        dataReferencia: { $gte: new Date(base - 86400000), $lt: new Date(base + 2 * 86400000) }
      }).select('dataReferencia semanaLabel lancamentoManha almoco lancamentoTarde').lean();
      // dataReferencia pode estar salva em 00:00 UTC ou 00:00 local: o dia (UTC) identifica nos dois casos
      const achado = docs.find(c => new Date(c.dataReferencia).toISOString().slice(0, 10) === alvo);
      if (!achado) return { data: alvo, aviso: 'Nenhum cardápio cadastrado para este dia.' };
      return { data: alvo, semana: txt(achado.semanaLabel, 60), lancheDaManha: txt(achado.lancamentoManha, 200), almoco: txt(achado.almoco, 300), lancheDaTarde: txt(achado.lancamentoTarde, 200) };
    }
  };

  // =========================================================================
  // LOTE 3 — dados PRÓPRIOS do usuário (qualquer papel), filtrados por userId do JWT
  // =========================================================================
  const notificacoes = {
    nome: 'minhas_notificacoes',
    descricao: 'Notificações do usuário logado (não lidas por padrão). Use para "tenho notificação?", "o que há de novo?".',
    parametros: {
      type: 'object',
      properties: {
        incluir_lidas: { type: 'boolean', description: 'true para incluir as já lidas.' },
        limite: { type: 'integer', description: '1 a 10. Padrão 5.' }
      },
      additionalProperties: false
    },
    async executar(args, auth) {
      const limite = limitar(args.limite, 5, 10);
      const Mod = M('Notificacao');
      const filtro = { usuarioId: auth.userId };
      if (args.incluir_lidas !== true) filtro.lida = false;
      const [naoLidas, itens] = await Promise.all([
        Mod.countDocuments({ usuarioId: auth.userId, lida: false }),
        Mod.find(filtro).select('titulo mensagem lida createdAt').sort({ createdAt: -1 }).limit(limite).lean()
      ]);
      return {
        totalNaoLidas: naoLidas,
        itens: itens.map(n => ({ titulo: txt(n.titulo, 100), mensagem: txt(n.mensagem, 200), recebidaEm: fmtData(n.createdAt), lida: !!n.lida }))
      };
    }
  };

  const agenda = {
    nome: 'minha_agenda',
    descricao: 'Compromissos do calendário em que o usuário logado é dono ou participante, nos próximos dias (padrão 7). Use para "o que tenho essa semana?", "tenho reunião?". Não inclui eventos de turma de outras pessoas.',
    parametros: { type: 'object', properties: { dias: { type: 'integer', description: '1 a 30. Padrão 7.' } }, additionalProperties: false },
    async executar(args, auth) {
      const dias = limitar(args.dias, 7, 30);
      const h = new Date();
      const ini = new Date(h.getFullYear(), h.getMonth(), h.getDate());
      const fim = new Date(h.getFullYear(), h.getMonth(), h.getDate() + dias);
      const docs = await M('Evento').find({
        $and: [
          { $or: [{ usuarioId: auth.userId }, { participantes: auth.userId }] },
          { $or: [{ dataInicio: { $gte: ini, $lt: fim } }, { dataFim: { $gte: ini }, dataInicio: { $lt: fim } }] }
        ]
      }).select('titulo tipo dataInicio dataFim horarioInicio horarioFim diaInteiro local status repetir monitoramento.excluidoEm')
        .sort({ dataInicio: 1 }).limit(40).lean();
      const ativos = docs.filter(e => !(e.monitoramento && e.monitoramento.excluidoEm));
      const r = {
        periodo: `próximos ${dias} dias`,
        total: ativos.length,
        eventos: ativos.slice(0, 20).map(e => ({
          titulo: txt(e.titulo, 100), tipo: e.tipo, data: fmtDia(e.dataInicio),
          horario: e.diaInteiro ? 'dia inteiro' : [e.horarioInicio, e.horarioFim].filter(Boolean).join(' às ') || null,
          local: txt(e.local, 60) || null, situacao: e.status
        }))
      };
      if (ativos.some(e => e.repetir && e.repetir !== 'nao')) r.observacao = 'Eventos que se repetem aparecem só na data original.';
      return r;
    }
  };

  const meuClube = {
    nome: 'meu_clube',
    descricao: 'Em qual clube o aluno logado está inscrito (ou em lista de espera).',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar(_args, auth) {
      const ins = await M('InscricaoClube').find({ alunoId: auth.userId, status: { $in: ['ativa', 'lista_espera'] } })
        .select('clubeNome status createdAt').sort({ createdAt: -1 }).limit(3).lean();
      return { inscrito: ins.length > 0, clubes: ins.map(i => ({ clube: txt(i.clubeNome, 60), situacao: i.status === 'lista_espera' ? 'lista de espera' : 'inscrição ativa', desde: fmtDia(i.createdAt) })) };
    }
  };

  // Professor: protocolos de entrega de provas feitos em nome DELE
  const meusProtocolos = {
    nome: 'meus_protocolos_de_prova',
    descricao: 'Protocolos de entrega de provas do professor logado (código, data, tipo, período e quantidade por turma). Use para "já entreguei a AV1?".',
    parametros: { type: 'object', properties: { limite: { type: 'integer', description: '1 a 10. Padrão 5.' } }, additionalProperties: false },
    async executar(args, auth) {
      const docs = await M('ProtocoloProva').find({ professorId: auth.userId, ativo: true })
        .select('codigo dataRecebimento tipoProva periodo totalProvas temAssinatura turmas.turma turmas.quantidadeProvas')
        .sort({ dataRecebimento: -1 }).limit(limitar(args.limite, 5, 10)).lean();
      return {
        total: docs.length,
        protocolos: docs.map(d => ({
          codigo: txt(d.codigo, 30), recebidoEm: fmtDia(d.dataRecebimento), tipo: d.tipoProva, periodo: `${d.periodo}º`,
          totalProvas: d.totalProvas, assinado: !!d.temAssinatura,
          turmas: (d.turmas || []).slice(0, 10).map(t => `${txt(t.turma, 20)} (${t.quantidadeProvas})`)
        }))
      };
    }
  };

  // =========================================================================
  // LOTE 3 — setores (agregados, sem nomes)
  // =========================================================================
  const inscricoesClubesResumo = {
    nome: 'inscricoes_clubes_resumo',
    descricao: 'Quantidade de inscrições por clube e por situação (ativa, lista de espera, cancelada). Sem nomes de alunos.',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar() {
      const docs = await M('InscricaoClube').find({}).select('clubeNome status').limit(5000).lean();
      const porClube = new Map();
      for (const d of docs) {
        const c = porClube.get(d.clubeNome) || { ativa: 0, lista_espera: 0, cancelada: 0 };
        c[d.status] = (c[d.status] || 0) + 1;
        porClube.set(d.clubeNome, c);
      }
      return {
        totalInscricoes: docs.length,
        clubes: [...porClube.entries()].slice(0, 30).map(([nome, c]) => ({ clube: txt(nome, 60), ativas: c.ativa, listaDeEspera: c.lista_espera, canceladas: c.cancelada }))
      };
    }
  };

  const feedbackRefeicoes = {
    nome: 'feedback_refeicoes',
    descricao: 'Avaliação dos alunos sobre as refeições: quantidade, nota média (1 a 5) e % que gostou, por refeição. Sem nomes. Pode trazer comentários recentes (só se pedirem).',
    parametros: {
      type: 'object',
      properties: { periodo: P_PERIODO, ano: P_ANO, incluir_comentarios: { type: 'boolean', description: 'true só se pediram para ver comentários/sugestões.' } },
      additionalProperties: false
    },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
      const docs = await M('FeedbackRefeicao').find({ createdAt: { $gte: ini, $lt: fim } })
        .select('tipoRefeicao nota gostou comentario sugestao createdAt').sort({ createdAt: -1 }).limit(2000).lean();
      const NOMES = { manha: 'Lanche da manhã', almoco: 'Almoço', tarde: 'Lanche da tarde' };
      const porRefeicao = ['manha', 'almoco', 'tarde'].map(t => {
        const l = docs.filter(d => d.tipoRefeicao === t);
        const resp = l.filter(d => d.gostou);
        return {
          refeicao: NOMES[t], avaliacoes: l.length,
          notaMedia: l.length ? Number((l.reduce((s, d) => s + d.nota, 0) / l.length).toFixed(1)) : null,
          percentualGostou: resp.length ? Math.round(100 * resp.filter(d => d.gostou === 'sim').length / resp.length) : null
        };
      });
      const r = { periodo: rotulo, totalAvaliacoes: docs.length, porRefeicao };
      if (args.incluir_comentarios === true) {
        // Texto livre dos alunos: sem nome, truncado
        r.comentariosRecentes = docs.filter(d => d.comentario || d.sugestao).slice(0, 5)
          .map(d => ({ refeicao: NOMES[d.tipoRefeicao], nota: d.nota, texto: txt([d.comentario, d.sugestao].filter(Boolean).join(' | '), 200) }));
      }
      return r;
    }
  };

  const declaracoesPendentes = {
    nome: 'declaracoes_pendentes_impressao',
    descricao: 'Declarações emitidas que ainda não foram impressas: total e por tipo (aluno, responsável, professor bolsista). Sem dados pessoais.',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar() {
      const docs = await M('Declaracao').find({ ativo: true, impresso: false }).select('tipo createdAt').sort({ createdAt: 1 }).limit(1000).lean();
      const NOMES = { aluno: 'Aluno', responsavel: 'Responsável', professor_bolsista: 'Professor bolsista' };
      return { totalPendentes: docs.length, porTipo: agrupar(docs, d => d.tipo, t => NOMES[t] || t), maisAntigaDesde: docs.length ? fmtDia(docs[0].createdAt) : null };
    }
  };

  const protocolosResumo = {
    nome: 'protocolos_prova_resumo',
    descricao: 'Resumo dos protocolos de recebimento de provas dos professores: quantidade, total de provas, por tipo e período, protocolos sem assinatura. Sem nomes.',
    parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo || '30dias', args.ano);
      const docs = await M('ProtocoloProva').find({ ativo: true, dataRecebimento: { $gte: ini, $lt: fim } })
        .select('tipoProva periodo totalProvas temAssinatura professorId').limit(2000).lean();
      return {
        periodo: rotulo,
        protocolos: docs.length,
        totalDeProvas: docs.reduce((s, d) => s + (d.totalProvas || 0), 0),
        professoresDistintos: new Set(docs.map(d => String(d.professorId))).size,
        semAssinatura: docs.filter(d => !d.temAssinatura).length,
        porTipo: agrupar(docs, d => d.tipoProva),
        porPeriodo: agrupar(docs, d => `${d.periodo}º período`)
      };
    }
  };

  const provasAdaptadas = {
    nome: 'provas_adaptadas',
    descricao: 'Provas adaptadas publicadas (título, disciplina, prazo, quantos alunos-alvo e quantos com acessibilidade). Sem nomes de alunos.',
    parametros: { type: 'object', properties: {}, additionalProperties: false },
    async executar() {
      const agora = new Date();
      const docs = await M('Prova').find({ publicada: true, $or: [{ tipoProva: 'adaptada' }, { adaptada: true }] })
        .select('titulo disciplina dataLimite status totalAlunosAlvo alunosComAcessibilidade').sort({ dataLimite: -1 }).limit(15).lean();
      return {
        total: docs.length,
        provas: docs.map(p => ({ titulo: txt(p.titulo), disciplina: txt(p.disciplina, 60) || null, prazoFinal: fmtData(p.dataLimite) || 'sem prazo', situacao: situacaoProva({ ...p, publicada: true }, agora), alunosAlvo: p.totalAlunosAlvo || 0, comAcessibilidade: p.alunosComAcessibilidade || 0 }))
      };
    }
  };

  // =========================================================================
  // LOTE 4
  // =========================================================================
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const SEM_PARAMS = { type: 'object', properties: {}, additionalProperties: false };

  // ---------- ALUNO ----------
  const minhaAlimentacao = {
    nome: 'minha_alimentacao',
    descricao: 'Rodízio de refeições da turma do aluno logado (hoje pode almoçar? horário e dias) e as refeições que ele já fez hoje. Use para "posso almoçar hoje?", "já almocei?".',
    parametros: SEM_PARAMS,
    async executar(_args, auth) {
      const user = await M('User').findById(auth.userId).select('turma').lean();
      const turma = user && user.turma ? String(user.turma).trim() : '';
      const h = new Date();
      const d0 = new Date(h.getFullYear(), h.getMonth(), h.getDate());
      const feitas = await M('Refeicao').find({ alunoId: auth.userId, horario: { $gte: d0, $lt: new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1) } })
        .select('tipoRefeicao horario').sort({ horario: 1 }).limit(10).lean();
      const NOMES = { manha: 'Lanche da manhã', almoco: 'Almoço', tarde: 'Lanche da tarde' };
      const r = {
        turma: turma || null,
        refeicoesDeHoje: feitas.map(f => ({
          refeicao: NOMES[f.tipoRefeicao] || f.tipoRefeicao,
          horario: new Date(f.horario).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
        }))
      };
      if (!turma) { r.aviso = 'Aluno sem turma cadastrada: não dá para consultar o rodízio.'; return r; }
      // usa a MESMA regra do model (dia, semana, horário), para bater com o refeitório
      const rod = await M('RodizioRefeicao').estatico('turmaPodeAlmocarHoje', turma);
      const cfg = rod && rod.config;
      r.rodizio = {
        podeAlmocarAgora: !!(rod && rod.pode),
        explicacao: txt(rod && rod.motivo, 200),
        horario: cfg && cfg.horarioInicio ? `${cfg.horarioInicio} às ${cfg.horarioFim}` : null,
        diasDaSemana: cfg && Array.isArray(cfg.diasSemana) ? cfg.diasSemana.map(d => DIAS[d]).filter(Boolean) : null
      };
      return r;
    }
  };

  const meuTutor = {
    nome: 'meu_tutor',
    descricao: 'Tutor(es) da turma do aluno logado (professor e área). Só funciona se a tutoria estiver liberada para os alunos.',
    parametros: SEM_PARAMS,
    async executar(_args, auth) {
      const [user, cfg] = await Promise.all([
        M('User').findById(auth.userId).select('turma').lean(),
        M('ConfiguracaoProtagonismo').findOne({ chave: 'config_global' }).select('tutoriaVisivel').lean()
      ]);
      // visibilidade controlada pelo Protagonismo; sem configuração = fechado
      if (!cfg || cfg.tutoriaVisivel !== true) return { disponivel: false, aviso: 'A consulta de tutoria ainda não foi liberada para os alunos.' };
      const turma = user && user.turma ? String(user.turma).trim() : '';
      if (!turma) return { disponivel: true, tutores: [], aviso: 'Aluno sem turma cadastrada.' };
      const tutores = await M('Tutor').find({ turma, ativo: true }).select('nomeProfessor area').limit(5).lean();
      return { disponivel: true, turma, tutores: tutores.map(t => ({ professor: txt(t.nomeProfessor, 80), area: txt(t.area, 60) })) };
    }
  };

  // ---------- PROFESSOR ----------
  const minhasSubstituicoes = {
    nome: 'minhas_substituicoes',
    descricao: 'Aulas em que o professor logado foi escalado como SUBSTITUTO, de hoje em diante (data, turma, horários e quem ele substitui). Use para "tenho substituição?".',
    parametros: SEM_PARAMS,
    async executar(_args, auth) {
      const docs = await M('SubstituicaoProfessor').find({ professorSubstitutoId: auth.userId, ativo: true, data: { $gte: isoDia(new Date()) } })
        .select('data turma horarios horario professorAusenteNome').sort({ data: 1 }).limit(15).lean();
      // o motivo da ausência (ex.: licença médica) NÃO é repassado
      return {
        total: docs.length,
        substituicoes: docs.map(d => ({
          data: d.data, turma: txt(d.turma, 30),
          horarios: (d.horarios && d.horarios.length ? d.horarios : [d.horario]).filter(Boolean).map(n => `${n}º`),
          substituindo: txt(d.professorAusenteNome, 80)
        }))
      };
    }
  };

  const minhasTutorias = {
    nome: 'minhas_tutorias',
    descricao: 'Turmas em que o professor logado é tutor.',
    parametros: SEM_PARAMS,
    async executar(_args, auth) {
      const t = await M('Tutor').find({ professorId: auth.userId, ativo: true }).select('turma curso area').limit(10).lean();
      return { total: t.length, tutorias: t.map(x => ({ turma: txt(x.turma, 30), curso: txt(x.curso, 60), area: txt(x.area, 60) })) };
    }
  };

  const STATUS_VISITA = { pendente: 'pendente', parcialmente_autorizado: 'parcialmente autorizado', autorizado: 'autorizado', recusado: 'recusado', expirado: 'expirado' };
  const meusTermos = {
    nome: 'meus_termos_de_visita',
    descricao: 'Termos de visita (saídas pedagógicas) em que o professor logado está como responsável: atividade, data, local, situação e quantos responsáveis já autorizaram. Sem nomes nem documentos.',
    parametros: SEM_PARAMS,
    async executar(_args, auth) {
      const h = new Date();
      const docs = await M('TermoVisita').find({
        'professores.professorId': auth.userId, ativo: true,
        dataVisita: { $gte: new Date(h.getFullYear(), h.getMonth(), h.getDate() - 7) }
      }).select('codigo atividade dataVisita local status totalAlunos turmas responsaveis.status').sort({ dataVisita: 1 }).limit(10).lean();
      return {
        total: docs.length,
        termos: docs.map(d => {
          const resp = d.responsaveis || [];
          return {
            codigo: txt(d.codigo, 30), atividade: txt(d.atividade, 100), data: fmtDia(d.dataVisita), local: txt(d.local, 80),
            situacao: STATUS_VISITA[d.status] || d.status, alunos: d.totalAlunos, turmas: (d.turmas || []).slice(0, 8),
            responsaveis: { autorizados: resp.filter(r => r.status === 'autorizado').length, pendentes: resp.filter(r => r.status === 'pendente').length, recusados: resp.filter(r => r.status === 'recusado').length }
          };
        })
      };
    }
  };

  // ---------- QUALQUER PAPEL DE EQUIPE (dados próprios) ----------
  const meusTablets = {
    nome: 'meus_tablets',
    descricao: 'Tablets sob responsabilidade do usuário logado (número, aparelho, setor, situação). Não traz IMEI nem patrimônio.',
    parametros: SEM_PARAMS,
    async executar(_args, auth) {
      const t = await M('Tablet').find({ responsavelId: auth.userId })
        .select('numero marca modelo setor setorLabel status dataEntrega termo.temAssinatura').sort({ dataEntrega: -1 }).limit(10).lean();
      return {
        total: t.length,
        tablets: t.map(x => ({
          numero: txt(x.numero, 30), aparelho: [txt(x.marca, 30), txt(x.modelo, 40)].filter(Boolean).join(' ') || null,
          setor: txt(x.setorLabel || x.setor, 60), situacao: x.status, entregueEm: fmtDia(x.dataEntrega), termoAssinado: !!(x.termo && x.termo.temAssinatura)
        }))
      };
    }
  };

  // ---------- SETORES (agregados, sem nomes) ----------
  const refeicoesResumo = {
    nome: 'refeicoes_resumo',
    descricao: 'Refeições servidas no período: total, por refeição, por turma e quantas foram fora do horário permitido. Sem nomes de alunos.',
    parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
      const docs = await M('Refeicao').find({ horario: { $gte: ini, $lt: fim } }).select('tipoRefeicao alunoTurma horarioPermitido').limit(10000).lean();
      const NOMES = { manha: 'Lanche da manhã', almoco: 'Almoço', tarde: 'Lanche da tarde' };
      return {
        periodo: rotulo, total: docs.length,
        porRefeicao: agrupar(docs, d => d.tipoRefeicao, t => NOMES[t] || t),
        porTurma: agrupar(docs, d => d.alunoTurma, null, 10),
        foraDoHorario: docs.filter(d => d.horarioPermitido === false).length
      };
    }
  };

  const rodizioTurmas = {
    nome: 'rodizio_turmas',
    descricao: 'Quais turmas têm rodízio de almoço HOJE e em que horário, e quais não. Turmas sem rodízio cadastrado não têm restrição.',
    parametros: SEM_PARAMS,
    async executar() {
      const cfgs = await M('RodizioRefeicao').find({ ativo: true })
        .select('turma tipoRodizio diasSemana diasMes semanasMes horarioInicio horarioFim').sort({ turma: 1 }).limit(60).lean();
      const h = new Date(), dia = h.getDay(), diaMes = h.getDate(), semana = Math.ceil(diaMes / 7);
      // espelha RodizioRefeicao.turmaPodeAlmocarHoje (sem a checagem de hora do momento)
      const hoje = (c) =>
        ((c.tipoRodizio === 'semanal' || c.tipoRodizio === 'ambos') && (c.diasSemana || []).includes(dia)) ||
        ((c.tipoRodizio === 'mensal' || c.tipoRodizio === 'ambos') && ((c.diasMes || []).includes(diaMes) || (c.semanasMes || []).includes(semana)));
      return {
        hoje: DIAS[dia], turmasComRodizio: cfgs.length,
        almocamHoje: cfgs.filter(hoje).map(c => `${txt(c.turma, 20)} (${c.horarioInicio} às ${c.horarioFim})`),
        naoAlmocamHoje: cfgs.filter(c => !hoje(c)).map(c => txt(c.turma, 20))
      };
    }
  };

  const atendimentosProtagonismo = {
    nome: 'atendimentos_protagonismo_resumo',
    descricao: 'Números dos atendimentos do Protagonismo: total no período, por categoria, abertos e sem assinatura. Sem nomes.',
    parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
      const Mod = M('RegistroAtendimentoProtagonismo');
      const [docs, abertos] = await Promise.all([
        Mod.find({ dataAtendimento: { $gte: ini, $lt: fim } }).select('categoriaAtendimento assinadoEm').limit(5000).lean(),
        Mod.countDocuments({ statusRegistro: 'aberto' })
      ]);
      const NOMES = { pedagogico: 'Pedagógico', disciplinar: 'Disciplinar', orientacao: 'Orientação', acolhimento: 'Acolhimento', outros: 'Outros' };
      return { periodo: rotulo, total: docs.length, porCategoria: agrupar(docs, d => d.categoriaAtendimento, c => NOMES[c] || c), semAssinatura: docs.filter(d => !d.assinadoEm).length, abertosAgora: abertos };
    }
  };

  const tutoresResumo = {
    nome: 'tutores_resumo',
    descricao: 'Situação da tutoria: tutores ativos, turmas com tutor e turmas que já atingiram o limite de 2 tutores.',
    parametros: SEM_PARAMS,
    async executar() {
      const docs = await M('Tutor').find({ ativo: true }).select('turma').limit(2000).lean();
      const porTurma = new Map();
      docs.forEach(d => porTurma.set(d.turma, (porTurma.get(d.turma) || 0) + 1));
      return { tutoresAtivos: docs.length, turmasComTutor: porTurma.size, turmasNoLimiteDe2: [...porTurma.values()].filter(n => n >= 2).length };
    }
  };

  const MOTIVOS_SUBST = { falta_professor: 'Falta', licenca_medica: 'Licença médica', licenca_maternidade_paternidade: 'Licença maternidade/paternidade', capacitacao_formacao: 'Capacitação/formação', reuniao_externa: 'Reunião externa', problema_pessoal: 'Problema pessoal', atestado: 'Atestado', outros: 'Outros', sem_substituto: 'Sem substituto' };
  const substituicoesResumo = {
    nome: 'substituicoes_resumo',
    descricao: 'Números das substituições de professores no período: total, sem substituto, por motivo e por turma. Sem nomes de professores.',
    parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
      const docs = await M('SubstituicaoProfessor').find({ ativo: true, data: { $gte: isoDia(ini), $lt: isoDia(fim) } })
        .select('motivo professorSubstitutoId substitutoAusente turma').limit(5000).lean();
      return {
        periodo: rotulo, total: docs.length,
        semSubstituto: docs.filter(d => !d.professorSubstitutoId || d.motivo === 'sem_substituto').length,
        substitutoTambemAusente: docs.filter(d => d.substitutoAusente).length,
        porMotivo: agrupar(docs, d => d.motivo, m => MOTIVOS_SUBST[m] || m),
        porTurma: agrupar(docs, d => d.turma, null, 8)
      };
    }
  };

  const MOTIVOS_ATRASO_PROF = { problema_transporte: 'Transporte', problema_pessoal: 'Pessoal', problema_saude: 'Saúde', transito: 'Trânsito', clima: 'Clima', outros: 'Outros', nao_justificado: 'Não justificado' };
  const atrasosProfessoresResumo = {
    nome: 'atrasos_professores_resumo',
    descricao: 'Números dos atrasos de professores no período: total, professores distintos, minutos somados e por motivo. Sem nomes.',
    parametros: { type: 'object', properties: { periodo: P_PERIODO, ano: P_ANO }, additionalProperties: false },
    async executar(args) {
      const { ini, fim, rotulo } = intervalo(args.periodo, args.ano);
      const docs = await M('AtrasoProfessor').find({ ativo: true, data: { $gte: isoDia(ini), $lt: isoDia(fim) } })
        .select('motivo minutosAtraso professorId').limit(5000).lean();
      return {
        periodo: rotulo, total: docs.length,
        professoresDistintos: new Set(docs.map(d => String(d.professorId))).size,
        minutosSomados: docs.reduce((s, d) => s + (d.minutosAtraso || 0), 0),
        porMotivo: agrupar(docs, d => d.motivo, m => MOTIVOS_ATRASO_PROF[m] || m)
      };
    }
  };

  const termosResumo = {
    nome: 'termos_de_visita_resumo',
    descricao: 'Visitas (saídas pedagógicas) de hoje em diante: quantidade por situação e as próximas (código, atividade, data, local). Sem nomes nem documentos de responsáveis.',
    parametros: SEM_PARAMS,
    async executar() {
      const h = new Date();
      const docs = await M('TermoVisita').find({ ativo: true, dataVisita: { $gte: new Date(h.getFullYear(), h.getMonth(), h.getDate()) } })
        .select('codigo atividade dataVisita local status turmas').sort({ dataVisita: 1 }).limit(500).lean();
      return {
        visitasFuturas: docs.length,
        porSituacao: agrupar(docs, d => d.status, st => STATUS_VISITA[st] || st),
        proximas: docs.slice(0, 5).map(d => ({ codigo: txt(d.codigo, 30), atividade: txt(d.atividade, 100), data: fmtDia(d.dataVisita), local: txt(d.local, 80), situacao: STATUS_VISITA[d.status] || d.status, turmas: (d.turmas || []).slice(0, 6) }))
      };
    }
  };

  // =========================================================================
  // SUPER ADMIN — visão da ESCOLA INTEIRA (somente leitura)
  // Sem e-mail, CPF, gabarito, respostas ou assinaturas. Listas com limite.
  // =========================================================================
  const GRUPOS_PERFIL = [
    ['Alunos', ['aluno']], ['Professores', ['professor']], ['Administradores', ['admin']],
    ['Super administradores', ['super_admin']], ['Gestão Geral', ['gestao_geral', 'gestao-geral']],
    ['Enfermaria', ['enfermaria']], ['Cozinha', ['cozinha']],
    ['Coordenação de Pátio', ['coordenacao_patio', 'coordenacao-patio']],
    ['Setor Pedagógico', ['setor_pedagogico', 'setor-pedagogico']], ['Supervisão', ['supervisao']],
    ['Psicologia', ['psicologia']], ['Assistência Social', ['assistente_social', 'assistente-social']],
    ['Protagonismo', ['protagonismo']], ['Biblioteca', ['biblioteca']], ['Secretaria', ['secretaria']],
    ['Recepção', ['recepcao']], ['Gestão Administrativa', ['gestao_adm', 'gestao-adm']]
  ];
  const ROTULO_ROLE = {};
  GRUPOS_PERFIL.forEach(([rotulo, roles]) => roles.forEach(r => { ROTULO_ROLE[r] = rotulo; }));
  const escaparRegex = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const provasDaEscola = () => M('Prova').find({})
    .select('titulo turmaId status publicada dataLimite userId').sort({ dataLimite: -1 }).limit(300).lean();
  const turmasDaEscola = () => M('Turma').find({}).select('nome alunos ativa').limit(300).lean();
  const nomesDe = async (idsLista) => {
    const lista = ids(idsLista);
    if (!lista.length) return new Map();
    const us = await M('User').find({ _id: { $in: lista } }).select('nome').lean();
    return new Map(us.map(u => [String(u._id), nomeCurto(u.nome)]));
  };

  const escola = [
    {
      nome: 'escola_resumo',
      descricao: 'SUPER ADMIN: números gerais da escola — total de usuários por perfil, turmas ativas e provas por situação. Use para "quantos alunos/professores temos?", "visão geral da escola", "quantas provas ativas?".',
      parametros: { type: 'object', properties: {}, additionalProperties: false },
      async executar() {
        const agora = new Date();
        const [contagens, turmas, provas] = await Promise.all([
          Promise.all(GRUPOS_PERFIL.map(([rotulo, roles]) => M('User').countDocuments({ role: { $in: roles } }).then(n => [rotulo, n]))),
          turmasDaEscola(), provasDaEscola()
        ]);
        const usuariosPorPerfil = {};
        let total = 0;
        for (const [rotulo, n] of contagens) if (n) { usuariosPorPerfil[rotulo] = n; total += n; }
        const provasPorSituacao = {};
        for (const p of provas) {
          const sit = situacaoProva(p, agora);
          const k = sit.startsWith('rascunho') ? 'rascunho' : sit;
          provasPorSituacao[k] = (provasPorSituacao[k] || 0) + 1;
        }
        return {
          totalUsuarios: total,
          usuariosPorPerfil,
          turmasAtivas: turmas.filter(t => t.ativa !== false).length,
          turmasInativas: turmas.filter(t => t.ativa === false).length,
          provasPorSituacao,
          observacao: provas.length >= 300 ? 'Provas: considerando as 300 mais recentes.' : undefined
        };
      }
    },
    {
      nome: 'escola_turmas',
      descricao: 'SUPER ADMIN: lista as turmas da escola com quantidade de alunos e de provas ativas. Use para "quais turmas existem?", "quantos alunos tem a turma X?".',
      parametros: {
        type: 'object',
        properties: {
          turma: { type: 'string', description: 'Parte do nome da turma (opcional).' },
          incluir_inativas: { type: 'boolean', description: 'true só se pediram turmas inativas também.' },
          limite: { type: 'integer', description: '1 a 40. Padrão 20.' }
        },
        additionalProperties: false
      },
      async executar(args) {
        const agora = new Date();
        const limite = limitar(args.limite, 20, 40);
        const quer = normalizar(args.turma);
        const [turmas, provas] = await Promise.all([turmasDaEscola(), provasDaEscola()]);
        const alvo = turmas.filter(t => (args.incluir_inativas === true || t.ativa !== false) && (!quer || normalizar(t.nome).includes(quer)));
        return {
          totalEncontradas: alvo.length,
          mostrando: Math.min(alvo.length, limite),
          turmas: alvo.slice(0, limite).map(t => ({
            nome: txt(t.nome, 60),
            ativa: t.ativa !== false,
            alunos: Array.isArray(t.alunos) ? t.alunos.length : null,
            provasAtivas: provas.filter(p => String(p.turmaId) === String(t._id) && situacaoProva(p, agora) === 'ativa').length
          }))
        };
      }
    },
    {
      nome: 'escola_provas',
      descricao: 'SUPER ADMIN: lista provas de TODOS os professores, com turma, professor, prazo e quantos alunos já entregaram. Use para "quais provas estão ativas?", "provas do professor X", "provas da turma Y", "provas encerradas".',
      parametros: {
        type: 'object',
        properties: {
          filtro: { type: 'string', enum: ['ativas', 'encerradas', 'rascunhos', 'todas'], description: 'Padrão: ativas.' },
          turma: { type: 'string', description: 'Parte do nome da turma (opcional).' },
          professor: { type: 'string', description: 'Parte do nome do professor (opcional).' },
          limite: { type: 'integer', description: '1 a 15. Padrão 8.' }
        },
        additionalProperties: false
      },
      async executar(args) {
        const agora = new Date();
        const filtro = ['ativas', 'encerradas', 'rascunhos', 'todas'].includes(args.filtro) ? args.filtro : 'ativas';
        const limite = limitar(args.limite, 8, 15);
        const [turmas, provas] = await Promise.all([turmasDaEscola(), provasDaEscola()]);
        const nomeTurma = new Map(turmas.map(t => [String(t._id), t.nome]));
        const nomeProf = await nomesDe(provas.map(p => p[CAMPOS.provaProfessor]));
        const quemTurma = normalizar(args.turma), quemProf = normalizar(args.professor);

        const alvo = provas.filter(p => {
          const sit = situacaoProva(p, agora);
          const okFiltro = filtro === 'todas' || (filtro === 'ativas' && sit === 'ativa')
            || (filtro === 'encerradas' && sit === 'encerrada') || (filtro === 'rascunhos' && sit.startsWith('rascunho'));
          const okTurma = !quemTurma || normalizar(nomeTurma.get(String(p.turmaId))).includes(quemTurma);
          const okProf = !quemProf || normalizar(nomeProf.get(String(p[CAMPOS.provaProfessor]))).includes(quemProf);
          return okFiltro && okTurma && okProf;
        });

        const pagina = alvo.slice(0, limite);
        const estados = pagina.length ? await estadoDosAlunos({ $in: pagina.map(p => p._id) }) : new Map();
        const contagem = new Map();
        for (const e of estados.values()) if (e.entregue) contagem.set(e.provaId, (contagem.get(e.provaId) || 0) + 1);

        return {
          totalEncontradas: alvo.length,
          mostrando: pagina.length,
          provas: pagina.map(p => ({
            titulo: txt(p.titulo),
            turma: txt(nomeTurma.get(String(p.turmaId)), 60) || null,
            professor: nomeProf.get(String(p[CAMPOS.provaProfessor])) || null,
            situacao: situacaoProva(p, agora),
            prazoFinal: fmtData(p.dataLimite) || 'sem prazo definido',
            entregas: contagem.get(String(p._id)) || 0
          }))
        };
      }
    },
    {
      nome: 'escola_situacao_prova',
      descricao: 'SUPER ADMIN: andamento de UMA prova de qualquer professor — quantos alunos entregaram, estão fazendo, não iniciaram, aguardam correção e a média. Pode listar quem não entregou. Use para "como está a prova X?", "quem ainda não fez a prova Y?".',
      parametros: {
        type: 'object',
        properties: {
          prova: { type: 'string', description: 'Parte do título da prova.' },
          turma: { type: 'string', description: 'Parte do nome da turma, para desempatar (opcional).' },
          listar_pendentes: { type: 'boolean', description: 'true só se pediram para saber QUEM ainda não entregou.' }
        },
        required: ['prova'],
        additionalProperties: false
      },
      async executar(args) {
        const busca = normalizar(args.prova);
        if (!busca) return { erro: 'Informe o nome da prova.' };
        const agora = new Date();
        const [turmas, provas] = await Promise.all([turmasDaEscola(), provasDaEscola()]);
        const nomeTurma = new Map(turmas.map(t => [String(t._id), t.nome]));
        const quemTurma = normalizar(args.turma);
        const achadas = provas.filter(p => normalizar(p.titulo).includes(busca)
          && (!quemTurma || normalizar(nomeTurma.get(String(p.turmaId))).includes(quemTurma)));

        if (!achadas.length) return { erro: 'Nenhuma prova com esse nome.', provasRecentes: provas.slice(0, 5).map(p => txt(p.titulo)) };
        if (achadas.length > 1) {
          return {
            ambiguo: true,
            instrucao: 'Peça para escolher uma das opções (pode informar a turma).',
            opcoes: achadas.slice(0, 6).map(p => `${txt(p.titulo)} (${txt(nomeTurma.get(String(p.turmaId)), 40) || 'sem turma'}, ${situacaoProva(p, agora)})`)
          };
        }

        const prova = achadas[0];
        const [turma, extra, estados, prof] = await Promise.all([
          prova.turmaId ? M('Turma').findById(prova.turmaId).select('nome alunos').lean() : null,
          M('Prova').findById(prova._id).select('alunosAtribuidos').lean(),
          estadoDosAlunos(prova._id),
          nomesDe([prova[CAMPOS.provaProfessor]])
        ]);
        const atribuidos = ids((extra && extra.alunosAtribuidos) || []);
        const alunosIds = atribuidos.length ? atribuidos : ids((turma && turma.alunos) || []);

        let entregues = 0, andamento = 0, aguardando = 0, anuladas = 0;
        const notas = [], naoEntregaram = [];
        for (const id of alunosIds) {
          const e = estados.get(`${prova._id}|${id}`);
          if (e && e.entregue) {
            entregues++;
            if (e.aguardandoCorrecao) aguardando++;
            else if (typeof e.nota === 'number') notas.push(e.nota);
          } else {
            if (e && e.andamento) andamento++;
            else if (e && e.anulada) anuladas++;
            naoEntregaram.push({ id, andamento: !!(e && e.andamento), anulada: !!(e && e.anulada) });
          }
        }

        const resposta = {
          prova: txt(prova.titulo),
          turma: txt(turma && turma.nome, 60) || null,
          professor: prof.get(String(prova[CAMPOS.provaProfessor])) || null,
          situacao: situacaoProva(prova, agora),
          prazoFinal: fmtData(prova.dataLimite) || 'sem prazo definido',
          totalAlunos: alunosIds.length,
          entregaram: entregues,
          fazendoAgora: andamento,
          provasAnuladas: anuladas,
          naoIniciaram: alunosIds.length - entregues - andamento - anuladas,
          aguardandoCorrecao: aguardando,
          mediaDasNotasDefinitivas: notas.length ? Number((notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(2)) : null,
          qtdNaMedia: notas.length
        };
        if (args.listar_pendentes === true && naoEntregaram.length) {
          const users = await M('User').find({ _id: { $in: naoEntregaram.map(n => n.id).slice(0, 40) } }).select('nome').lean();
          const info = new Map(naoEntregaram.map(n => [n.id, n]));
          resposta.alunosQueNaoEntregaram = users.map(u => {
            const n = info.get(String(u._id));
            return nomeCurto(u.nome) + (n && n.andamento ? ' (fazendo agora)' : n && n.anulada ? ' (prova anulada)' : '');
          });
          if (naoEntregaram.length > 40) resposta.observacao = `Lista cortada: mostrando 40 de ${naoEntregaram.length}.`;
        }
        return resposta;
      }
    },
    {
      nome: 'escola_buscar_pessoa',
      descricao: 'SUPER ADMIN: procura uma pessoa pelo nome e informa o perfil e a turma (sem e-mail, CPF ou telefone). Use para "quem é fulano?", "em que turma está a aluna X?".',
      parametros: {
        type: 'object',
        properties: { nome: { type: 'string', description: 'Pelo menos 3 letras do nome.' } },
        required: ['nome'],
        additionalProperties: false
      },
      async executar(args) {
        const nome = String(args.nome || '').trim();
        if (nome.length < 3) return { erro: 'Informe pelo menos 3 letras do nome.' };
        const users = await M('User').find({ nome: new RegExp(escaparRegex(nome), 'i') }).select('nome role turmaId').limit(8).lean();
        if (!users.length) return { total: 0, pessoas: [] };
        const turmas = await M('Turma').find({ _id: { $in: ids(users.map(u => u.turmaId)) } }).select('nome').lean();
        const nomeTurma = new Map(turmas.map(t => [String(t._id), t.nome]));
        return {
          total: users.length,
          observacao: users.length >= 8 ? 'Mostrando as 8 primeiras; peça um nome mais completo para refinar.' : undefined,
          pessoas: users.map(u => ({
            nome: txt(u.nome, 80),
            perfil: ROTULO_ROLE[String(u.role || '').toLowerCase()] || txt(u.role, 30) || null,
            turma: txt(nomeTurma.get(String(u.turmaId)), 60) || null
          }))
        };
      }
    }
  ];

  // =========================================================================
  // REGISTRO: papel (user.role, normalizado) -> ferramentas
  // Chave = papel em minúsculas, sem acento, com "-" trocado por "_"
  // ('assistente-social' e 'gestao-adm' do User.js caem em assistente_social / gestao_adm).
  // `comuns` (cardápio, notificações e agenda PRÓPRIAS) vão para todo papel.
  // Equipe (não-aluno) também recebe `meus_tablets`.
  // ❌ Nunca expostos: FaceID, BiometriaSistema, WebAuthnCredential, PushSubscription,
  //    PushSettings, PermissaoModulo, HistoricoConexao, PerfilParticipante,
  //    MatriculaAutorizada, ImagemQuestao, AuditoriaVisita, AcompanhamentoCompartilhado,
  //    SessaoAssinatura (assinaturas), Voto e Candidato.votos (sigilo do voto),
  //    GestaoProfessor (CPF/RH).
  // =========================================================================
  const comuns = [cardapio, notificacoes, agenda];
  const comAluno = (...tools) => [...tools, ...comuns];
  const com = (...tools) => [...tools, ...comuns, meusTablets];

  const REGISTRO = {
    aluno: comAluno(...aluno, bibliotecaStatus, clubesEInscricoes, meuClube, minhaInscricaoAcolhimento, minhaAlimentacao, meuTutor),
    professor: com(...professor, meusProtocolos, minhasSubstituicoes, minhasTutorias, meusTermos),
    biblioteca: com(bibliotecaResumo, bibliotecaStatus),
    enfermaria: com(...enfermaria),
    psicologia: com(...psicologia),
    supervisao: com(...supervisao),
    assistente_social: com(...assistenteSocial),
    gestao_geral: com(...gestaoGeral, rodizioTurmas, termosResumo),
    secretaria: com(...secretaria, declaracoesPendentes),
    protagonismo: com(clubesEInscricoes, inscricoesClubesResumo, acolhedoresResumo, aniversariantes, atendimentosProtagonismo, tutoresResumo),
    cozinha: com(feedbackRefeicoes, refeicoesResumo, rodizioTurmas),
    setor_pedagogico: com(protocolosResumo, provasAdaptadas, substituicoesResumo, atrasosProfessoresResumo),
    // Só o comum (nada de dados de setor):
    admin: com(), super_admin: com(), recepcao: com(), coordenacao_patio: com(), gestao_adm: com()
  };

  // 🆕 SUPER ADMIN: acesso a TUDO que existe — todos os setores + a visão da escola inteira.
  // (Ferramentas "só do próprio usuário" de aluno/professor ficam de fora: para o super admin
  //  devolveriam dados vazios. No lugar delas há as ferramentas escola_*.)
  const SETORES_DO_SUPER_ADMIN = ['biblioteca', 'enfermaria', 'psicologia', 'supervisao', 'assistente_social', 'gestao_geral',
                                  'secretaria', 'protagonismo', 'cozinha', 'setor_pedagogico', 'coordenacao_patio', 'recepcao', 'gestao_adm'];
  (function montarSuperAdmin() {
    const vistas = new Map();
    [...escola, ...SETORES_DO_SUPER_ADMIN.flatMap(k => REGISTRO[k] || [])].forEach(f => { if (!vistas.has(f.nome)) vistas.set(f.nome, f); });
    REGISTRO.super_admin = [...vistas.values()];
  })();

  function ferramentasDoPapel(role) {
    return REGISTRO[normalizar(role).replace(/[\s-]+/g, '_')] || [];
  }

  /** Definições no formato "tools" da API (o que a IA enxerga). */
  // Para quem tem MUITAS ferramentas (super admin), manda à IA só as relevantes para a pergunta
  // (menos tokens por mensagem). A execução continua validando contra a lista COMPLETA do papel.
  const PALAVRAS_FRACAS = new Set(['qual', 'quais', 'quantos', 'quantas', 'como', 'esta', 'estao', 'tenho', 'temos', 'sobre', 'para',
    'pelo', 'pela', 'minha', 'meus', 'todos', 'todas', 'hoje', 'mais', 'menos', 'muito', 'alguma', 'algum', 'existe', 'existem', 'quero', 'preciso']);
  function filtrarPorRelevancia(lista, dica) {
    const palavras = [...new Set(normalizar(dica).split(/[^a-z0-9]+/)
      .filter(w => w.length >= 4 && !PALAVRAS_FRACAS.has(w))
      .map(w => (w.length >= 6 ? w.slice(0, 5) : w)))];
    const fixas = lista.filter(f => f.nome.startsWith('escola_'));
    const relevantes = lista.filter(f => !f.nome.startsWith('escola_'))
      .map(f => {
        const alvo = normalizar(`${f.nome.replace(/_/g, ' ')} ${f.descricao}`);
        return { f, pts: palavras.reduce((s, w) => s + (alvo.includes(w) ? 1 : 0), 0) };
      })
      .filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 18).map(x => x.f);
    // pergunta de seguimento sem palavra-chave (ex.: consegue consultar?): manda TODAS as ferramentas
    if (!relevantes.length) return lista;
    return [...fixas, ...relevantes];
  }

  function definicoesPara(role, dica) {
    let lista = ferramentasDoPapel(role);
    if (dica && lista.length > 20) lista = filtrarPorRelevancia(lista, dica);
    return lista.map(f => ({
      type: 'function',
      function: { name: f.nome, description: lista.length > 20 ? String(f.descricao).slice(0, 170) : f.descricao, parameters: f.parametros }
    }));
  }

  /**
   * Executa uma ferramenta. SEMPRE valida que ela pertence ao papel do usuário
   * (a IA só "conhece" as dele, mas não confiamos nisso).
   * Retorna uma string JSON (o que vai de volta para a IA).
   */
  async function executar(nome, argsJson, auth) {
    if (!auth || !auth.userId) return JSON.stringify({ erro: 'Usuário não autenticado.' });
    const ferramenta = ferramentasDoPapel(auth.role).find(f => f.nome === nome);
    if (!ferramenta) return JSON.stringify({ erro: 'Consulta indisponível para este perfil.' });

    let args = {};
    try { args = argsJson ? JSON.parse(argsJson) : {}; } catch (e) { args = {}; }
    if (!args || typeof args !== 'object' || Array.isArray(args)) args = {};

    try {
      const resultado = await ferramenta.executar(args, auth);
      console.log(`🔧 Chatbot tool: ${nome} | user ${auth.userId} (${auth.role})`);
      return JSON.stringify(resultado).slice(0, 8000);
    } catch (error) {
      console.error(`❌ Chatbot tool ${nome} falhou:`, error.message);
      return JSON.stringify({ erro: 'Não foi possível consultar esses dados agora.' });
    }
  }


  // =========================================================================
  // 🆕 CONSULTA DIRETA (SEM IA)
  // Perguntas de dados ("quantos...", "como estão...", "tenho...") são respondidas
  // direto do banco: reconhece o assunto, chama a ferramenta e formata o resultado.
  // Se não reconhecer, devolve null e o chatbot segue o fluxo normal (IA).
  // =========================================================================
  const PALAVRAS = {
    aprovacao: 'aprovação', concluidas: 'concluídas', ha: 'há', ate: 'até', questoes: 'questões', situacao: 'situação', avaliacoes: 'avaliações', inscricoes: 'inscrições',
    inscricao: 'inscrição', observacao: 'observação', notificacoes: 'notificações', pendencias: 'pendências',
    substituicoes: 'substituições', refeicoes: 'refeições', refeicao: 'refeição', providencia: 'providência',
    providencias: 'providências', nao: 'não', horario: 'horário', periodo: 'período', media: 'média', medio: 'médio',
    eleicao: 'eleição', lider: 'líder', proximas: 'próximas', tambem: 'também', declaracoes: 'declarações',
    autorizacao: 'autorização', remarcacoes: 'remarcações', codigo: 'código', titulo: 'título', duracao: 'duração',
    ultimas: 'últimas', usuarios: 'usuários', usuario: 'usuário', atendimentos: 'atendimentos', responsavel: 'responsável',
    responsaveis: 'responsáveis', alimentacao: 'alimentação', definitivas: 'definitivas', anuladas: 'anuladas',
    iniciaram: 'iniciaram', correcao: 'correção', visitantes: 'visitantes', emprestados: 'emprestados', tutoria: 'tutoria',
    vagas: 'vagas', espera: 'espera', rodizio: 'rodízio', gestao: 'gestão', assistencia: 'assistência', unica: 'única',
    ativas: 'ativas', atribuidos: 'atribuídos', acolhimento: 'acolhimento', cardapio: 'cardápio', lancamento: 'lançamento',
    atraso: 'atraso', minutos: 'minutos', professores: 'professores', distintos: 'distintos', total: 'total'
  };
  const rotuloChave = (k) => cap1(String(k).replace(/([A-Z])/g, ' $1').toLowerCase().split(/[\s_]+/).filter(Boolean).map(w => PALAVRAS[w] || w).join(' '));
  function cap1(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  const vazioV = (v) => v === null || v === undefined || v === '';
  const fmtPrim = (v) => (v === true ? 'sim' : v === false ? 'não' : String(v));

  function linhaItem(it) {
    if (it === null || typeof it !== 'object') return fmtPrim(it);
    if (Object.keys(it).length === 2 && 'nome' in it && 'total' in it) return `${it.nome}: ${it.total}`;
    const partes = [];
    Object.keys(it).forEach((k, i) => {
      const v = it[k];
      if (vazioV(v) || (Array.isArray(v) && !v.length)) return;
      const s = Array.isArray(v) ? v.map(fmtPrim).join(', ') : (typeof v === 'object' ? Object.entries(v).filter(([, x]) => !vazioV(x)).map(([a, x]) => `${rotuloChave(a)} ${fmtPrim(x)}`).join(', ') : fmtPrim(v));
      partes.push(i === 0 ? s : `${rotuloChave(k)}: ${s}`);
    });
    return partes.join(' · ');
  }

  const CHAVES_NOTA = ['aviso', 'observacao', 'instrucao'];
  function fmtObjeto(obj, nivel = 0) {
    const pad = '  '.repeat(nivel);
    const linhas = [];
    for (const [k, v] of Object.entries(obj)) {
      if (vazioV(v) || CHAVES_NOTA.includes(k)) continue;
      const r = rotuloChave(k);
      if (Array.isArray(v)) {
        if (!v.length) { linhas.push(`${pad}• ${r}: nenhum`); continue; }
        if (v.every(x => x === null || typeof x !== 'object')) { linhas.push(`${pad}• ${r}: ${v.map(fmtPrim).join(', ')}`); continue; }
        linhas.push(`${pad}• ${r}:`);
        v.forEach(x => linhas.push(`${pad}  - ${linhaItem(x)}`));
      } else if (typeof v === 'object') {
        linhas.push(`${pad}• ${r}:`);
        linhas.push(...fmtObjeto(v, nivel + 1));
      } else {
        linhas.push(`${pad}• ${r}: ${fmtPrim(v)}`);
      }
    }
    return linhas;
  }

  function formatarResultado(titulo, r) {
    if (!r || typeof r !== 'object') return null;
    if (r.erro && !r.provasRecentes) return `⚠️ ${r.erro}`;
    if (r.ambiguo) return `🤔 Encontrei mais de uma opção. Qual delas?\n\n- ${(r.opcoes || []).join('\n- ')}`;
    const notas = CHAVES_NOTA.filter(k => k !== 'instrucao' && r[k]).map(k => `ℹ️ ${r[k]}`);
    const corpo = fmtObjeto(r).join('\n');
    return [titulo, corpo || 'Nenhum dado encontrado.', ...notas].join('\n\n').replace(/\n\n(ℹ️)/, '\n\n$1');
  }

  // ---- reconhecimento do pedido ----
  const COMO_FAZER = /como (eu )?(faco|fazer|posso|registr|cri|cadastr|ger|adicion|edit|exclu|funciona|usar|configur|imprim|finaliz|remarc)|onde (fica|eu|clico|acho)|passo a passo|o que (e |significa|posso|da pra)|para que serve|me explica|explique/;
  const PEDIDO_DE_DADOS = /(quant|qual\b|quais|quem|tenho|temos|\btem\b|\bha\b|existe|como (esta|estao|anda|andam|foi|foram)|situacao|resumo|total|lista|mostr|\bver\b|consult|status|\bja\b|pendente|hoje|semana|ontem|amanha|aberto|aberta)/;

  function periodoDe(n) {
    const a = n.match(/\b(20\d\d)\b/);
    if (a) return { periodo: 'ano', ano: parseInt(a[1], 10) };
    if (/\bano\b|neste ano|este ano/.test(n)) return { periodo: 'ano' };
    if (/\bmes\b|30 dias|mensal|ultimos 30/.test(n)) return { periodo: '30dias' };
    if (/semana|7 dias|semanal/.test(n)) return { periodo: '7dias' };
    return { periodo: 'hoje' };
  }
  const filtroDe = (n) => ({
    filtro: /encerrad|conclu|passad|finalizad/.test(n) ? 'encerradas' : /rascunho/.test(n) ? 'rascunhos' : /\btodas\b/.test(n) ? 'todas' : 'ativas'
  });

  const R = (tool, titulo, re, args) => ({ tool, titulo, re, args });

  const ROTAS_ANTES = [
    R('atrasos_professores_resumo', '⏰ Atrasos de professores', /atras.*professor|professor.*atras/, periodoDe),
    R('atrasos_alunos', '⏰ Atrasos de alunos', /atras/, periodoDe)
  ];

  const ROTAS = [
    // ----- dados do próprio usuário -----
    R('cardapio_do_dia', '🍽️ Cardápio', /cardapio|merenda|o que (tem|vai ter|vao servir|serve)/, (n) => (/amanha/.test(n) ? { data: isoDia(new Date(Date.now() + 86400000)) } : {})),
    R('minhas_notificacoes', '🔔 Suas notificações', /notifica/, (n) => ({ incluir_lidas: /todas|lidas/.test(n) && !/nao lidas/.test(n) })),
    R('minha_agenda', '📅 Sua agenda', /agenda|compromisso|reuniao|calendario|evento/, (n) => ({ dias: /amanha/.test(n) ? 2 : /\bmes\b/.test(n) ? 30 : /semana/.test(n) ? 7 : /hoje/.test(n) ? 1 : 7 })),
    // ----- aluno -----
    R('minha_inscricao_acolhimento', '🤝 Sua inscrição no acolhimento', /fui aprovad|minha inscricao|sou acolhedor|meu acolhimento/),
    R('minhas_provas_pendentes', '📝 Suas provas pendentes', /prova.*(pendente|fazer|aberta)|pendente.*prova|tenho prova|pra fazer|para fazer|prazo/),
    R('minhas_notas', '⭐ Seus resultados', /\bnotas?\b|resultado|saiu/),
    R('minha_turma', '🏫 Sua turma', /(minha|qual|em que|que) turma|turma (eu|sou)/),
    R('minha_alimentacao', '🍽️ Sua alimentação', /almoc|refei|lanche|rodizio|comer|comi\b/),
    R('meu_tutor', '👨‍🏫 Seu tutor', /\btutor/),
    R('meu_clube', '🎯 Seu clube', /(meu|qual|em que) clube/),
    // ----- professor -----
    R('minhas_substituicoes', '🔄 Suas substituições', /substitui/),
    R('minhas_tutorias', '👨‍🏫 Suas tutorias', /tutor/),
    R('meus_protocolos_de_prova', '📄 Seus protocolos de prova', /protocolo/),
    R('meus_termos_de_visita', '🚌 Seus termos de visita', /termo|visita|saida/),
    R('minhas_provas', '📚 Suas provas', /prova/, filtroDe),
    R('minhas_turmas', '🏫 Suas turmas', /turma|quantos alunos/),
    R('meus_tablets', '📱 Seus tablets', /tablet/),
    // ----- escola inteira (super admin) -----
    R('escola_resumo', '📊 Visão geral da escola', /(quantos|quantas|total).*(aluno|professor|usuario|turma|prova)|visao geral|resumo (da escola|geral)|escola/),
    R('escola_provas', '📚 Provas da escola', /prova/, filtroDe),
    R('escola_turmas', '🏫 Turmas da escola', /turma/),
    // ----- setores -----
    R('biblioteca_status', '📚 Biblioteca', /biblioteca.*(aberta|fechada|horario|fecha|abre)|(aberta|fechada|horario|fecha|abre).*biblioteca/),
    R('biblioteca_resumo', '📚 Biblioteca', /biblioteca|visitas/, (n) => ({ ...periodoDe(n), listar_em_visita: /quem (esta|ta|estao)/.test(n) })),
    R('autorizacoes_pendentes_visto', '📋 Aguardando visto da secretaria', /autoriza|justificativa|segunda chamada|visto|uniforme/, (n) => ({ listar: /lista|liste|quais|mostr/.test(n) })),
    R('declaracoes_pendentes_impressao', '🖨️ Declarações pendentes de impressão', /declara/),
    R('feedback_refeicoes', '⭐ Avaliação das refeições', /feedback|avalia|gostaram|satisfa|comentario|sugest|nota.*(refei|almoc|lanche)/, (n) => ({ ...periodoDe(n), incluir_comentarios: /comentario|sugest|acharam|disseram/.test(n) })),
    R('refeicoes_resumo', '🍽️ Refeições servidas', /refei|almoc|lanche|comeram/, periodoDe),
    R('rodizio_turmas', '🔄 Rodízio de almoço', /rodizio/),
    R('protocolos_prova_resumo', '📄 Protocolos de provas', /protocolo|recebimento.*prova/, periodoDe),
    R('provas_adaptadas', '♿ Provas adaptadas', /adaptad/),
    R('substituicoes_resumo', '🔄 Substituições de professores', /substitui/, periodoDe),
    R('acolhedores_resumo', '🤝 Inscrições de acolhedores', /acolhedor|inscri.*acolh|acolh.*inscri/),
    R('inscricoes_clubes_resumo', '🎯 Inscrições nos clubes', /inscri.*clube|clube.*inscri|lista de espera/),
    R('clubes_e_inscricoes', '🎯 Protagonismo: clubes, eleição e acolhimento', /clube|eleicao|lider|acolhimento|vagas|inscri/),
    R('aniversariantes', '🎂 Aniversariantes', /aniversari|faz anos/, (n) => ({ quando: /semana/.test(n) ? 'semana' : /\bmes\b/.test(n) ? 'mes' : 'hoje' })),
    R('tutores_resumo', '👨‍🏫 Tutoria', /tutor/),
    R('termos_de_visita_resumo', '🚌 Visitas e saídas pedagógicas', /visita|termo|saida/),
    R('atendimentos_protagonismo_resumo', '📊 Atendimentos do Protagonismo', /protagonismo.*atendiment|atendiment.*protagonismo/, periodoDe)
  ];

  // setor citado na pergunta -> par de ferramentas (resumo / pendências)
  const SETORES = [
    ['supervisao', /supervis/, 'Supervisão'], ['psicologia', /psicolog/, 'Psicologia'],
    ['assistente_social', /assistente social|servico social|assistencia social/, 'Assistência Social'],
    ['enfermaria', /enfermaria|enfermeir/, 'Enfermaria'], ['gestao_geral', /gestao geral/, 'Gestão Geral']
  ];
  // setor "padrão" de cada papel (para "quantos atendimentos hoje?" sem citar o setor)
  const SETOR_DO_PAPEL = { supervisao: 'supervisao', psicologia: 'psicologia', assistente_social: 'assistente_social', enfermaria: 'enfermaria', gestao_geral: 'gestao_geral' };
  const PENDENCIA = /pendenc|24h|24 horas|aberto ha|abertos ha|assinatura|remarca|atrasad|antigo/;

  function acharRota(n, role, disp) {
    const tem = (t) => disp.has(t);
    for (const r of ROTAS_ANTES) if (tem(r.tool) && r.re.test(n)) return r;

    // setores de atendimento
    const papel = normalizar(role).replace(/[\s-]+/g, '_');
    let setor = SETORES.find(([, re]) => re.test(n));
    if (!setor && /atendiment|pendenc|assinatura|remarca|24h/.test(n) && SETOR_DO_PAPEL[papel]) setor = SETORES.find(([c]) => c === SETOR_DO_PAPEL[papel]);
    if (setor) {
      const [chave, , nome] = setor;
      const pend = `pendencias_${chave}`, res = `resumo_${chave}`;
      if (PENDENCIA.test(n) && tem(pend)) return R(pend, `⚠️ Pendências — ${nome}`, null, () => ({}));
      if (tem(res)) return R(res, `📊 Atendimentos — ${nome}`, null, periodoDe);
    }
    if (papel === 'protagonismo' && /atendiment/.test(n) && tem('atendimentos_protagonismo_resumo')) return R('atendimentos_protagonismo_resumo', '📊 Atendimentos do Protagonismo', null, periodoDe);

    for (const r of ROTAS) if (tem(r.tool) && r.re.test(n)) return r;
    return null;
  }

  /** Responde perguntas de dados sem IA. Retorna texto, ou null se não for uma consulta reconhecida. */
  async function consultaDireta(mensagem, auth) {
    if (!auth || !auth.userId) return null;
    const n = normalizar(mensagem);
    if (!n || n.length > 200 || COMO_FAZER.test(n) || !PEDIDO_DE_DADOS.test(n)) return null;
    const disp = new Set(ferramentasDoPapel(auth.role).map(f => f.nome));
    const rota = acharRota(n, auth.role, disp);
    if (!rota) return null;
    let resultado;
    try { resultado = JSON.parse(await executar(rota.tool, JSON.stringify(rota.args ? rota.args(n) : {}), auth)); }
    catch (e) { return null; }
    console.log(`⚡ Chatbot consulta direta (sem IA): ${rota.tool} | ${auth.role}`);
    return formatarResultado(rota.titulo, resultado);
  }

  return { definicoesPara, executar, ferramentasDoPapel, consultaDireta };
}

// ---------------------------------------------------------------------------
// Instância padrão: usa os models já registrados pelo server.js
// (mongoose é carregado só na hora de usar)
// ---------------------------------------------------------------------------
function getModelPadrao(nome) {
  const mongoose = require('mongoose');
  return mongoose.models[nome] || require(`./models/${nome}`);
}

const padrao = criarFerramentas(getModelPadrao);

module.exports = padrao;
module.exports.criarFerramentas = criarFerramentas;
module.exports.CAMPOS = CAMPOS;