// Fumaça do app empacotado, com Playwright _electron: abre o executável (EXE), confere o endurecimento (origem
// app://detetive/, sem Node no renderer, preload, CSP, só o DuckDB "eh", nada de rede, links https fora do app),
// resolve o d1-01 e confere que o progresso sobrevive a uma segunda abertura com o mesmo perfil.
//   EXE=release/linux-unpacked/detetive-de-dados xvfb-run -a node teste-fumaca.cjs
// DETETIVE_SEM_SANDBOX=1 acrescenta --no-sandbox (só para contêiner que roda como root).
const { _electron } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = process.env.EXE;
if (!EXE) {
  console.error('Defina EXE com o executável empacotado (ex.: release/linux-unpacked/detetive-de-dados).');
  process.exit(2);
}
const PERFIL = fs.mkdtempSync(path.join(os.tmpdir(), 'detetive-perfil-'));
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const check = (c, m) => {
  if (!c) throw new Error('FALHOU: ' + m);
  console.log('✓', m);
};

async function abrir() {
  const t = Date.now();
  const args = [`--user-data-dir=${PERFIL}`, '--force-device-scale-factor=1'];
  if (process.env.DETETIVE_SEM_SANDBOX === '1') args.push('--no-sandbox');
  const app = await _electron.launch({ executablePath: path.resolve(__dirname, EXE), args, timeout: 60000 });
  // Pedidos de rede da página e dos workers (o .wasm do DuckDB é baixado dentro do worker, fora do performance da página).
  const pedidos = [];
  app.context().on('request', (r) => pedidos.push(r.url()));
  const page = await app.firstWindow();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(m.text());
  });
  return { app, page, erros, pedidos, t };
}

async function pularCartoes(page) {
  const b = page.locator('text=Entendi, ir para o caso');
  while (await b.count()) {
    await b.first().click();
    await page.waitForTimeout(50);
  }
}

(async () => {
  // ---------- Primeira abertura ----------
  let { app, page, erros, pedidos, t } = await abrir();
  await page.waitForSelector('.map canvas, .case-list', { timeout: 60000 });
  console.log(`interativo em ${Date.now() - t} ms desde o launch`);

  check(await page.evaluate(() => location.href.startsWith('app://detetive/')), 'origem app://detetive/');
  check(
    await page.evaluate(() => window.isSecureContext && typeof require === 'undefined' && typeof process === 'undefined'),
    'contexto seguro, sem require/process no renderer',
  );
  const versao = await app.evaluate(({ app }) => app.getVersion());
  const ponte = await page.evaluate(() => ({ valor: window.detetiveDesktop, congelado: Object.isFrozen(window.detetiveDesktop) }));
  check(
    JSON.stringify(ponte.valor) === JSON.stringify({ plataforma: 'desktop', versao }) && ponte.congelado,
    `window.detetiveDesktop = ${JSON.stringify(ponte.valor)} (congelado)`,
  );
  const csp = await page.evaluate(async () => (await fetch(location.href)).headers.get('content-security-policy'));
  check(!!csp && csp.includes("script-src 'self' 'wasm-unsafe-eval'") && !/https?:/.test(csp), 'cabeçalho CSP presente e sem rede');
  const errosAntes = erros.length;
  const fora = await page.evaluate(async () =>
    Promise.all(['app://detetive/..%2f..%2fetc%2fpasswd', 'app://detetive/%2e%2e/package.json', 'app://detetive/nao-existe.js'].map(
      async (u) => (await fetch(u)).status,
    )),
  );
  check(fora.every((s) => s === 404), `caminhos fora de web/ e inexistentes dão 404 (${fora.join(', ')})`);
  await page.waitForTimeout(300);
  erros.splice(errosAntes); // os 404 provocados aqui aparecem no console de propósito
  await page.screenshot({ path: path.join(SHOTS, '1-inicio.png') });

  // Caso d1-01 pelo fluxo do site.
  await page.evaluate(() => {
    location.hash = '#/caso/d1-01';
  });
  await page.waitForSelector('.case');
  await pularCartoes(page);
  await page.waitForSelector('.cm-content');
  await page.click('.cm-content');
  await page.keyboard.press('Control+a');
  await page.keyboard.type("SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private';");
  const tq = Date.now();
  await page.click('text=Entregar resposta');
  const pular = page.locator('.previsao >> text=Pular');
  if (await pular.count()) await pular.click();
  await page.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  console.log(`primeira consulta (instancia o wasm e carrega o Aurora) em ${Date.now() - tq} ms`);
  check(true, 'caso d1-01 resolvido com a consulta digitada');
  await page.screenshot({ path: path.join(SHOTS, '2-caso-resolvido.png') });

  const wasm = pedidos.filter((n) => /\.wasm([?#]|$)/.test(n));
  check(wasm.length > 0 && wasm.every((n) => /\/duckdb-eh[^/]*\.wasm$/.test(n)), `só o DuckDB "eh" baixado (${JSON.stringify(wasm)})`);
  const recursos = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  const externos = [...new Set([...pedidos, ...recursos])].filter((n) => !/^(app:|blob:|data:)/.test(n));
  check(externos.length === 0, `nenhum recurso fora de app:/blob:/data: (${JSON.stringify(externos)})`);

  // Link https: vai para o navegador do sistema (espião no lugar de shell.openExternal) e não abre janela.
  await app.evaluate(({ shell }) => {
    globalThis.__abertos = [];
    shell.openExternal = async (url) => {
      globalThis.__abertos.push(url);
    };
  });
  await page.evaluate(() => {
    window.open('https://example.com');
    window.open('http://example.com');
  });
  await page.waitForTimeout(500);
  const abertos = await app.evaluate(() => globalThis.__abertos);
  const janelas = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  check(
    JSON.stringify(abertos) === JSON.stringify(['https://example.com/']) && janelas === 1,
    `window.open: só o https vai para shell.openExternal (${JSON.stringify(abertos)}), ${janelas} janela`,
  );
  const memoria = await app.evaluate(({ app }) => app.getAppMetrics().reduce((s, m) => s + m.memory.workingSetSize, 0));
  console.log(`memória (working set somado): ${Math.round(memoria / 1024)} MB`);
  check(erros.length === 0, `sem erro no console (${JSON.stringify(erros)})`);
  await app.close();

  // ---------- Segunda abertura, mesmo perfil ----------
  ({ app, page, erros, pedidos, t } = await abrir());
  await page.waitForSelector('.map canvas, .case-list', { timeout: 60000 });
  console.log(`segunda abertura: interativo em ${Date.now() - t} ms`);
  const salvo = JSON.parse(await page.evaluate(() => localStorage.getItem('detetive.progress.v1')) || 'null');
  check(!!salvo?.records?.['d1-01']?.solved, 'segunda abertura com o mesmo perfil mantém o d1-01 resolvido');
  await page.screenshot({ path: path.join(SHOTS, '3-segunda-abertura.png') });
  check(erros.length === 0, `sem erro no console na segunda abertura (${JSON.stringify(erros)})`);
  await app.close();
  fs.rmSync(PERFIL, { recursive: true, force: true });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
