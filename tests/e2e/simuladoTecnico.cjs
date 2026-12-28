// Simulado de entrevista técnica (Centro de Seleção, #/selecao/entrevista-tecnica), chamado pelo smoke.cjs.
// O relógio da página é o do Playwright (page.clock): o tempo pula 10 min na pausa e 31 min para esgotar, sem esperar.
// No computador: SQL na base B digitada do YAML, case curto errado, pausa, tempo esgotado, relatório, histórico no
// progresso e o simulado seguinte sem repetir. No celular: as questões de SQL viram escolhas, sem baixar .wasm.
const fs = require('fs');
const path = require('path');
const { parse: parseYaml } = require('yaml');

const CHAVE_ESTADO = 'detetive.simuladoTecnico.v1';
const PESADOS = /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i;

function lerYamls(pasta) {
  return fs.readdirSync(pasta).filter((f) => f.endsWith('.yaml')).map((f) => parseYaml(fs.readFileSync(path.join(pasta, f), 'utf8')));
}
const CASOS = Object.fromEntries(['content/d1', 'content/d2', 'content/d3', 'content/expressa'].flatMap(lerYamls).map((c) => [c.id, c]));
const CASES = Object.fromEntries(lerYamls('content/cases').map((c) => [c.id, c]));

const lerEstado = (page) => page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), CHAVE_ESTADO);
const chave = (it) => (it.tipo === 'sql' || it.tipo === 'escolha' ? `caso:${it.caseId}` : it.tipo === 'case' ? `case:${it.caseId}#${it.etapa + 1}` : it.tipo);
const opcao = (page, texto) => page.getByRole('radio', { name: texto, exact: true });

/** Opções e resposta de um item de escolha (variante 0 = o caso; n = variantes[n - 1]). */
function escolhaDoItem(it) {
  const c = CASOS[it.caseId];
  const v = it.variante > 0 ? c.variantes[it.variante - 1] : c;
  return { opcoes: v.opcoes, resposta: v.resposta };
}

async function comecar(page) {
  await page.click('button:has-text("Começar o simulado")');
  await page.waitForSelector('.tec-simulado');
  return lerEstado(page);
}

