// Servidor estático mínimo que imita o Netlify: serve dist/ com os cabeçalhos dos blocos [[headers]] do netlify.toml
// (todas as regras que casam com o caminho se somam, como no Netlify). O e2e roda o smoke sobre ele para provar que o
// build funciona com a CSP de produção (scripts/e2e.sh).
//   node scripts/servidor-netlify.cjs [pasta=dist] [porta=0]  → imprime "http://127.0.0.1:<porta>/" quando sobe
// Porta 0 = uma livre escolhida pelo sistema (nada de disputa com o vite preview na 4173).
const fs = require('fs');
const http = require('http');
const path = require('path');

/** Regras de cabeçalho do netlify.toml: só o que o arquivo usa ([[headers]], for = "...", [headers.values], chave = "valor"). */
function lerRegras(toml) {
  const regras = [];
  let atual = null;
  let emValores = false;
  for (const bruta of toml.split('\n')) {
    const linha = bruta.trim();
    if (!linha || linha.startsWith('#')) continue;
    if (linha === '[[headers]]') { atual = { para: '', valores: {} }; regras.push(atual); emValores = false; continue; }
    if (linha === '[headers.values]') { emValores = !!atual; continue; }
    if (linha.startsWith('[')) { atual = null; emValores = false; continue; }
    const m = /^("?)([A-Za-z0-9_.-]+)\1\s*=\s*"((?:[^"\\]|\\.)*)"$/.exec(linha);
    if (!m || !atual) continue;
    const valor = m[3].replace(/\\(["\\])/g, '$1');
    if (emValores) atual.valores[m[2]] = valor;
    else if (m[2] === 'for') atual.para = valor;
  }
  return regras;
}

/** O caminho casa com o padrão: igual, ou "/x/*" (tudo abaixo de /x/; "/*" é o site inteiro). */
const casa = (padrao, caminho) => (padrao.endsWith('/*') ? caminho.startsWith(padrao.slice(0, -1)) || caminho === padrao.slice(0, -2) : caminho === padrao);

function cabecalhosDe(regras, caminho) {
  const out = {};
  for (const r of regras) if (casa(r.para, caminho)) Object.assign(out, r.valores);
  return out;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
};

function servir(pasta, regras) {
  const raiz = path.resolve(pasta);
  return http.createServer((req, res) => {
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    let arquivo = path.join(raiz, caminho.endsWith('/') ? caminho + 'index.html' : caminho);
    if (!arquivo.startsWith(raiz + path.sep)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(arquivo) || !fs.statSync(arquivo).isFile()) { res.writeHead(404, cabecalhosDe(regras, caminho)).end('não encontrado'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(arquivo)] ?? 'application/octet-stream', ...cabecalhosDe(regras, caminho) });
    fs.createReadStream(arquivo).pipe(res);
  });
}

if (require.main === module) {
  const [pasta = 'dist', porta = '0'] = process.argv.slice(2);
  const regras = lerRegras(fs.readFileSync(path.join(__dirname, '..', 'netlify.toml'), 'utf8'));
  const s = servir(pasta, regras);
  s.listen(Number(porta), '127.0.0.1', () => console.log(`http://127.0.0.1:${s.address().port}/`));
}

module.exports = { lerRegras, cabecalhosDe, servir };
