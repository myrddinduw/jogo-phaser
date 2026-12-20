// Abre o jogo, clica no centro e salva um screenshot. Falha se houver erro no console.
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || 'screenshot.png';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('http://localhost:4173');
  await page.waitForTimeout(1500);
  await page.mouse.click(480, 270);
  await page.waitForTimeout(300);
  await page.screenshot({ path: out });
  await browser.close();
  console.log(`screenshot salvo em ${out}`);
  if (errors.length) { console.error('Erros no navegador:', errors); process.exit(1); }
})();
