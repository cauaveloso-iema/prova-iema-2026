// backend/routes/monitoramento.js
const express = require('express');
const router = express.Router();
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);
const os = require('os');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

// Middleware de autenticação para admin
const authMiddleware = require('../middleware/auth');
const adminMiddleware = require('../middleware/admin');

// Modelos
const User = require('../models/User');
const Prova = require('../models/Prova');
const Turma = require('../models/Turma');

// Modelos inline (se não existirem como arquivos separados)
let Resultado, ProvaRealizada;

try {
    Resultado = mongoose.model('Resultado');
} catch {
    const ResultadoSchema = new mongoose.Schema({
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        provaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prova' },
        alunoNome: String,
        respostas: [String],
        nota: Number,
        acertos: Number,
        total: Number,
        porcentagem: String,
        tempoGasto: Number,
        resultadoDetalhado: [Object],
        notaLiberada: { type: Boolean, default: false },
        cancelada: { type: Boolean, default: false },
        motivoCancelamento: String,
        flagViolacao: { type: Boolean, default: false },
        estatisticasCancelamento: Object,
        motivoCancelamentoTipo: { type: String, enum: ['violacao', 'prazo_expirado', 'outro', null] },
        status: { type: String, enum: ['pendente', 'corrigida', 'cancelada', null] },
        createdAt: { type: Date, default: Date.now }
    });
    Resultado = mongoose.model('Resultado', ResultadoSchema);
}

try {
    ProvaRealizada = mongoose.model('ProvaRealizada');
} catch {
    const ProvaRealizadaSchema = new mongoose.Schema({
        provaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Prova' },
        alunoId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        respostas: [String],
        nota: Number,
        tempoGasto: Number,
        dataRealizacao: { type: Date, default: Date.now },
        status: { type: String, enum: ['pendente', 'em_andamento', 'finalizada', 'corrigida', 'cancelada'] },
        notaLiberada: { type: Boolean, default: false },
        resultadoDetalhado: [Object],
        cancelada: { type: Boolean, default: false },
        motivoCancelamento: String,
        flagViolacao: { type: Boolean, default: false },
        estatisticasCancelamento: Object,
        motivoCancelamentoTipo: { type: String, enum: ['violacao', 'prazo_expirado', 'outro', null] },
        sincronizadoEm: Date,
        createdAt: { type: Date, default: Date.now }
    });
    ProvaRealizada = mongoose.model('ProvaRealizada', ProvaRealizadaSchema);
}

// Aplicar middlewares
router.use(authMiddleware);
router.use(adminMiddleware);
// logs, métricas e alertas são do servidor, com dados de todas as escolas
const soSuper = (req, res, next) => req.userRole === 'super_admin' ? next()
  : res.status(403).json({ success: false, error: 'Esta área vale para todas as escolas: apenas o Super Administrador.' });
router.use(soSuper);

// ============ LOGS DO SERVIDOR EM TEMPO REAL ============
router.get('/logs/realtime', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    
    // Função para enviar logs
    const sendLog = (type, message) => {
        res.write(`data: ${JSON.stringify({ type, message, timestamp: new Date() })}\n\n`);
    };
    
    // Criar diretório de logs se não existir
    const logDir = path.join(__dirname, '../../logs');
    if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
    }
    
    const logPath = path.join(logDir, 'app.log');
    
    // Capturar console.log do Node.js
    const originalStdoutWrite = process.stdout.write;
    const originalStderrWrite = process.stderr.write;
    
    process.stdout.write = function(chunk, encoding, callback) {
        const message = chunk.toString().trim();
        if (message) {
            sendLog('info', message);
            
            // Também escrever no arquivo de log
            const logEntry = `[${new Date().toISOString()}] INFO: ${message}\n`;
            fs.appendFile(logPath, logEntry, (err) => {
                if (err) console.error('Erro ao escrever log:', err);
            });
        }
        return originalStdoutWrite.call(this, chunk, encoding, callback);
    };
    
    process.stderr.write = function(chunk, encoding, callback) {
        const message = chunk.toString().trim();
        if (message) {
            sendLog('error', message);
            
            const logEntry = `[${new Date().toISOString()}] ERROR: ${message}\n`;
            fs.appendFile(logPath, logEntry, (err) => {
                if (err) console.error('Erro ao escrever log:', err);
            });
        }
        return originalStderrWrite.call(this, chunk, encoding, callback);
    };
    
    // Enviar logs existentes do arquivo (últimas 100 linhas)
    if (fs.existsSync(logPath)) {
        const logs = fs.readFileSync(logPath, 'utf8')
            .split('\n')
            .filter(line => line.trim())
            .slice(-100);
        
        logs.forEach(line => {
            try {
                const match = line.match(/\[(.*?)\] (INFO|ERROR): (.*)/);
                if (match) {
                    const [, timestamp, level, message] = match;
                    sendLog(level.toLowerCase(), message);
                } else {
                    sendLog('info', line);
                }
            } catch (e) {
                sendLog('info', line);
            }
        });
    }
    
    // Enviar heartbeat a cada 30 segundos
    const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
    }, 30000);
    
    // Limpar ao desconectar
    req.on('close', () => {
        process.stdout.write = originalStdoutWrite;
        process.stderr.write = originalStderrWrite;
        clearInterval(heartbeat);
    });
});

