// App Electron mínimo do Detetive de Dados: serve o build do Vite por protocolo próprio app://detetive/.
const { app, BrowserWindow, protocol, net, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const T0 = Date.now();
const DIST = path.join(__dirname, 'web');
const HOST = 'detetive';

// Precisa ser antes do app.ready: "standard" (URLs relativas, origem própria => localStorage persistente),
// "secure" (contexto seguro: Worker, crypto.subtle), fetch e stream (o .wasm vem por fetch/instantiateStreaming).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};
// Supabase só se o build tiver as chaves (VITE_SUPABASE_URL); sem elas, nada de rede.
const SUPA = process.env.DETETIVE_SUPABASE_ORIGIN || '';
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' blob: data:${SUPA ? ' ' + SUPA + ' ' + SUPA.replace('https', 'wss') : ''}`,
  "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

function servir(req) {
  const u = new URL(req.url);
  if (u.host !== HOST) return new Response('not found', { status: 404 });
  const rel = decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname);
  const file = path.normalize(path.join(DIST, rel));
  if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file)) return new Response('not found', { status: 404 });
  const headers = { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'content-security-policy': CSP };
  return net.fetch(pathToFileURL(file).toString()).then(async (r) => new Response(r.body, { status: 200, headers }));
}

function criarJanela() {
  const win = new BrowserWindow({
    width: 1280, height: 860, show: false, title: 'Detetive de Dados', backgroundColor: '#0f1420',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false },
  });
  win.removeMenu();
  // Links externos (fontes dos cartões técnicos) abrem no navegador do sistema; nada navega para fora do app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`app://${HOST}/`)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.once('ready-to-show', () => { win.show(); console.log(`[spike] ready-to-show ${Date.now() - T0} ms`); });
  win.webContents.once('did-finish-load', () => console.log(`[spike] did-finish-load ${Date.now() - T0} ms`));
  win.loadURL(`app://${HOST}/index.html`);
  return win;
}

app.whenReady().then(() => {
  protocol.handle('app', servir);
  // Nega permissões que o app não usa (câmera, microfone, notificações, geolocalização...).
  // Sem corretor ortográfico: senão o Chromium baixa dicionários de redirector.gvt1.com.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  criarJanela();
});
app.on('window-all-closed', () => app.quit());
