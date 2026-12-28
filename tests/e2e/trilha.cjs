// Teste de ponta a ponta da Trilha de Seleção no Chromium headless sobre o `vite preview` (porta 4173).
// Roda depois do smoke (scripts/e2e.sh). Cada verificação imprime ✓ ou ✗; sai com código 1 se alguma falhar.
const fs = require('fs');
const path = require('path');
const { parse } = require('yaml');
const { chromium } = require('playwright');

const BASE = process.env.E2E_BASE || 'http://localhost:4173/'; // E2E_BASE: outro servidor, para depurar
const STORAGE_KEY = 'detetive.progress.v1';
const CASE_FILE = path.join(__dirname, '../../content/cases/01-telecom-churn.yaml');
const PESADO = /\.wasm(\?|$)|CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror|SqlEditor|SqlEtapa|DadosPainel/i;
const ID_QUESTAO = /^[a-z]+:\d+:[123]$/;

let falhas = 0;
const ok = (msg) => console.log('✓', msg);
const falha = (msg) => { falhas++; console.log('✗', msg); };
const check = (cond, msg) => (cond ? ok(msg) : falha(msg));
/** Uma verificação: se algo lança (seletor que não aparece), marca ✗ e segue para a próxima. */
async function etapa(nome, f) {
  try { await f(); } catch (e) { falha(`${nome}: ${String(e.message).split('\n')[0]}`); }
}

const progresso = async (page) => JSON.parse(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY) ?? 'null');

/** CodeMirror: seleciona tudo e digita (uma linha só, para o editor não reindentar). */
async function typeSql(page, sql) {
  await page.waitForSelector('.cm-content', { timeout: 30000 });
  await page.click('.cm-content');
  await page.keyboard.press('Control+a');
  await page.keyboard.type(sql);
}

/** Resolve uma etapa de case que não é SQL (pedido, estrutura, estimativa, indicadores, recomendação). */
async function etapaSemSql(page, e, tocar) {
  const toque = (l) => (tocar ? l.tap() : l.click());
  if (e.tipo === 'pedido' || e.tipo === 'estrutura') {
    // As opções aparecem embaralhadas (semente por item): toca pelo texto, não pela posição.
    await toque(page.locator('.escolha').getByRole('radio', { name: e.opcoes[e.resposta], exact: true }));
    await toque(page.locator('.escolha button:text-is("Confirmar")'));
    await page.waitForSelector('text=✓ Isso mesmo.');
  } else if (e.tipo === 'estimativa') {
    await page.fill('#estimativa', String(e.referencia).replace('.', ','));
    await toque(page.locator('button:text-is("Conferir")'));
    await page.waitForSelector('text=✓ Dentro da faixa.');
  } else if (e.tipo === 'indicadores') {
    for (const k of e.certos) await toque(page.locator('[aria-label="Indicadores"]').getByRole('checkbox', { name: e.opcoes[k], exact: true }));
    await toque(page.locator('button:text-is("Conferir")'));
    await page.waitForSelector('text=✓ Boa escolha.');
  } else if (e.tipo === 'recomendacao') {
    await page.fill('#recomendacao', 'O churn do plano mais caro está em 30%. Recomendo rever o preço. O risco é perder receita.');
    await toque(page.locator('button:has-text("Pronto, avaliar")'));
    // "Tem pelo menos um número?" vem conferido pelo texto (há "30%") e não se marca à mão.
    const auto = page.locator('.criterio.auto input[type=checkbox]');
    check(await auto.isChecked() && await auto.isDisabled(), 'recomendação: critério do número conferido sozinho');
    for (const cb of await page.locator('.criterios input[type=checkbox]:not(:disabled)').all()) await cb.check();
    await toque(page.locator('button:has-text("Concluir autoavaliação")'));
    await page.waitForSelector('text=Recomendação completa.');
  } else {
    throw new Error(`etapa ${e.tipo} não prevista no teste`);
  }
}

/**
 * Simulado de 10 min inteiro: começa, responde as 12 (a 1ª opção de cada), confere a contagem a cada resposta,
 * opcionalmente recarrega no meio e entrega. `tocar` usa toque em vez de clique.
 */
