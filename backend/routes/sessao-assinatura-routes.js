// backend/routes/sessao-assinatura-routes.js
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');

function getUser() { return require('../models/User'); }
function getSessao() { return require('../models/SessaoAssinatura'); }

// ============================================
// MIDDLEWARES
// ============================================
const authenticateToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) return res.status(401).json({ success: false, error: 'Token não fornecido.' });
    
    jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
        if (err) return res.status(403).json({ success: false, error: 'Token inválido.' });
        
        try {
            const User = getUser();
            const user = await User.findById(decoded.id).select('email nome role');
            if (!user) return res.status(404).json({ success: false, error: 'Usuário não encontrado' });
            
            req.userId = user._id;
            req.userRole = user.role;
            req.userNome = user.nome;
            next();
        } catch (dbError) {
            return res.status(500).json({ success: false, error: 'Erro ao autenticar' });
        }
    });
};

const verificarGestaoGeral = (req, res, next) => {
    const allowedRoles = [
        'gestao_geral', 'gestao-geral', 'super_admin', 'super-admin', 'admin',
        'setor_pedagogico', 'setor-pedagogico', 'psicologia', 'psicologo', 'psicologa',
        'assistente_social', 'assistente-social', 'supervisao', 'supervisão', 'biblioteca',
        'protagonismo',
        'professor'
    ];
    
    if (!allowedRoles.includes(req.userRole)) {
        console.warn(`⚠️ Acesso negado em /sessoes-assinatura para role: "${req.userRole}"`);
        return res.status(403).json({ 
            success: false, 
            error: `Acesso negado. Role "${req.userRole}" não autorizada.`,
            roleRecebida: req.userRole,
            rolesPermitidas: allowedRoles
        });
    }
    next();
};

// ============================================
// SIGILO ENTRE SETORES
// Sessões destes tipos só aparecem para quem as criou ou para o próprio setor.
// ============================================
const SETORES_SIGILOSOS = {
    supervisao: ['supervisao', 'supervisão'],
    psicologia: ['psicologia', 'psicologo', 'psicologa'],
    assistente_social: ['assistente_social', 'assistente-social']
};

const TIPOS_SIGILOSOS = Object.keys(SETORES_SIGILOSOS)
    .flatMap(setor => [setor, `${setor}_participante`]);

function podeAcessarSessao(sessao, req) {
    if (!TIPOS_SIGILOSOS.includes(sessao.tipo)) return true;
    if (sessao.criadoPor && String(sessao.criadoPor) === String(req.userId)) return true;
    const setor = sessao.tipo.replace(/_participante$/, '');
    return SETORES_SIGILOSOS[setor].includes(req.userRole);
}

// Filtro do MongoDB equivalente a podeAcessarSessao
function filtroPendentes(req) {
    const tiposOcultos = TIPOS_SIGILOSOS.filter(tipo => !podeAcessarSessao({ tipo }, req));
    return {
        status: 'aguardando',
        $or: [{ tipo: { $nin: tiposOcultos } }, { criadoPor: req.userId }]
    };
}

const TIPOS_VALIDOS = [
    'autorizacao', 'justificativa', 'segunda_chamada', 'atraso', 'atraso_aluno',
    'uniforme', 'atendimento', 'atendimento_aluno',
    'atendimento_protagonismo',
    'psicologia',
    'psicologia_participante',
    'assistente_social',
    'assistente_social_participante',
    'supervisao', 'supervisao_participante',
    'biblioteca',
    'tablet',
    'protocolo_prova'
];

// ============================================
// HEALTH CHECK
// ============================================
router.get('/health', (req, res) => {
    res.json({ 
        success: true, 
        status: 'online', 
        service: 'Sessões de Assinatura (QR Code)',
        versao: '2.5-atendimento-protagonismo',
        tiposSuportados: TIPOS_VALIDOS,
        timestamp: new Date().toISOString()
    });
});