// ============ MÉTRICAS DO SISTEMA ============
router.get('/metricas', async (req, res) => {
    try {
        // Uso de CPU
        const cpus = os.cpus();
        const loadAvg = os.loadavg();
        
        // Uso de memória
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const usedMem = totalMem - freeMem;
        
        // Uptime
        const uptime = os.uptime();
        
        // Informações do processo Node
        const processUptime = process.uptime();
        const processMemory = process.memoryUsage();
        
        // Informações de disco
        let diskInfo = 'N/A';
        try {
            if (process.platform === 'win32') {
                const { stdout } = await execPromise('wmic logicaldisk get size,freespace,caption');
                diskInfo = stdout;
            } else {
                const { stdout } = await execPromise('df -h /');
                diskInfo = stdout;
            }
        } catch (error) {
            console.error('Erro ao obter informações de disco:', error);
        }
        
        res.json({
            success: true,
            data: {
                cpu: {
                    cores: cpus.length,
                    model: cpus[0]?.model || 'Unknown',
                    loadAverage: loadAvg,
                    usage: await getCpuUsage()
                },
                memory: {
                    total: totalMem,
                    free: freeMem,
                    used: usedMem,
                    usedPercent: ((usedMem / totalMem) * 100).toFixed(1)
                },
                system: {
                    hostname: os.hostname(),
                    platform: os.platform(),
                    release: os.release(),
                    uptime: uptime,
                    uptimeFormatted: formatUptime(uptime)
                },
                process: {
                    pid: process.pid,
                    uptime: processUptime,
                    memory: processMemory,
                    version: process.version,
                    nodeEnv: process.env.NODE_ENV || 'development'
                },
                disk: diskInfo
            }
        });
    } catch (error) {
        console.error('Erro ao obter métricas:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ============ ANOMALIAS DETECTADAS ============
const monitor = require('../services/monitor-service');
monitor.iniciar();

router.get('/anomalias', async (req, res) => {
    try {
        const alertas = await monitor.Alerta.find({ status: 'ativo' }).sort({ criadoEm: -1 }).limit(100).lean();
        const data = alertas.map(a => ({ id: a._id, tipo: a.titulo, descricao: a.descricao, nivel: a.nivel, solucao: a.solucao, timestamp: a.criadoEm }));
        res.json({ success: true, data, total: data.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/alertas/:id', async (req, res) => {
    try {
        const status = { resolver: 'resolvido', ignorar: 'ignorado' }[req.body.acao];
        if (!status) return res.status(400).json({ success: false, error: 'Ação inválida' });
        const alerta = await monitor.Alerta.findByIdAndUpdate(req.params.id,
            { status, ...(status === 'resolvido' && { resolvidoEm: new Date() }) });
        res.status(alerta ? 200 : 404).json({ success: !!alerta });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/testar-alerta', async (req, res) => {
    try {
        res.json({ success: true, ...(await monitor.testar()) });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/historico', async (req, res) => {
    try {
        // últimas 3 horas, uma amostra por minuto
        const data = await monitor.Amostra.find({ data: { $gte: new Date(Date.now() - 3 * 3600000) } }).sort({ data: 1 }).lean();
        res.json({ success: true, data });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/estatisticas', async (req, res) => {
    try {
        const agora = Date.now();
        const dia = new Date(agora - 86400000);
        const cancelada = desde => ({ $or: [{ cancelada: true }, { status: 'cancelada' }], dataRealizacao: { $gte: desde } });
        const [c24, c7, violacoes, soma, provasAtivas, usuariosOnline] = await Promise.all([
            ProvaRealizada.countDocuments(cancelada(dia)),
            ProvaRealizada.countDocuments(cancelada(new Date(agora - 7 * 86400000))),
            ProvaRealizada.countDocuments({ flagViolacao: true, dataRealizacao: { $gte: dia } }),
            monitor.Amostra.aggregate([{ $match: { data: { $gte: dia } } }, { $group: {
                _id: null, erros: { $sum: '$erros' }, requisicoes: { $sum: '$requisicoes' },
                tempo: { $sum: { $multiply: ['$latencia', '$requisicoes'] } }
            } }]),
            Prova.countDocuments({ status: 'ativa', publicada: true }),
            User.countDocuments({ lastActive: { $gte: new Date(agora - 5 * 60000) } })
        ]);
        const s = soma[0] || { erros: 0, requisicoes: 0, tempo: 0 };
        res.json({ success: true, data: {
            cancelamentos: { ultimas24h: c24, ultimos7dias: c7 },
            violacoes: { ultimas24h: violacoes },
            erros: { ultimas24h: s.erros },
            requisicoes: { ultimas24h: s.requisicoes },
            latencia: { media: s.requisicoes ? Math.round(s.tempo / s.requisicoes) : 0 },
            sistema: { provasAtivas, usuariosOnline, banco: mongoose.connection.readyState === 1, timestamp: new Date() }
        } });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

async function getCpuUsage() {
    return new Promise((resolve) => {
        const startMeasure = os.cpus().map(cpu => cpu.times);
        
        setTimeout(() => {
            const endMeasure = os.cpus().map(cpu => cpu.times);
            
            const cpuUsage = endMeasure.map((end, i) => {
                const start = startMeasure[i];
                const idleDiff = end.idle - start.idle;
                const totalDiff = Object.keys(end).reduce((sum, key) => 
                    sum + (end[key] - start[key]), 0);
                
                return ((totalDiff - idleDiff) / totalDiff * 100).toFixed(1);
            });
            
            const avgUsage = cpuUsage.reduce((a, b) => a + parseFloat(b), 0) / cpuUsage.length;
            resolve(avgUsage.toFixed(1));
        }, 1000);
    });
}

function formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    return `${days}d ${hours}h ${minutes}m`;
}

module.exports = router;