// Regras de segurança do app desktop, sem require('electron') para o Vitest testar (tests/desktop.test.ts).
const path = require('path');

// Política de conteúdo enviada como cabeçalho em toda resposta de app://detetive/. Nenhuma origem de rede:
// o app instalado não fala com a internet (o Supabase fica só no site).
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

// Caminho do arquivo dentro de `dist` para uma URL app://<host>/..., ou null se a URL não for do app ou tentar
// sair da pasta. Lê o caminho do texto cru da URL (antes de o analisador resolver %2e%2e) e recusa qualquer
// segmento "." ou "..", barra invertida, byte nulo, "//" e barra codificada.
function caminhoSeguro(dist, url, host) {
  if (typeof url !== 'string') return null;
  const m = /^app:\/\/([^/?#]*)(\/[^?#]*)?(?:[?#].*)?$/i.exec(url);
  if (!m || m[1].toLowerCase() !== host) return null;
  const cru = m[2] || '/';
  if (/%2f|%5c|%00/i.test(cru) || cru.startsWith('//')) return null;
  let rel;
  try {
    rel = decodeURIComponent(cru);
  } catch {
    return null;
  }
  if (rel.includes('\\') || rel.includes('\0')) return null;
  const segmentos = rel.split('/').slice(1);
  if (segmentos.some((s) => s === '.' || s === '..')) return null;
  if (rel === '/' || rel === '') rel = '/index.html';
  const raiz = path.resolve(dist);
  const arquivo = path.resolve(raiz, '.' + rel);
  if (!arquivo.startsWith(raiz + path.sep)) return null;
  return arquivo;
}

// Só links https saem do app (para o navegador do sistema); http, file, javascript e o próprio app, não.
function linkExternoPermitido(url) {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

// O botão "Copiar código" precisa escrever na área de transferência; nada mais é concedido.
const PERMITIDAS = new Set(['clipboard-sanitized-write']);
function permissaoPermitida(permissao) {
  return PERMITIDAS.has(permissao);
}

module.exports = { CSP, MIME, caminhoSeguro, linkExternoPermitido, permissaoPermitida };
