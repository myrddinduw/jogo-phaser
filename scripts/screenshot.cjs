// Screenshots do jogo: computador (caso-chefe com resultado) e celular (início e montar peças).
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch();
  const desk = await b.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  await desk.goto('http://localhost:4173/#/caso/d1-15');
  await desk.waitForSelector('.cm-content');
  await desk.click('.cm-content'); await desk.keyboard.press('Control+a');
  await desk.keyboard.type("SELECT conta_id, data_transacao, cidade, valor\nFROM transacoes\nWHERE tipo = 'saque' AND valor > 1000");
  await desk.click('text=Executar'); await desk.waitForSelector('.result', { timeout: 90000 });
  await desk.screenshot({ path: `${out}/computador-caso.png` });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await ctx.newPage();
  await phone.goto('http://localhost:4173/'); await phone.waitForSelector('.case-list');
  await phone.screenshot({ path: `${out}/celular-inicio.png` });
  await phone.goto('http://localhost:4173/#/caso/d1-13'); await phone.waitForSelector('.bank');
  await phone.click('.bank .piece >> nth=0'); await phone.click('.bank .piece >> nth=0');
  await phone.screenshot({ path: `${out}/celular-pecas.png` });
  await b.close();
  console.log('screenshots em', out);
})().catch((e) => { console.error(e); process.exit(1); });