async function simulado10(page, { tocar = false, recarregarEm = -1, rotulo }) {
  const acionar = (loc) => (tocar ? loc.tap() : loc.click());
  await acionar(page.locator('a:has-text("Simulado de 10 min")'));
  await acionar(page.locator('button:has-text("Começar agora")'));
  await page.waitForSelector('.sim-contagem');
  for (let k = 0; k < 12; k++) {
    if (k === recarregarEm) {
      await page.reload();
      await page.waitForSelector('.sim-contagem');
      const t = await page.locator('.sim-contagem').innerText();
      check(t.includes(`Questão ${k + 1} de 12`) && t.includes(`${k} respondidas`),
        `${rotulo}: recarregar no meio mantém a questão e as respostas (${t})`);
    }
    await page.waitForSelector(`.sim-contagem:has-text("Questão ${k + 1} de 12")`);
    await acionar(page.locator('.apt-opcoes .apt-opcao').first());
    await page.waitForSelector(`.sim-contagem:has-text("${k + 1} respondidas")`);
  }
  ok(`${rotulo}: as 12 questões respondidas`);
  await acionar(page.locator('.sim-acoes button:text-is("Entregar")'));
  if (!tocar) {
    // Diálogo modal: foco em "Continuar respondendo"; Esc fecha e devolve o foco a "Entregar".
    await page.waitForSelector('dialog.sim-confirmar[open]');
    check(await page.evaluate(() => document.activeElement?.textContent) === 'Continuar respondendo', `${rotulo}: foco vai para o diálogo de entrega`);
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog.sim-confirmar', { state: 'detached' });
    check(await page.evaluate(() => document.activeElement?.textContent) === 'Entregar', `${rotulo}: Esc fecha o diálogo e o foco volta`);
    await acionar(page.locator('.sim-acoes button:text-is("Entregar")'));
  }
  const conf = await page.locator('.sim-confirmar').innerText();
  check(conf.includes('Você respondeu 12 de 12'), `${rotulo}: confirmação da entrega mostra 12 de 12`);
  await acionar(page.locator('button:has-text("Entregar agora")'));
  await page.waitForSelector('text=Resultado do simulado de 10 min');
  const nota = await page.locator('.apt-nota').innerText();
  check(/\d+ de 12 \(\d+%\)/.test(nota), `${rotulo}: resultado com a nota (${nota.split('\n')[0]})`);
  check(/Tempo médio por questão: \d+/.test(nota) && nota.includes('12 respondidas'), `${rotulo}: resultado com o tempo médio`);
  const p = await progresso(page);
  const evs = (p?.events ?? []).filter((e) => ID_QUESTAO.test(e.caseId));
  check(evs.length === 12, `${rotulo}: 12 respostas gravadas no progresso (${evs.length})`);
}

