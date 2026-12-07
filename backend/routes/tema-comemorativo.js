// ============================================================================
// ROTA PÚBLICA DO TEMA COMEMORATIVO
// Arquivo: routes/tema-comemorativo.js   |   montada em /api/tema-comemorativo
// Pública de propósito: a tela de login também pode ser decorada, e a resposta
// só diz "qual tema aparece hoje" (nada sensível).
// ============================================================================
const express = require('express');
const router = express.Router();
const temaService = require('../services/tema-comemorativo-service');

router.get('/', async (req, res) => {
  try {
    const { cfg, tema } = await temaService.temaAtual();
    res.set('Cache-Control', 'public, max-age=60');
    res.json({
      success: true,
      habilitado: cfg.habilitado,
      tema: tema ? { id: tema.id, nome: tema.nome, emoji: tema.emoji } : null,
      opcoes: {
        acessorio: cfg.acessorio,
        guirlanda: cfg.guirlanda,
        particulas: cfg.particulas,
        mensagem: cfg.mensagem,
        mensagemPersonalizada: cfg.mensagemPersonalizada
      }
    });
  } catch (error) {
    // Em caso de erro, a página simplesmente fica sem decoração
    res.json({ success: false, habilitado: false, tema: null, opcoes: {} });
  }
});

module.exports = router;