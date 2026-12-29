// Lê package e versionName de um APK remoto, baixando só o necessário (requisições por faixa)
const axios = require('axios');
const zlib = require('zlib');

// Link de compartilhamento do Drive → link de download direto
function linkDireto(link) {
    const id = link.includes('drive.google.com') && (link.match(/\/d\/([\w-]+)/) || link.match(/[?&]id=([\w-]+)/));
    return id ? `https://drive.usercontent.google.com/download?id=${id[1]}&export=download&confirm=t` : link;
}

async function lerVersaoApk(link) {
    const url = linkDireto(link);
    let completo = null; // usado se o servidor ignorar o Range

    async function faixa(range) {
        const r = await axios.get(url, {
            headers: { Range: `bytes=${range}`, 'Cache-Control': 'no-cache' },
            responseType: 'arraybuffer', timeout: 60000, maxContentLength: 200 * 1024 * 1024
        });
        const dados = Buffer.from(r.data);
        if (r.status === 206) return { dados, inicio: Number(r.headers['content-range'].match(/bytes (\d+)-/)[1]) };
        completo = dados;
        return { dados, inicio: 0 };
    }
    const trecho = async (de, ate) => completo ? completo.subarray(de, ate) : (await faixa(`${de}-${ate - 1}`)).dados;

    // Fim do ZIP → índice de arquivos → AndroidManifest.xml
    const fim = await faixa('-66000');
    const eocd = fim.dados.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) throw new Error('O link não devolveu um APK. Confira se está como "Qualquer pessoa com o link".');
    const tamanho = fim.dados.readUInt32LE(eocd + 12);
    const posicao = fim.dados.readUInt32LE(eocd + 16);
    const indice = posicao >= fim.inicio
        ? fim.dados.subarray(posicao - fim.inicio, posicao - fim.inicio + tamanho)
        : await trecho(posicao, posicao + tamanho);

    for (let p = 0; p + 46 <= indice.length;) {
        const nomeLen = indice.readUInt16LE(p + 28);
        if (indice.toString('utf8', p + 46, p + 46 + nomeLen) === 'AndroidManifest.xml') {
            const metodo = indice.readUInt16LE(p + 10);
            const comprimido = indice.readUInt32LE(p + 20);
            const local = indice.readUInt32LE(p + 42);
            const bloco = await trecho(local, local + 30 + nomeLen + 2048 + comprimido);
            const inicio = 30 + bloco.readUInt16LE(26) + bloco.readUInt16LE(28);
            const dados = bloco.subarray(inicio, inicio + comprimido);
            return lerManifest(metodo === 8 ? zlib.inflateRawSync(dados) : dados);
        }
        p += 46 + nomeLen + indice.readUInt16LE(p + 30) + indice.readUInt16LE(p + 32);
    }
    throw new Error('APK sem AndroidManifest.xml');
}

// AndroidManifest.xml dentro do APK é XML binário
function lerManifest(b) {
    let textos = [], ids = [];
    for (let p = b.readUInt16LE(2); p + 8 <= b.length;) {
        const tipo = b.readUInt16LE(p), tam = b.readUInt32LE(p + 4);
        if (tipo === 0x0001) {
            const total = b.readUInt32LE(p + 8), utf8 = b.readUInt32LE(p + 16) & 0x100, base = p + b.readUInt32LE(p + 20);
            textos = Array.from({ length: total }, (_, i) => {
                let o = base + b.readUInt32LE(p + 28 + i * 4);
                if (utf8) {
                    o += b[o] & 0x80 ? 2 : 1;
                    let n = b[o++];
                    if (n & 0x80) n = ((n & 0x7f) << 8) | b[o++];
                    return b.toString('utf8', o, o + n);
                }
                let n = b.readUInt16LE(o); o += 2;
                if (n & 0x8000) { n = ((n & 0x7fff) << 16) | b.readUInt16LE(o); o += 2; }
                return b.toString('utf16le', o, o + n * 2);
            });
        } else if (tipo === 0x0180) {
            ids = Array.from({ length: (tam - 8) / 4 }, (_, i) => b.readUInt32LE(p + 8 + i * 4));
        } else if (tipo === 0x0102 && textos[b.readUInt32LE(p + 20)] === 'manifest') {
            const r = {};
            const inicio = p + 16 + b.readUInt16LE(p + 24), passo = b.readUInt16LE(p + 26);
            for (let i = 0; i < b.readUInt16LE(p + 28); i++) {
                const a = inicio + i * passo, nome = b.readUInt32LE(a + 4), bruto = b.readInt32LE(a + 8);
                const valor = bruto >= 0 ? textos[bruto] : textos[b.readUInt32LE(a + 16)];
                if (ids[nome] === 0x0101021c || textos[nome] === 'versionName') r.versao = valor;
                if (textos[nome] === 'package') r.pacote = valor;
            }
            if (!r.versao) throw new Error('Não foi possível ler o Version Name do APK');
            return r;
        }
        if (tam < 8) break;
        p += tam;
    }
    throw new Error('AndroidManifest.xml inválido');
}

module.exports = { lerVersaoApk };