// ============================================================================
// backend/eventos/services/arquivos-banco.js
// Anexos dos eventos ficam no banco: o disco do Render é apagado a cada deploy.
// Os endereços /uploads/eventos/... continuam os mesmos.
// ============================================================================
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

let logger = console;
try { logger = require('../../utils/logger'); } catch (_) {}

const EventoArquivo = mongoose.models.EventoArquivo || mongoose.model('EventoArquivo', new mongoose.Schema({
    caminho: { type: String, required: true, unique: true },
    tipo: String,
    tamanho: Number,
    dados: { type: Buffer, required: true }
}, { timestamps: true }));

// autoIndex fica desligado em produção
const criarIndices = () => EventoArquivo.createIndexes().catch(e => logger.error('❌ Índice dos anexos:', e.message));
if (mongoose.connection.readyState === 1) criarIndices();
else mongoose.connection.once('open', criarIndices);

// "/uploads/eventos/x.pdf?assinatura" -> "/uploads/eventos/x.pdf"
const limpar = url => '/' + String(url || '').split('?')[0].replace(/^\/+/, '');

async function guardar(file, pasta) {
    await EventoArquivo.create({
        caminho: `/uploads/${pasta}/${file.filename}`,
        tipo: file.mimetype,
        tamanho: file.size,
        dados: await fs.promises.readFile(file.path)
    });
}

// Middleware para usar logo depois do multer
const salvar = pasta => async (req, res, next) => {
    try {
        const enviados = req.file ? [req.file] : (Array.isArray(req.files) ? req.files : []);
        for (const file of enviados) await guardar(file, pasta);
        next();
    } catch (error) {
        logger.error('❌ Erro ao guardar anexo no banco:', error.message);
        res.status(500).json({ success: false, error: 'Não foi possível salvar o arquivo' });
    }
};

// app.use('/uploads', servir) — se não estiver no banco, segue para o disco
async function servir(req, res, next) {
    if (!req.path.startsWith('/eventos/')) return next();
    try {
        const arq = await EventoArquivo.findOne({ caminho: '/uploads' + decodeURIComponent(req.path) });
        if (!arq) return next();
        res.set({ 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
        res.type(arq.tipo || path.extname(arq.caminho)).send(arq.dados);
    } catch (error) {
        next(error);
    }
}

// Recria o arquivo no disco para quem precisa lê-lo (ex.: extrair o texto)
async function restaurar(url) {
    const caminho = limpar(url);
    const destino = path.join(__dirname, '..', '..', caminho);
    if (fs.existsSync(destino)) return;
    const arq = await EventoArquivo.findOne({ caminho });
    if (!arq) return;
    await fs.promises.mkdir(path.dirname(destino), { recursive: true });
    await fs.promises.writeFile(destino, arq.dados);
}

async function apagar(mapa) {
    const caminhos = Object.values(mapa || {})
        .map(v => (typeof v === 'string' ? v : v?.arquivo))
        .filter(Boolean)
        .map(limpar);
    if (caminhos.length) await EventoArquivo.deleteMany({ caminho: { $in: caminhos } });
}

module.exports = { guardar, salvar, servir, restaurar, apagar };