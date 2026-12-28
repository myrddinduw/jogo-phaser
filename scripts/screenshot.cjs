// Screenshots do jogo: computador (caso-chefe com resultado), celular (início e montar peças) e o AuroraOS (#/os) em
// 1280×720 e 1920×1080 nos três temas (login, mesa com a Sessão de hoje, menu Iniciar e Correio + Agenda lado a lado) e, com o progresso da
// fase 3 (Portal de Dados aberto), o Portal, o Pipeline no meio do m-02 (etapa 1 certa) e o Servidor.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { parse: parseYaml } = require('yaml');
const out = process.argv[2] || '.';
const BASE = process.env.E2E_BASE || 'http://localhost:4173/';
// O cartão de conceito abre antes do caso quando o conceito é novo; a foto pula o(s) cartão(ões).
async function passConcepts(page) {
  await page.waitForSelector('.case');
  const b = page.locator('text=Entendi, ir para o caso');
  while (await b.count()) { await b.click(); await page.waitForTimeout(50); }
}
/** Fase 3 (D1–D3 dominados e chefes resolvidos) com a promoção vista: Portal de Dados aberto, sem aviso por cima. */
function progressoFase3() {
  const conceitos = ['d1', 'd2', 'd3'].flatMap((d) => fs.readdirSync(path.join('content', d)).filter((f) => f.endsWith('.yaml'))
    .flatMap((f) => parseYaml(fs.readFileSync(path.join('content', d, f), 'utf8')).conceitos));
  const quando = '2026-12-20T10:00:00.000Z';
  const rec = (id) => ({ caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2, solvedAt: quando, updatedAt: quando });
  return JSON.stringify({
    records: { 'd1-15': rec('d1-15'), 'd2-18': rec('d2-18'), 'd3-18': rec('d3-18') }, reviews: {}, events: [], historias: {},
    placement: { concepts: [...new Set(conceitos)], updatedAt: quando }, promocoesVistas: ['promocao-1'],
  });
}
const M02 = parseYaml(fs.readFileSync(path.join('content', 'missoes', '02-painel-que-caiu.yaml'), 'utf8'));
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
  for (const tema of ['classico', 'corporativo', 'retro']) {
    for (const [w, h] of [[1280, 720], [1920, 1080]]) {
      const c = await b.newContext({ viewport: { width: w, height: h } });
      await c.addInitScript((t) => { if (!localStorage.getItem('detetive.os.perfil')) localStorage.setItem('detetive.os.perfil', JSON.stringify({ nome: 'Alex M.', tema: t, temaEscolhido: true, criadoEm: '2026-12-26T10:00:00.000Z' })); }, tema);
      const p = await c.newPage();
      await p.goto(BASE + '#/os'); await p.waitForSelector('.os-login'); await p.waitForTimeout(300);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-login.png` });
      await p.click('text=Entrar no expediente'); await p.waitForSelector('.os-barra'); await p.waitForTimeout(300);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-mesa.png` });
      await p.click('.os-sessao-fechar');
      await p.click('.os-barra-iniciar'); await p.waitForSelector('#os-menu-iniciar'); await p.waitForTimeout(200);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-menu.png` });
      await p.keyboard.press('Escape');
      await p.click('.os-icone-mesa[data-app="correio"]'); await p.keyboard.press('Control+F7');
      await p.evaluate(() => { location.hash = '#/revisao'; }); await p.waitForSelector('section[data-janela="agenda"]');
      await p.keyboard.press('Control+F8'); await p.waitForTimeout(600);
      await p.screenshot({ path: `${out}/os-${tema}-${w}x${h}-janelas.png` });
      await c.close();
    }
    // Portal de Dados, Pipeline (m-02 com a etapa 1 certa) e Servidor, em 1280×720.
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await c.addInitScript(([t, prog]) => {
      if (!localStorage.getItem('detetive.os.perfil')) localStorage.setItem('detetive.os.perfil', JSON.stringify({ nome: 'Alex M.', tema: t, temaEscolhido: true, criadoEm: '2026-12-26T10:00:00.000Z' }));
      if (!localStorage.getItem('detetive.progress.v1')) localStorage.setItem('detetive.progress.v1', prog);
    }, [tema, progressoFase3()]);
    const p = await c.newPage();
    await p.goto(BASE + '#/os'); await p.waitForSelector('.os-login');
    await p.click('text=Entrar no expediente'); await p.waitForSelector('.os-barra');
    await p.click('.os-sessao-fechar');
    await p.click('.os-icone-mesa[data-app="portal"]'); await p.waitForSelector('section[data-janela="portal"] .os-portal-camadas');
    await p.click('section[data-janela="portal"] .os-portal-camada:has-text("Tratada")'); await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/os-${tema}-1280x720-portal.png` });
    await p.keyboard.press('Control+F4');
    await p.evaluate(() => { location.hash = '#/missao/m-02'; });
    const P = 'section[data-janela="pipeline"]';
    await p.waitForSelector(`${P} .cm-content`);
    await p.click(`${P} .cm-content`); await p.keyboard.press('Control+a');
    await p.keyboard.type(M02.etapas[0].consulta_oficial.replace(/\s+/g, ' ').trim()); await p.keyboard.press('Escape');
    await p.click(`${P} >> text=Entregar resposta`); await p.waitForTimeout(300);
    if (await p.locator(`${P} .previsao`).count()) await p.click(`${P} .previsao >> text=Pular`);
    await p.waitForSelector(`${P} >> text=Etapa 1 de 3 certa`, { timeout: 90000 });
    await p.screenshot({ path: `${out}/os-${tema}-1280x720-pipeline.png` });
    await p.keyboard.press('Control+F4');
    await p.click('.os-icone-mesa[data-app="servidor"]');
    const S = 'section[data-janela="servidor"]';
    await p.waitForSelector(`${S} .cm-content`);
    await p.click(`${S} .cm-content`); await p.keyboard.press('Control+a');
    await p.keyboard.type('SELECT tabela, status, COUNT(*) AS lotes FROM controle_cargas GROUP BY tabela, status ORDER BY tabela, status'); await p.keyboard.press('Escape');
    await p.keyboard.press('Control+Enter');
    await p.waitForSelector(`${S} .os-terminal-resultado table`, { timeout: 90000 });
    await p.screenshot({ path: `${out}/os-${tema}-1280x720-servidor.png` });
    await c.close();
  }
  await b.close();
  console.log('screenshots em', out);
})().catch((e) => { console.error(e); process.exit(1); });