module.exports = async function simuladoTecnicoE2E({ browser, BASE, STORAGE_KEY, progresso, check, watch }) {
  // ---------- Computador ----------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, progresso]);
  const page = await ctx.newPage();
  watch(page);
  await page.clock.install({ time: new Date('2027-01-11T12:00:00Z') });
  await page.goto(BASE + '#/selecao');
  await page.click('a:has-text("Simulado de entrevista técnica")');
  await page.waitForSelector('h2:has-text("Simulado de entrevista técnica")');
  const e1 = await comecar(page);
  const tipos = e1.itens.map((i) => i.tipo);
  check(tipos.length === 4 && tipos[0] === 'sql' && tipos[1] === 'sql' && ['tec', 'apt'].includes(tipos[2]) && tipos[3] === 'case',
    `simulado técnico: 2 SQL, 1 estatística e 1 case curto (${tipos})`);
  const rotulo = await page.locator('[role="timer"]').getAttribute('aria-label');
  check(/^Tempo restante: Faltam (30 minutos|29 minutos e \d+ segundos?)$/.test(rotulo), `simulado técnico: tempo restante em texto acessível (${rotulo})`);
  check(/Faltam/.test(await page.locator('.tec-tempo-texto').innerText()), 'simulado técnico: o tempo restante também aparece escrito');

  // Item 1: a consulta oficial do caso, na base B.
  const sql = CASOS[e1.itens[0].caseId];
  const editor = page.locator('.tec-sql:not([hidden]) .cm-content');
  await editor.waitFor({ timeout: 30000 });
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(sql.consulta_oficial.replace(/\s+/g, ' ').trim());
  await page.keyboard.press('Escape');
  await page.click('.tec-sql:not([hidden]) button:has-text("Entregar resposta")');
  await page.waitForSelector('.tec-sql:not([hidden]) >> text=✅ Certo', { timeout: 90000 });
  check(true, `simulado técnico: ${sql.id} certo na base B`);

  // Item 4: o case curto, com uma opção errada.
  const itCase = e1.itens[3];
  const etapa = CASES[itCase.caseId].etapas[itCase.etapa];
  await page.locator('.sim-numeros button').nth(3).click();
  await opcao(page, etapa.opcoes.find((_, i) => i !== etapa.resposta)).click();

  // Pausa: relógio parado (10 min de relógio não contam) e o item escondido.
  await page.click('button:has-text("Pausar")');
  await page.waitForSelector('text=Simulado pausado');
  check(await page.locator('.tec-simulado .choice').count() === 0, 'simulado técnico: pausado, o item fica escondido');
  const antes = await page.locator('[role="timer"]').getAttribute('aria-label');
  await page.clock.fastForward('10:00');
  await page.waitForTimeout(300);
  check(await page.locator('[role="timer"]').getAttribute('aria-label') === antes, `simulado técnico: a pausa congela o relógio (${antes})`);
  await page.click('button:has-text("Retomar")');
  await page.waitForSelector('.tec-simulado .choice');

  // Tempo esgotado: 31 minutos depois, o relatório aparece sozinho.
  await page.clock.fastForward('31:00');
  await page.waitForSelector('h2:has-text("Relatório do simulado de entrevista técnica")', { timeout: 15000 });
  check(await page.locator('text=O tempo acabou').count() === 1, 'simulado técnico: o tempo acabou e o simulado foi entregue');
  check(await page.locator('.tec-houve-pausa').count() === 1, 'simulado técnico: o relatório diz que houve pausa');
  const linhas = await page.locator('.tec-tabela tbody tr').allInnerTexts();
  check(linhas.length === 4 && /Certo/.test(linhas[0]) && /Não respondido/.test(linhas[1]) && /Não respondido/.test(linhas[2]) && /Errado/.test(linhas[3]),
    `simulado técnico: certo, não respondidos (não contam como erro) e errado, com o tempo de cada item (${linhas.join(' / ')})`);
  check(await page.locator('.tec-revisar li').count() === 3, 'simulado técnico: 3 itens em "O que revisar"');
  const salvo = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_KEY);
  const regs = Object.values(salvo.simuladosTecnicos || {});
  check(regs.length === 1 && regs[0].motivo === 'tempo' && regs[0].pausas === 1
    && regs[0].itens.map((i) => i.resultado).join() === 'certo,sem-resposta,sem-resposta,errado',
  `simulado técnico: o histórico fica no progresso (${JSON.stringify(regs.map((r) => [r.motivo, r.pausas]))})`);
  check(salvo.events.some((ev) => ev.modo === 'case' && ev.caseId === `${itCase.caseId}#${itCase.etapa + 1}` && !ev.correto),
    'simulado técnico: a etapa do case errada vira evento, como na Sala de Cases');

  // O seguinte não repete os itens de SQL nem o case do anterior.
  await page.click('button:has-text("Fazer outro simulado")');
  const e2 = await comecar(page);
  const anteriores = new Set(e1.itens.map(chave));
  const repetidos = e2.itens.filter((i) => i.tipo === 'sql' || i.tipo === 'case').map(chave).filter((k) => anteriores.has(k));
  check(repetidos.length === 0, `simulado técnico: o seguinte não repete o anterior (${e2.itens.map(chave)})`);
  await ctx.close();

  // ---------- Celular (modo leve) ----------
  const celCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await celCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, progresso]);
  const cel = await celCtx.newPage();
  watch(cel);
  const pesados = [];
  cel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || PESADOS.test(u)) pesados.push(u); });
  await cel.clock.install({ time: new Date('2027-01-12T09:00:00Z') });
  await cel.goto(BASE + '#/selecao/entrevista-tecnica');
  const ec = await comecar(cel);
  check(ec.light === true && ec.itens[0].tipo === 'escolha' && ec.itens[1].tipo === 'escolha',
    `celular: as questões de SQL viram escolhas (${ec.itens.map((i) => i.tipo)})`);
  const certo = escolhaDoItem(ec.itens[0]);
  await opcao(cel, certo.opcoes[certo.resposta]).tap();
  await cel.tap('button:has-text("Próximo →")');
  await cel.tap('button:has-text("Pausar")');
  await cel.waitForSelector('text=Simulado pausado');
  await cel.tap('button:has-text("Retomar")');
  await cel.tap('.sim-acoes button:has-text("Entregar")');
  await cel.tap('dialog button:has-text("Entregar agora")');
  await cel.waitForSelector('h2:has-text("Relatório do simulado de entrevista técnica")');
  check(/1 de 4/.test(await cel.locator('.apt-nota').innerText()) && await cel.locator('.tec-houve-pausa').count() === 1,
    'celular: relatório com 1 de 4 certos e a pausa');
  const largura = await cel.evaluate(() => document.documentElement.scrollWidth);
  check(largura <= 390, `celular: o relatório cabe na largura (${largura} px)`);
  check(pesados.length === 0, `celular: o simulado técnico não baixa .wasm, DuckDB nem editor (${pesados.join(', ')})`);
  await celCtx.close();
};
