// Preload (com sandbox: não lê arquivos nem usa Node). Expõe só a plataforma e a versão do app, congeladas.
// A versão chega por webPreferences.additionalArguments (--detetive-versao=<app.getVersion()>), vista em process.argv.
const { contextBridge } = require('electron');

const PREFIXO = '--detetive-versao=';
const arg = process.argv.find((a) => a.startsWith(PREFIXO));
const versao = arg ? arg.slice(PREFIXO.length) : '';

contextBridge.exposeInMainWorld('detetiveDesktop', Object.freeze({ plataforma: 'desktop', versao }));
