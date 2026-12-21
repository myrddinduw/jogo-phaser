// Teste de ponta a ponta no Chromium headless sobre o `vite preview` (porta 4173).
const { chromium } = require('playwright');
const BASE = 'http://localhost:4173/';

async function typeSql(page, sql) {
  await page.waitForSelector('.cm-content');
  await page.click('.cm-content');
  await page.keyboard.press('Control+a');
  await page.keyboard.type(sql);
}

// Na primeira vez que um conceito aparece, o cartão de conceito abre antes do caso (PRIMM).
async function passConcepts(page) {
  await page.waitForSelector('.case');
  const b = page.locator('text=Entendi, ir para o caso');
  while (await b.count()) { await b.click(); await page.waitForTimeout(50); }
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (page) => { page.on('pageerror', (e) => errors.push(e.message)); };
  const check = (cond, msg) => { if (!cond) throw new Error(msg); console.log('✓', msg); };

  // Computador
  const desk = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  watch(desk);
  await desk.goto(BASE + '#/caso/d1-01');
  await desk.waitForSelector('.concept');
  check(true, 'cartão de conceito abre antes do primeiro caso do conceito');
  await passConcepts(desk);
  await typeSql(desk, 'SELECT nome, cidade FROM agencias;');
  await desk.click('text=Entregar resposta');
  await desk.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  check(true, 'caso d1-01 resolvido com a consulta digitada');
  await desk.goto(BASE + '#/');
  await desk.reload();
  await desk.waitForSelector('.case-list');
  const firstStars = await desk.locator('.case-list li').first().locator('.stars').innerText();
  check(firstStars === '★★★', `estrelas persistem após recarregar (${firstStars})`);

  await desk.goto(BASE + '#/caso/d1-02');
  await passConcepts(desk);
  await typeSql(desk, 'SELECT nome FROM clientes');
  await desk.click('text=Entregar resposta');
  await desk.waitForSelector('.verdict.wrong', { timeout: 60000 });
  const wrong = await desk.locator('.verdict.wrong').innerText();
  check(/1 coluna; o esperado tem 2/.test(wrong), 'resposta errada explica a diferença sem revelar a resposta');

  await typeSql(desk, 'DROP TABLE clientes');
  await desk.click('text=Executar');
  await desk.waitForSelector('.error');
  check(/só vale consultar/.test(await desk.locator('.error').innerText()), 'comando que altera o banco é recusado');

  // Celular
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await ctx.newPage();
  watch(phone);
  const heavy = [];
  phone.on('request', (r) => { const u = r.url(); if (u.endsWith('.wasm') || /CityMap|duckBrowser|InvestigationChallenge/.test(u)) heavy.push(u); });
  await phone.goto(BASE);
  await phone.waitForSelector('.app.light');
  await phone.goto(BASE + '#/caso/d1-06');
  await passConcepts(phone);
  await phone.click('.option >> text=FALSE');
  await phone.click('text=Tenho certeza');
  await phone.click('text=Confirmar resposta');
  await phone.waitForSelector('text=Caso resolvido');
  check(true, 'enigma de lógica resolvido no celular');
  await phone.goto(BASE + '#/caso/d1-05');
  await passConcepts(phone);
  await phone.click('.line >> nth=2');
  await phone.waitForSelector('text=Caso resolvido');
  check(true, 'achar o erro tocando na linha, no celular');
  await phone.goto(BASE + '#/');
  await phone.waitForSelector('.case-list');
  check(heavy.length === 0, `modo leve não baixa DuckDB, Phaser nem editor (${heavy.length} arquivos pesados)`);

  check(errors.length === 0, `sem erros no navegador ${JSON.stringify(errors)}`);
  await browser.close();
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
