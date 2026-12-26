// Dirige o app Electron (desempacotado ou empacotado) com Playwright: DuckDB, editor, mapa Phaser, localStorage.
const { _electron } = require('playwright');
const path = require('path');
const EXE = process.env.EXE; // binário empacotado (opcional)
const PERFIL = process.env.PERFIL || path.join(__dirname, 'perfil-teste');
const SHOTS = path.join(__dirname, 'shots');
const check = (c, m) => { if (!c) throw new Error('FALHOU: ' + m); console.log('✓', m); };

async function abrir() {
  const t = Date.now();
  const app = await _electron.launch(EXE
    ? { executablePath: EXE, args: [`--user-data-dir=${PERFIL}`, '--force-device-scale-factor=1'] }
    : { executablePath: require('electron'), args: [__dirname, `--user-data-dir=${PERFIL}`, '--force-device-scale-factor=1'] });
  const page = await app.firstWindow();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  return { app, page, erros, t };
}
async function memoria(app) {
  return app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ tipo: m.type, mb: Math.round(m.memory.workingSetSize / 1024) })));
}

(async () => {
  // ---------- Execução 1 ----------
  let { app, page, erros, t } = await abrir();
  await page.waitForSelector('.map canvas, .case-list', { timeout: 60000 });
  console.log(`interativo (início com mapa/lista) em ${Date.now() - t} ms desde o launch`);
  check(await page.evaluate(() => location.href.startsWith('app://detetive/')), 'carregado por app://detetive/ (não file://)');
  check(await page.evaluate(() => window.isSecureContext && typeof require === 'undefined' && typeof process === 'undefined'), 'contexto seguro, sem Node no renderer');
  await page.waitForSelector('.map canvas', { timeout: 60000 });
  await page.waitForTimeout(1500);
  check(true, 'mapa Phaser (canvas) aberto');
  await page.screenshot({ path: path.join(SHOTS, '1-inicio-mapa.png') });
  console.log('dpr', await page.evaluate(() => devicePixelRatio), 'viewport', await page.evaluate(() => [innerWidth, innerHeight]));

  await page.evaluate(() => { location.hash = '#/caso/d1-01'; });
  await page.waitForSelector('.case');
  const b = page.locator('text=Entendi, ir para o caso');
  while (await b.count()) { await b.click(); await page.waitForTimeout(50); }
  await page.waitForSelector('.cm-content');
  await page.click('.cm-content'); await page.keyboard.press('Control+a');
  await page.keyboard.type("SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private';");
  const tq = Date.now();
  await page.click('text=Entregar resposta');
  await page.click('.previsao >> text=Pular');
  await page.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  console.log(`DuckDB: primeira consulta (inclui instanciar o wasm e carregar o Aurora) em ${Date.now() - tq} ms`);
  check(true, 'editor CodeMirror + DuckDB-WASM: caso d1-01 resolvido');
  await page.screenshot({ path: path.join(SHOTS, '2-caso-resolvido.png') });
  // Executar outra consulta e ler a tabela de resultado (caso d1-02)
  await page.evaluate(() => { location.hash = '#/caso/d1-02'; });
  await page.waitForSelector('.case');
  while (await b.count()) { await b.click(); await page.waitForTimeout(50); }
  await page.click('.cm-content'); await page.keyboard.press('Control+a');
  await page.keyboard.type('SELECT count(*) AS n FROM transacoes');
  const tq2 = Date.now();
  await page.click('text=▶ Executar');
  await page.waitForSelector('.result >> text=1 linha', { timeout: 60000 });
  console.log(`DuckDB: segunda consulta em ${Date.now() - tq2} ms; count(*) transacoes =`, await page.locator('.result tbody td').first().innerText());
  await page.screenshot({ path: path.join(SHOTS, '3-consulta.png') });
  const salvo = JSON.parse(await page.evaluate(() => localStorage.getItem('detetive.progress.v1')));
  check(salvo?.records?.['d1-01']?.solved, 'progresso gravado no localStorage');
  const wasm = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.wasm')).map((r) => r.name));
  console.log('wasm baixado:', wasm);
  const externos = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => !/^(app:|blob:|data:)/.test(n)));
  check(externos.length === 0, `nenhum recurso de fora do app (${JSON.stringify(externos)})`);
  console.log('memória (MB por processo):', JSON.stringify(await memoria(app)));
  const tot = (await memoria(app)).reduce((s, m) => s + m.mb, 0);
  console.log('memória total working set:', tot, 'MB');
  check(erros.length === 0, `sem erros no console (${JSON.stringify(erros)})`);
  await app.close();

  // ---------- Execução 2: persistência ----------
  ({ app, page, erros, t } = await abrir());
  await page.waitForSelector('.case-list, .map canvas', { timeout: 60000 });
  console.log(`segunda abertura: interativo em ${Date.now() - t} ms`);
  const salvo2 = JSON.parse(await page.evaluate(() => localStorage.getItem('detetive.progress.v1')));
  check(salvo2?.records?.['d1-01']?.solved, 'localStorage persistiu entre execuções (d1-01 resolvido)');
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
