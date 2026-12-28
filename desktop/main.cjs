// Processo principal do app desktop do Detetive de Dados: serve o build do Vite (pasta web/) por app://detetive/,
// com contextIsolation, sandbox, sem Node no renderer, CSP por cabeçalho e nenhuma origem de rede.
// Regras testáveis (CSP, caminho seguro, links e permissões) ficam em seguranca.cjs (tests/desktop.test.ts).
const { app, BrowserWindow, Menu, protocol, net, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { CSP, MIME, caminhoSeguro, linkExternoPermitido, permissaoPermitida } = require('./seguranca.cjs');

const DIST = path.join(__dirname, 'web');
const HOST = 'detetive';
const ORIGEM = `app://${HOST}/`;

// Antes do app.ready: "standard" (URLs relativas, origem própria => localStorage persistente), "secure" (contexto
// seguro: Worker, crypto.subtle), fetch e stream (o .wasm do DuckDB vem por fetch/instantiateStreaming).
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);
// Sem menu de aplicativo: dito antes do ready, o Electron nem monta o menu padrão (guia de desempenho do Electron).
Menu.setApplicationMenu(null);

function naoEncontrado() {
  return new Response('not found', { status: 404, headers: { 'content-security-policy': CSP } });
}

async function servir(req) {
  const arquivo = caminhoSeguro(DIST, req.url, HOST);
  if (!arquivo || !fs.existsSync(arquivo) || !fs.statSync(arquivo).isFile()) return naoEncontrado();
  const r = await net.fetch(pathToFileURL(arquivo).toString());
  const headers = {
    'content-type': MIME[path.extname(arquivo).toLowerCase()] || 'application/octet-stream',
    'content-security-policy': CSP,
    'x-content-type-options': 'nosniff',
  };
  return new Response(r.body, { status: 200, headers });
}

function abrirFora(url) {
  if (linkExternoPermitido(url)) shell.openExternal(url);
}

let janela = null;

function criarJanela() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Detetive de Dados',
    backgroundColor: '#0f1420',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: [`--detetive-versao=${app.getVersion()}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.removeMenu();
  // Links externos (fontes dos cartões técnicos) abrem no navegador do sistema; nada navega para fora do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    abrirFora(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ORIGEM)) {
      e.preventDefault();
      abrirFora(url);
    }
  });
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  win.on('closed', () => {
    janela = null;
  });
  win.loadURL(`${ORIGEM}index.html`);
  return win;
}

// Uma instância só: a segunda abertura foca a janela da primeira (e o mesmo localStorage).
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!janela) return;
    if (janela.isMinimized()) janela.restore();
    janela.focus();
  });

  app.whenReady().then(() => {
    protocol.handle('app', servir);
    // Sem corretor ortográfico: senão o Chromium baixa dicionários de redirector.gvt1.com.
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setSpellCheckerLanguages([]);
    // Câmera, microfone, notificações, geolocalização, leitura da área de transferência...: negados.
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(permissaoPermitida(perm)));
    session.defaultSession.setPermissionCheckHandler((_wc, perm) => permissaoPermitida(perm));
    janela = criarJanela();
  });
  app.on('window-all-closed', () => app.quit());
}
