// ============================================================================
// backend/eventos/routes/avaliadores.js
// Base: /api/eventos/avaliadores
// ============================================================================

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');

let logger = console;
try { logger = require('../../../utils/logger'); } catch (_) {}

const Avaliador = require('../models/Avaliador');
const Evento = require('../models/Evento');
const { authenticateToken, isSuperAdmin, authenticateAvaliador, isCoordenadorEvento } = require('../middlewares/auth-eventos');

// ============================================================
// 👁️ VER COMO (somente super admin)
// ============================================================
const ParticipanteEvento = require('../models/ParticipanteEvento');
const EventoAcessoAdmin = require('../models/EventoAcessoAdmin');
const verComo = require('../services/ver-como');

const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

router.get('/ver-como/usuarios', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const perfil = String(req.query.perfil || '');
        const busca = semAcento(req.query.busca).trim();
        const porPagina = 10;

        let Modelo, filtro, resumo;
        if (perfil === 'participante') {
            Modelo = ParticipanteEvento;
            filtro = { ativo: { $ne: false } };
            resumo = p => ({ _id: p._id, nome: p.nomeCompleto, email: p.getEmail() || '' });
        } else if (perfil === 'coordenador' || perfil === 'avaliador') {
            Modelo = Avaliador;
            // quem é coordenador fica só na aba Coordenador (que também abre o portal de jurado)
            filtro = { status: 'Ativo', isCoordenador: perfil === 'coordenador' ? true : { $ne: true } };
            resumo = a => ({ _id: a._id, nome: a.nomeCompleto, email: a.email });
        } else {
            return res.status(400).json({ success: false, error: 'Perfil inválido.' });
        }

        const ordem = { nomeCompleto: 1, _id: 1 };
        // Com busca é preciso abrir todos (o e-mail do participante é criptografado);
        // sem busca o banco já entrega só a página.
        let filtrados = null;
        if (busca) {
            filtrados = (await Modelo.find(filtro).sort(ordem)).map(resumo)
                .filter(u => semAcento(`${u.nome} ${u.email}`).includes(busca));
        }
        const total = filtrados ? filtrados.length : await Modelo.countDocuments(filtro);
        const paginas = Math.max(1, Math.ceil(total / porPagina));
        const pagina = Math.min(paginas, Math.max(1, parseInt(req.query.pagina, 10) || 1));
        const inicio = (pagina - 1) * porPagina;
        const usuarios = filtrados
            ? filtrados.slice(inicio, inicio + porPagina)
            : (await Modelo.find(filtro).sort(ordem).skip(inicio).limit(porPagina)).map(resumo);

        res.json({ success: true, total, pagina, paginas, usuarios });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.post('/ver-como', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const { perfil, id } = req.body;
        if (!/^[a-f\d]{24}$/i.test(String(id))) return res.status(400).json({ success: false, error: 'Usuário inválido.' });

        let alvo, usuario, nome, email;
        if (perfil === 'participante') {
            alvo = await ParticipanteEvento.findById(id);
            if (!alvo || alvo.ativo === false) return res.status(404).json({ success: false, error: 'Participante não encontrado.' });
            usuario = alvo.toSafeJSON({ incluirSensiveis: true });
            nome = alvo.nomeCompleto;
            email = alvo.getEmail();
        } else if (perfil === 'coordenador' || perfil === 'avaliador') {
            alvo = await Avaliador.findById(id);
            if (!alvo || alvo.status !== 'Ativo' || (perfil === 'coordenador' && !alvo.isCoordenador)) {
                return res.status(404).json({ success: false, error: 'Usuário não encontrado ou ainda não aprovado.' });
            }
            usuario = { ...alvo.toSafeJSON(), senhaTemporaria: false };
            nome = alvo.nomeCompleto;
            email = alvo.email;
        } else {
            return res.status(400).json({ success: false, error: 'Perfil inválido.' });
        }

        const token = verComo.gerarToken({ adminId: req.userId, tipo: perfil, alvoId: alvo._id, email, nome });

        res.json({ success: true, token, usuario, nome });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/ver-como/historico', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const porPagina = 10;
        const filtro = { acao: { $ne: 'abriu a conta' } };
        const total = await EventoAcessoAdmin.countDocuments(filtro);
        const paginas = Math.max(1, Math.ceil(total / porPagina));
        const pagina = Math.min(paginas, Math.max(1, parseInt(req.query.pagina, 10) || 1));
        const itens = await EventoAcessoAdmin.find(filtro).sort({ createdAt: -1, _id: -1 })
            .skip((pagina - 1) * porPagina).limit(porPagina).lean();
        // registros antigos sem nome: busca no registro de abertura da mesma conta
        const nomes = {};
        const aberturas = await EventoAcessoAdmin.find({ alvoId: { $in: itens.map(i => i.alvoId) }, acao: 'abriu a conta' }).lean();
        aberturas.forEach(a => { nomes[a.alvoId] = a.alvoNome; });
        res.json({ success: true, total, pagina, paginas, itens: itens.map(i => ({ ...i, alvoNome: i.alvoNome || nomes[i.alvoId] || '' })) });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================================
// CADASTROS (PÚBLICOS)
// ============================================================
router.post('/cadastro', async (req, res) => {
    try {
        const { nomeCompleto, email, senha } = req.body;
        if (!nomeCompleto || !email || !senha) return res.status(400).json({ success: false, error: 'Preencha todos os campos.' });
        if (senha.length < 6) return res.status(400).json({ success: false, error: 'Senha muito curta.' });

        const emailNormalizado = email.toLowerCase().trim();
        if (await Avaliador.findOne({ email: emailNormalizado })) {
            return res.status(409).json({ success: false, error: 'E-mail já cadastrado.' });
        }

        const novo = new Avaliador({ nomeCompleto: nomeCompleto.trim(), email: emailNormalizado, status: 'Pendente', isCoordenador: false });
        await novo.setSenha(senha);
        await novo.save();
        res.status(201).json({ success: true, message: 'Cadastro realizado! Aguarde a aprovação.' });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.post('/cadastro-coordenador', async (req, res) => {
    try {
        const { nomeCompleto, email, senha } = req.body;
        if (!nomeCompleto || !email || !senha) return res.status(400).json({ success: false, error: 'Preencha todos os campos.' });
        if (senha.length < 6) return res.status(400).json({ success: false, error: 'Senha muito curta.' });

        const emailNormalizado = email.toLowerCase().trim();
        if (await Avaliador.findOne({ email: emailNormalizado })) {
            return res.status(409).json({ success: false, error: 'E-mail já cadastrado.' });
        }

        const novo = new Avaliador({ nomeCompleto: nomeCompleto.trim(), email: emailNormalizado, status: 'Pendente', isCoordenador: true });
        await novo.setSenha(senha);
        await novo.save();
        res.status(201).json({ success: true, message: 'Cadastro realizado! Aguarde a aprovação do Administrador.' });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================================
// LOGIN
// ============================================================
router.post('/login', async (req, res) => {
    try {
        const { email, senha } = req.body;
        if (!email || !senha) {
            return res.status(400).json({ success: false, error: 'Informe e-mail e senha.' });
        }

        const avaliador = await Avaliador.findOne({ email: email.toLowerCase().trim() }).select('+senhaHash');
        if (!avaliador || !(await avaliador.verificarSenha(senha))) {
            return res.status(401).json({ success: false, error: 'E-mail ou senha incorretos.' });
        }
        if (avaliador.status !== 'Ativo') {
            return res.status(403).json({ success: false, error: 'Sua conta ainda não foi aprovada.' });
        }

        avaliador.ultimoAcesso = new Date();
        await avaliador.save();

        const token = jwt.sign(
            { id: avaliador._id, type: 'avaliador_eventos' },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        const safe = avaliador.toSafeJSON();

        res.json({
            success: true,
            token,
            avaliador: {
                ...safe,
                senhaTemporaria: avaliador.senhaTemporaria === true
            },
            precisaTrocarSenha: avaliador.senhaTemporaria === true
        });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================================
// 🔑 TROCA DE SENHA
// ============================================================
router.put('/trocar-senha', authenticateAvaliador, async (req, res) => {
    try {
        if (req.impersonadoPor) {
            return res.status(403).json({ success: false, error: 'A senha só pode ser trocada pelo próprio usuário.' });
        }
        const { senhaAtual, novaSenha } = req.body;

        if (!novaSenha || String(novaSenha).length < 6) {
            return res.status(400).json({ success: false, error: 'A nova senha deve ter no mínimo 6 caracteres.' });
        }

        const av = await Avaliador.findById(req.avaliadorId).select('+senhaHash');
        if (!av) return res.status(404).json({ success: false, error: 'Usuário não encontrado.' });

        const precisaSenhaAtual = av.senhaTemporaria !== true;

        if (precisaSenhaAtual) {
            if (!senhaAtual) {
                return res.status(400).json({ success: false, error: 'Informe a senha atual.' });
            }
            const ok = await av.verificarSenha(String(senhaAtual));
            if (!ok) {
                return res.status(401).json({ success: false, error: 'Senha atual incorreta.' });
            }
        }

        await av.setSenha(String(novaSenha));
        av.senhaTemporaria = false;
        av.senhaTemporariaEm = null;
        av.ultimaTrocaSenha = new Date();
        await av.save();

        logger.info(`🔑 [AVALIADORES] Senha alterada: ${av.email}`);

        res.json({
            success: true,
            mensagem: 'Senha alterada com sucesso.',
            avaliador: {
                _id: av._id,
                nomeCompleto: av.nomeCompleto,
                email: av.email,
                isCoordenador: av.isCoordenador,
                status: av.status,
                senhaTemporaria: false
            }
        });
    } catch (error) {
        logger.error('❌ [AVALIADORES] Erro ao trocar senha:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// ADMIN CRIA USUÁRIO
// ============================================================
router.post('/admin-criar', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const { nomeCompleto, email, senha, isCoordenador } = req.body;
        const emailNormalizado = email.toLowerCase().trim();

        if (await Avaliador.findOne({ email: emailNormalizado })) {
            return res.status(409).json({ success: false, error: 'E-mail já cadastrado.' });
        }

        const novo = new Avaliador({
            nomeCompleto: nomeCompleto.trim(),
            email: emailNormalizado,
            status: 'Ativo',
            isCoordenador: isCoordenador === true
        });
        await novo.setSenha(senha);
        await novo.save();
        res.status(201).json({ success: true, avaliador: novo.toSafeJSON() });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================================
// LISTAGENS
// ============================================================
router.get('/', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const usuarios = await Avaliador.find().sort({ nomeCompleto: 1 });
        res.json({ success: true, avaliadores: usuarios });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/coordenadores-lista', authenticateToken, isSuperAdmin, async (req, res) => {
    try {
        const coordenadores = await Avaliador.find({ isCoordenador: true, status: 'Ativo' }).sort({ nomeCompleto: 1 });
        res.json({ success: true, coordenadores });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

router.get('/coordenador-lista', authenticateAvaliador, isCoordenadorEvento, async (req, res) => {
    try {
        const { eventoId } = req.query;
        if (!eventoId) return res.status(400).json({ success: false, error: 'eventoId obrigatório.' });
        const query = { isCoordenador: false, eventos: eventoId };
        const avaliadores = await Avaliador.find(query).sort({ nomeCompleto: 1 });
        res.json({ success: true, avaliadores });
    } catch (error) { res.status(500).json({ success: false, error: error.message }); }
});

// ============================================================================
// Lista avaliadores cadastrados (Pendentes ou Ativos) que ainda NÃO estão
// vinculados ao evento — usado na busca do coordenador
// ============================================================================
router.get('/coordenador-listar-cadastrados', authenticateAvaliador, async (req, res) => {
    try {
        const { eventoId, busca = '' } = req.query;
        if (!eventoId) {
            return res.status(400).json({ success: false, error: 'eventoId obrigatório.' });
        }

        const evento = await Evento.findById(eventoId).select('coordenadores titulo');
        if (!evento) {
            return res.status(404).json({ success: false, error: 'Evento não encontrado.' });
        }

        const souCoordenador = (evento.coordenadores || [])
            .some(id => String(id) === String(req.avaliadorId));
        if (!souCoordenador) {
            return res.status(403).json({ success: false, error: 'Você não é coordenador deste evento.' });
        }

        // Quem já está vinculado ao evento (para excluir da lista)
        const jaVinculados = await Avaliador.find({ eventos: eventoId }).select('_id');
        const idsVinculados = jaVinculados.map(a => String(a._id));

        const filtro = {
            isCoordenador: { $ne: true },
            _id: { $nin: idsVinculados }
            // Traz Pendentes também
        };
        if (String(busca).trim()) {
            const regex = new RegExp(String(busca).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            filtro.$or = [{ nomeCompleto: regex }, { email: regex }];
        }

        const avaliadores = await Avaliador.find(filtro)
            .select('_id nomeCompleto email status')
            .sort({ nomeCompleto: 1 })
            .limit(60)
            .lean();

        res.json({ success: true, avaliadores });
    } catch (error) {
        logger.error('❌ [AVALIADORES] Erro em /coordenador-listar-cadastrados:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================================
// VINCULAÇÃO
// ============================================================
async function vincularAvaliador(req, res) {
    try {
        const { eventoId, email } = req.body;
        if (!eventoId || !email) {
            return res.status(400).json({ success: false, error: 'eventoId e email são obrigatórios.' });
        }

        const evento = await Evento.findById(eventoId);
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado.' });

        if (req.avaliadorId && req.avaliador) {
            const isCriador = evento.criadoPor && evento.criadoPor.toString() === req.avaliadorId;
            const isCoord = evento.coordenadores && evento.coordenadores.some(id => id.toString() === req.avaliadorId);
            if (!isCriador && !isCoord) {
                return res.status(403).json({ success: false, error: 'Você não tem permissão para vincular avaliadores neste evento.' });
            }
        }

        const avaliador = await Avaliador.findOne({ email: email.toLowerCase().trim() });
        if (!avaliador) return res.status(404).json({ success: false, error: 'Avaliador não encontrado. Verifique o e-mail.' });

        if (!avaliador.eventos) avaliador.eventos = [];

        if (!avaliador.eventos.some(id => id.toString() === String(eventoId))) {
            avaliador.eventos.push(eventoId);
            await avaliador.save();
            logger.info(`✅ [AVALIADORES] ${avaliador.nomeCompleto} (${avaliador.email}) vinculado ao evento "${evento.titulo}"`);
            return res.json({ success: true, message: 'Avaliador vinculado com sucesso!', jaExistia: false });
        } else {
            return res.json({ success: true, message: 'Avaliador já estava vinculado a este evento.', jaExistia: true });
        }
    } catch (error) {
        logger.error('❌ [AVALIADORES] Erro em /vincular:', error);
        res.status(500).json({ success: false, error: error.message });
    }
}
router.post('/vincular', authenticateToken, isSuperAdmin, vincularAvaliador);
router.post('/coordenador-vincular', authenticateAvaliador, isCoordenadorEvento, vincularAvaliador);

// ============================================================
// DESVINCULAÇÃO
// ============================================================
async function desvincularAvaliador(req, res) {
    try {
        const { eventoId, avaliadorId } = req.body;
        if (!eventoId || !avaliadorId) {
            return res.status(400).json({ success: false, error: 'eventoId e avaliadorId são obrigatórios.' });
        }

        const avaliador = await Avaliador.findById(avaliadorId);
        if (!avaliador) return res.status(404).json({ success: false, error: 'Avaliador não encontrado.' });

        avaliador.eventos = (avaliador.eventos || []).filter(id => id.toString() !== String(eventoId));
        await avaliador.save();

        const evento = await Evento.findById(eventoId);
        if (evento && evento.coordenadores) {
            const antes = evento.coordenadores.length;
            evento.coordenadores = evento.coordenadores.filter(id => id.toString() !== String(avaliadorId));
            if (evento.coordenadores.length !== antes) {
                await evento.save();
            }
        }

        logger.info(`🗑️ [AVALIADORES] ${avaliador.nomeCompleto} desvinculado do evento ${eventoId}`);
        res.json({ success: true, message: 'Avaliador desvinculado.' });
    } catch (error) {
        logger.error('❌ [AVALIADORES] Erro em /desvincular:', error);
        res.status(500).json({ success: false, error: error.message });
    }
}
router.post('/desvincular', authenticateToken, isSuperAdmin, desvincularAvaliador);
router.post('/coordenador-desvincular', authenticateAvaliador, isCoordenadorEvento, desvincularAvaliador);

// ============================================================
// APROVAÇÃO
// ============================================================
async function aprovarUsuario(req, res) {
    try {
        const avaliador = await Avaliador.findByIdAndUpdate(req.params.id, { status: 'Ativo' }, { new: true });
        if (!avaliador) return res.status(404).json({ success: false, error: 'Avaliador não encontrado.' });
        res.json({ success: true, avaliador });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
}
router.put('/:id/aprovar', authenticateToken, isSuperAdmin, aprovarUsuario);

// 🔥 ROTA CORRIGIDA: Coordenador aprova e já vincula ao evento dele
router.put('/coordenador-aprovar/:id', authenticateAvaliador, async (req, res) => {
    try {
        const { eventoId } = req.body;
        if (!eventoId) {
            return res.status(400).json({ success: false, error: 'eventoId é obrigatório para aprovar via coordenador.' });
        }

        // 1. Valida se o evento existe e se o usuário logado é coordenador DELE
        const evento = await Evento.findById(eventoId);
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado.' });

        const souCoordenador = (evento.coordenadores || []).some(id => String(id) === String(req.avaliadorId));
        if (!souCoordenador) {
            return res.status(403).json({ success: false, error: 'Você não é coordenador deste evento.' });
        }

        // 2. Atualiza o status do avaliador para Ativo
        const avaliador = await Avaliador.findById(req.params.id);
        if (!avaliador) return res.status(404).json({ success: false, error: 'Avaliador não encontrado.' });
        if (avaliador.isCoordenador) {
            return res.status(403).json({ success: false, error: 'Contas de coordenador só podem ser aprovadas pelo administrador.' });
        }
        if (avaliador.status === 'Bloqueado' || avaliador.status === 'Inativo') {
            return res.status(403).json({ success: false, error: 'Conta desativada pelo administrador.' });
        }

        avaliador.status = 'Ativo';

        // 3. Já vincula o avaliador ao evento automaticamente
        if (!avaliador.eventos) avaliador.eventos = [];
        if (!avaliador.eventos.some(id => String(id) === String(eventoId))) {
            avaliador.eventos.push(eventoId);
        }

        await avaliador.save();
        
        logger.info(`✅ [AVALIADORES] ${avaliador.nomeCompleto} APROVADO e VINCULADO ao evento "${evento.titulo}" pelo coordenador.`);

        res.json({ success: true, avaliador, message: 'Avaliador aprovado e vinculado com sucesso!' });
    } catch (e) {
        logger.error('❌ [AVALIADORES] Erro em coordenador-aprovar:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// ============================================================
// 🔥 Lista avaliadores vinculados ao evento (para atribuição manual)
// ============================================================
router.get('/por-evento/:eventoId', authenticateAvaliador, async (req, res) => {
    try {
        const { eventoId } = req.params;
        const evento = await Evento.findById(eventoId);
        if (!evento) return res.status(404).json({ success: false, error: 'Evento não encontrado' });

        const souCoordenador = (evento.coordenadores || []).some(id => String(id) === String(req.avaliadorId));
        if (!souCoordenador) {
            return res.status(403).json({ success: false, error: 'Acesso negado' });
        }

        const avaliadores = await Avaliador.find({
            eventos: eventoId,
            status: 'Ativo',
            isCoordenador: false
        }).select('nomeCompleto email').sort({ nomeCompleto: 1 });

        res.json({ success: true, avaliadores });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;