// Screenshots do jogo: computador (caso-chefe com resultado), celular (início e montar peças) e o AuroraOS (#/os) em
// 1280×720 e 1920×1080 nos dois temas (mesa com a Sessão de hoje e Correio + Agenda lado a lado).
const { chromium } = require('playwright');
const out = process.argv[2] || '.';
const BASE = process.env.E2E_BASE || 'http://localhost:4173/';
// O cartão de conceito abre antes do caso quando o conceito é novo; a foto pula o(s) cartão(ões).
async function passConcepts(page) {
  await page.waitForSelector('.case');
  const b = page.locator('text=Entendi, ir para o caso');
  while (await b.count()) { await b.click(); await page.waitForTimeout(50); }
}
(async () => {
  const b = await chromium.launch();
  const desk = await b.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  await desk.goto(BASE + '#/caso/d1-15');
  await passConcepts(desk);
  await desk.waitForSelector('.cm-content');
  await desk.click('.cm-content'); await desk.keyboard.press('Control+a');
  await desk.keyboard.type("SELECT id, nome, telefone, email\nFROM clientes\nWHERE telefone IS NULL AND email IS NULL");
  await desk.keyboard.press('Escape'); // fecha o autocompletar antes da foto
  await desk.click('text=Executar');
  // A primeira execução de uma investigação pergunta quantas linhas você espera: a foto pula a previsão.
  await desk.waitForTimeout(300);
  if (await desk.locator('.previsao').count()) await desk.click('.previsao >> text=Pular');
  await desk.waitForSelector('.result', { timeout: 90000 });
  await desk.screenshot({ path: `${out}/computador-caso.png` });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await ctx.newPage();
  await phone.goto(BASE); await phone.waitForSelector('.case-list');
  await phone.screenshot({ path: `${out}/celular-inicio.png` });
  await phone.goto(BASE + '#/caso/d1-13'); await phone.waitForSelector('.case');
  if (await phone.locator('.concept').count()) await phone.screenshot({ path: `${out}/celular-conceito.png`, fullPage: true });
  await passConcepts(phone); await phone.waitForSelector('.bank');
  await phone.click('.bank .piece >> nth=0'); await phone.click('.bank .piece >> nth=0');
  await phone.screenshot({ path: `${out}/celular-pecas.png` });
  // AuroraOS: perfil já criado, então o crachá só pede "Entrar no expediente".
  for (const tema of ['corporativo', 'retro']) {
    for (const [w, h] of [[1280, 720], [1920, 1080]]) {
      const c = await b.newContext({ viewport: { width: w, height: h } });
      await c.addInitScript((t) => { if (!localStorage.getItem('detetive.os.perfil')) localStorage.setItem('detetive.os.perfil', JSON.stringify({ nome: 'Alex M.', tema: t, criadoEm: '2026-12-26T10:00:00.000Z' })); }, tema);
      const p = await c.newPage();
      await p.goto(BASE + '#/os'); await p.waitForSelector('.os-login'); await p.waitForTimeout(300);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-login.png` });
      await p.click('text=Entrar no expediente'); await p.waitForSelector('.os-barra'); await p.waitForTimeout(300);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-mesa.png` });
      await p.click('.os-sessao-fechar');
      await p.click('.os-icone-mesa[data-app="correio"]'); await p.keyboard.press('Control+F7');
      await p.evaluate(() => { location.hash = '#/revisao'; }); await p.waitForSelector('section[data-janela="agenda"]');
      await p.keyboard.press('Control+F8'); await p.waitForTimeout(600);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-janelas.png` });
      await c.close();
    }
  }
  await b.close();
  console.log('screenshots em', out);
})().catch((e) => { console.error(e); process.exit(1); });