(async () => {
  const browser = await chromium.launch();
  const erros = [];
  const vigiar = (page, onde) => {
    page.on('pageerror', (e) => erros.push(`${onde}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') erros.push(`${onde}: ${m.text()}`); });
  };

  // ---------- Computador ----------
  const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const desk = await deskCtx.newPage();
  vigiar(desk, 'computador');

  await etapa('computador: do início ao Centro de Seleção', async () => {
    await desk.goto(BASE);
    await desk.waitForSelector('.map-placeholder, canvas', { timeout: 20000 });
    await desk.click('a:has-text("Entrar no Centro de Seleção")');
    await desk.waitForSelector('.centro h2:has-text("Centro de Seleção")');
    check(await desk.locator('.centro-salas li').count() === 4 && await desk.locator('.centro-salas a[href="#/selecao/entrevista-tecnica"]').count() === 1,
      'computador: do início chega ao Centro de Seleção com as três salas e o Simulado de entrevista técnica');
  });

  await etapa('computador: simulado de 10 min', async () => {
    await desk.click('a:has-text("Sala de Testes")');
    await desk.waitForSelector('h2:has-text("Sala de Testes")');
    await simulado10(desk, { recarregarEm: 5, rotulo: 'computador' });
  });

  await etapa('computador: case completo', async () => {
    const c = parse(fs.readFileSync(CASE_FILE, 'utf8'));
    const prox = async () => {
      await desk.click('button.proxima');
    };
    await desk.goto(BASE + '#/selecao');
    await desk.click('a:has-text("Sala de Cases")');
    await desk.click(`a:has-text("${c.titulo}")`);
    await desk.waitForSelector(`.case-head h2:has-text("${c.titulo}")`);
    for (const [i, e] of c.etapas.entries()) {
      await desk.waitForSelector(`.etapa-titulo:has-text("Etapa ${i + 1} de ${c.etapas.length}")`);
      if (e.tipo === 'sql') {
        // Primeiro uma resposta errada (o motor confere de verdade), depois a oficial.
        await typeSql(desk, 'SELECT 1 AS x');
        await desk.click('text=Entregar resposta');
        await desk.waitForSelector('.verdict.wrong', { timeout: 90000 });
        ok('computador: etapa SQL do case recusa uma consulta errada');
        await typeSql(desk, e.consulta_oficial.replace(/\s+/g, ' ').trim());
        await desk.click('text=Entregar resposta');
        await desk.waitForSelector('text=✓ Consulta certa.', { timeout: 90000 });
        ok('computador: etapa SQL do case aceita a consulta certa (bases A e B)');
      } else {
        await etapaSemSql(desk, e, false);
      }
      await prox();
    }
    await desk.waitForSelector('text=Case resolvido!');
    const p = await progresso(desk);
    const fim = (p?.events ?? []).find((ev) => ev.caseId === c.id && ev.tipo === 'case' && ev.correto);
    check(!!fim, `computador: case "${c.titulo}" resolvido nas ${c.etapas.length} etapas e gravado no progresso`);
  });

  await etapa('computador: história STAR', async () => {
    const TITULO = 'Painel de vendas no hackathon (e2e)';
    await desk.goto(BASE + '#/selecao');
    await desk.click('a:has-text("Sala de Entrevista")');
    await desk.waitForSelector('h2:has-text("Sala de Entrevista")');
    await desk.click('button:has-text("+ Nova história")');
    await desk.locator('.ent-modelos button').first().click();
    await desk.fill('.ent-editor input[type=text] >> nth=0', TITULO);
    await desk.fill('#star-situacao', 'No hackathon da faculdade, o time tinha 24 horas.');
    await desk.fill('#star-tarefa', 'Eu cuidava dos dados de vendas.');
    await desk.fill('#star-acao', 'Limpei a base e montei as consultas em SQL.');
    await desk.fill('#star-resultado', 'O painel ficou pronto em 20 horas e ficamos em 2º lugar.');
    await desk.click('button:text-is("Salvar história")');
    await desk.waitForSelector('text=História salva.');
    await desk.reload();
    await desk.waitForSelector(`.ent-historias summary:has-text("${TITULO}")`);
    const p = await progresso(desk);
    const h = Object.values(p?.historias ?? {}).find((x) => x.titulo === TITULO && !x.apagada);
    check(!!h && /20 horas/.test(h.resultado), 'computador: história STAR salva, no progresso e na lista depois de recarregar');
  });

  await etapa('computador: cartão técnico', async () => {
    await desk.click('[role=tab]:has-text("Cartões técnicos")');
    await desk.waitForSelector('.ent-cartoes');
    await desk.click('button:has-text("Mostrar resposta")');
    await desk.click('button:text-is("Eu sabia")');
    await desk.waitForSelector('text=Cartão 2 de');
    const p = await progresso(desk);
    const rev = Object.keys(p?.reviews ?? {}).filter((k) => k.startsWith('tec:'));
    const ev = (p?.events ?? []).find((e) => e.caseId.startsWith('tec:') && e.tipo === 'cartao-tecnico' && e.correto);
    check(rev.length === 1 && !!ev && ev.caseId === rev[0], `computador: cartão técnico revisado (evento e revisão ${rev[0]} no progresso)`);
  });

  // ---------- Celular (modo leve) ----------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await ctx.newPage();
  vigiar(phone, 'celular');
  const pesados = [];
  phone.on('request', (r) => { if (PESADO.test(r.url())) pesados.push(r.url()); });

  await etapa('celular: Centro de Seleção', async () => {
    await phone.goto(BASE);
    await phone.waitForSelector('.app.light');
    await phone.locator('a:has-text("Entrar no Centro de Seleção")').tap();
    await phone.waitForSelector('.centro h2:has-text("Centro de Seleção")');
    check(await phone.locator('.centro-salas li').count() === 4, 'celular: Centro de Seleção abre no modo leve com as três salas e o Simulado de entrevista técnica');
  });

  await etapa('celular: simulado de 10 min', async () => {
    await phone.locator('a:has-text("Sala de Testes")').tap();
    await phone.waitForSelector('h2:has-text("Sala de Testes")');
    await simulado10(phone, { tocar: true, rotulo: 'celular (toque)' });
  });

  await etapa('celular: Sala de Cases e Sala de Entrevista', async () => {
    await phone.goto(BASE + '#/selecao');
    await phone.locator('a:has-text("Sala de Cases")').tap();
    await phone.locator('.sala-cases a').first().tap();
    await phone.waitForSelector('.etapa-titulo:has-text("Etapa 1")');
    await phone.goto(BASE + '#/selecao');
    await phone.locator('a:has-text("Sala de Entrevista")').tap();
    await phone.waitForSelector('h2:has-text("Sala de Entrevista")');
    await phone.locator('[role=tab]:has-text("Cartões técnicos")').tap();
    await phone.waitForSelector('button:has-text("Mostrar resposta")');
    ok('celular: Sala de Cases, um case e a Sala de Entrevista abrem no modo leve');
  });

  await etapa('celular → computador: case', async () => {
    // Etapas feitas no celular; o mesmo progresso (localStorage) num computador novo, sem o estado da aba.
    const c = parse(fs.readFileSync(CASE_FILE, 'utf8'));
    const sqlIdx = c.etapas.findIndex((e) => e.tipo === 'sql');
    await phone.goto(BASE + `#/selecao/case/${c.id}`);
    for (const [i, e] of c.etapas.entries()) {
      await phone.waitForSelector(`.etapa-titulo:has-text("Etapa ${i + 1} de ${c.etapas.length}")`);
      if (e.tipo !== 'sql') await etapaSemSql(phone, e, true);
      await phone.locator('button.proxima').tap();
    }
    await phone.waitForSelector('text=Falta só a etapa SQL');
    const json = await phone.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
    const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await pcCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, json]);
    const pc = await pcCtx.newPage();
    vigiar(pc, 'computador 2');
    await pc.goto(BASE + `#/selecao/case/${c.id}`);
    await pc.waitForSelector(`.etapa-titulo:has-text("Etapa ${sqlIdx + 1} de ${c.etapas.length}")`);
    const feitas = await pc.locator('.passos li.feita').count();
    check(feitas === c.etapas.length - 1, `celular → computador: o case abre na etapa SQL com as outras ${feitas} etapas feitas no celular`);
    await typeSql(pc, c.etapas[sqlIdx].consulta_oficial.replace(/\s+/g, ' ').trim());
    await pc.click('text=Entregar resposta');
    await pc.waitForSelector('text=✓ Consulta certa.', { timeout: 90000 });
    await pc.click('button.proxima');
    await pc.waitForSelector('text=Case resolvido!');
    const p = await progresso(pc);
    const fim = (p?.events ?? []).filter((ev) => ev.caseId === c.id && ev.tipo === 'case' && ev.correto);
    check(fim.length === 1, `celular → computador: SQL feita no computador fecha o case e grava o evento final (${fim.length})`);
    await pcCtx.close();
  });

  check(pesados.length === 0, `celular: a Trilha no modo leve não baixa .wasm, DuckDB, Phaser nem editor (${pesados.length} arquivos pesados${pesados.length ? ': ' + pesados.join(', ') : ''})`);
  check(erros.length === 0, `sem erros no console da página ${erros.length ? JSON.stringify(erros) : ''}`);

  await browser.close();
  if (falhas > 0) { console.error(`✗ ${falhas} verificação(ões) da Trilha falharam`); process.exit(1); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