// ============================================
// 1. CRIAR / ATUALIZAR SESSÃO (AUTENTICADO)
// ============================================
router.post('/', authenticateToken, verificarGestaoGeral, async (req, res) => {
    try {
        const Sessao = getSessao();
        const User = getUser();
        const { sessaoId, tipo, dadosAtendimento } = req.body;
        
        if (!sessaoId) return res.status(400).json({ success: false, error: 'sessaoId obrigatório' });
        if (!tipo) return res.status(400).json({ success: false, error: 'tipo obrigatório' });
        
        if (!TIPOS_VALIDOS.includes(tipo)) {
            return res.status(400).json({ success: false, error: `Tipo "${tipo}" inválido` });
        }
        
        const existente = await Sessao.findOne({ sessaoId });
        if (existente) {
            if (!podeAcessarSessao(existente, req)) {
                return res.status(403).json({ success: false, error: 'Sem permissão para esta sessão' });
            }
            if (existente.status === 'aguardando') {
                existente.dadosAtendimento = dadosAtendimento || existente.dadosAtendimento;
                existente.expiraEm = new Date(Date.now() + 30 * 60 * 1000);
                existente.markModified('dadosAtendimento');
                await existente.save();
                return res.json({ success: true, sessaoId: existente.sessaoId, atualizada: true });
            }
            await Sessao.deleteOne({ sessaoId });
        }
        
        const user = await User.findById(req.userId).select('nome');
        
        const sessao = new Sessao({
            sessaoId,
            tipo,
            status: 'aguardando',
            dadosAtendimento: dadosAtendimento || {},
            criadoPor: req.userId,
            criadoPorNome: user?.nome || req.userNome,
            expiraEm: new Date(Date.now() + 30 * 60 * 1000)
        });
        
        sessao.markModified('dadosAtendimento');
        
        await sessao.save();
        console.log(`✅ Sessão criada: ${sessao.sessaoId} (${sessao.tipo}) por ${sessao.criadoPorNome}`); 
        
        res.json({ success: true, sessaoId: sessao.sessaoId });
    } catch (error) {
        console.error('Erro ao criar sessão:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// 2. LISTAR SESSÕES PENDENTES (AUTENTICADO)
// ============================================
router.get('/pendentes', authenticateToken, verificarGestaoGeral, async (req, res) => {
    try {
        const Sessao = getSessao();
        const sessoes = await Sessao.find(filtroPendentes(req))
            .sort({ criadoEm: -1 })
            .limit(200);
        
        res.json({
            success: true,
            total: sessoes.length,
            sessoes: sessoes.map(s => ({
                sessaoId: s.sessaoId,
                tipo: s.tipo,
                status: s.status,
                dadosAtendimento: s.dadosAtendimento,
                criadoEm: s.criadoEm,
                criadoPorNome: s.criadoPorNome,
                expiraEm: s.expiraEm
            }))
        });
    } catch (error) {
        console.error('Erro ao listar pendentes:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// 3. CONTADOR DE PENDENTES (AUTENTICADO)
// ============================================
router.get('/pendentes/contador', authenticateToken, verificarGestaoGeral, async (req, res) => {
    try {
        const Sessao = getSessao();
        const total = await Sessao.countDocuments(filtroPendentes(req));
        res.json({ success: true, total });
    } catch (error) {
        console.error('Erro no contador:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// 4. ATUALIZAR DADOS DA SESSÃO (AUTENTICADO)
// ============================================
router.put('/:sessaoId/dados', authenticateToken, verificarGestaoGeral, async (req, res) => {
    try {
        const Sessao = getSessao();
        const { dadosAtendimento } = req.body;
        
        const sessao = await Sessao.findOne({ 
            sessaoId: req.params.sessaoId,
            status: 'aguardando'
        });
        
        if (!sessao) {
            return res.status(404).json({ success: false, error: 'Sessão não encontrada ou já finalizada' });
        }
        if (!podeAcessarSessao(sessao, req)) {
            return res.status(403).json({ success: false, error: 'Sem permissão para esta sessão' });
        }
        
        sessao.dadosAtendimento = dadosAtendimento || sessao.dadosAtendimento;
        sessao.markModified('dadosAtendimento');
        await sessao.save();
        
        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao atualizar dados:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// 5. BUSCAR SESSÃO POR ID (🔓 PÚBLICA)
// ============================================
router.get('/:sessaoId', async (req, res) => {
    try {
        const Sessao = getSessao();
        const sessao = await Sessao.findOne({ sessaoId: req.params.sessaoId });
        
        if (!sessao) {
            return res.status(404).json({ success: false, error: 'Sessão não encontrada' });
        }
        
        if (sessao.expiraEm && new Date() > new Date(sessao.expiraEm)) {
            return res.status(404).json({ success: false, error: 'Sessão expirada' });
        }
        
        res.json({
            success: true,
            sessao: {
                sessaoId: sessao.sessaoId,
                tipo: sessao.tipo,
                status: sessao.status,
                dadosAtendimento: sessao.dadosAtendimento,
                assinaturaBase64: sessao.assinaturaBase64,
                assinadaEm: sessao.assinadaEm,
                assinadaPorNome: sessao.assinadaPorNome,
                criadoEm: sessao.criadoEm,
                criadoPorNome: sessao.criadoPorNome,
                expiraEm: sessao.expiraEm
            }
        });
    } catch (error) {
        console.error('Erro ao buscar sessão:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// 6. ASSINAR SESSÃO (🔓 PÚBLICA)
// ============================================
router.put('/:sessaoId/assinar', async (req, res) => {
    try {
        const Sessao = getSessao();
        const { assinaturaBase64, assinanteNome } = req.body;
        
        if (!assinaturaBase64 || typeof assinaturaBase64 !== 'string') {
            return res.status(400).json({ success: false, error: 'Assinatura é obrigatória' });
        }
        
        if (!/^data:image\/png;base64,[A-Za-z0-9+\/]+={0,2}$/.test(assinaturaBase64)) {
            return res.status(400).json({ success: false, error: 'Formato de assinatura inválido' });
        }
        
        if (assinaturaBase64.length > 500 * 1024) {
            return res.status(400).json({ success: false, error: 'Assinatura muito grande (máx 500KB)' });
        }
        
        const sessao = await Sessao.findOne({ 
            sessaoId: req.params.sessaoId,
            status: 'aguardando'
        });
        
        if (!sessao) {
            return res.status(404).json({ 
                success: false, 
                error: 'Sessão não encontrada ou já foi assinada' 
            });
        }
        
        if (sessao.expiraEm && new Date() > new Date(sessao.expiraEm)) {
            return res.status(400).json({ success: false, error: 'Sessão expirada' });
        }
        
        sessao.status = 'assinado';
        sessao.assinaturaBase64 = assinaturaBase64;
        sessao.assinadaEm = new Date();
        sessao.assinadaPor = null;
        sessao.assinadaPorNome = assinanteNome || 'Responsável';
        
        await sessao.save();
        
        console.log(`✍️ Sessão ${sessao.sessaoId} (${sessao.tipo}) assinada por ${sessao.assinadaPorNome}`);
        
        if (sessao.tipo === 'tablet' && sessao.dadosAtendimento?.tabletId) {
            try {
                const Tablet = require('../models/Tablet');
                const tablet = await Tablet.findById(sessao.dadosAtendimento.tabletId);
                
                if (tablet) {
                    tablet.termo = {
                        ...tablet.termo,
                        sessaoId: sessao.sessaoId,
                        assinaturaBase64: assinaturaBase64,
                        assinadaPorNome: sessao.assinadaPorNome,
                        assinadaEm: sessao.assinadaEm,
                        temAssinatura: true,
                        aceiteTermo: true,
                        dataAceite: sessao.assinadaEm,
                        ipAceite: req.ip || req.connection?.remoteAddress || null,
                        userAgentAceite: req.headers['user-agent'] || null
                    };
                    
                    if (tablet.status === 'pendente') {
                        tablet.status = 'entregue';
                        tablet.dataEntrega = tablet.dataEntrega || sessao.assinadaEm;
                    }
                    
                    await tablet.save();
                    console.log(`✅ Tablet ${tablet.numero} atualizado com assinatura`);
                }
            } catch (tabletErr) {
                console.error('⚠️ Erro ao atualizar tablet:', tabletErr.message);
            }
        }
        
        res.json({ 
            success: true, 
            message: 'Assinatura registrada!',
            sessao: {
                sessaoId: sessao.sessaoId,
                status: sessao.status,
                assinadaEm: sessao.assinadaEm,
                assinadaPorNome: sessao.assinadaPorNome
            }
        });
    } catch (error) {
        console.error('Erro ao assinar:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============================================
// 7. CANCELAR SESSÃO (AUTENTICADO)
// ============================================
router.delete('/:sessaoId', authenticateToken, verificarGestaoGeral, async (req, res) => {
    try {
        const Sessao = getSessao();
        
        const sessao = await Sessao.findOne({ sessaoId: req.params.sessaoId });
        
        if (!sessao) {
            return res.status(404).json({ success: false, error: 'Sessão não encontrada' });
        }
        if (!podeAcessarSessao(sessao, req)) {
            return res.status(403).json({ success: false, error: 'Sem permissão para esta sessão' });
        }
        
        sessao.status = 'cancelado';
        await sessao.save();
        
        console.log(`❌ Sessão cancelada: ${sessao.sessaoId}`);
        res.json({ success: true });
    } catch (error) {
        console.error('Erro ao cancelar:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

module.exports = router;