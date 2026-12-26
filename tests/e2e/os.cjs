// Teste de ponta a ponta da casca do AuroraOS (computador do banco) no Chromium headless sobre o `vite preview`:
// login com crachá, mesa, barra de tarefas, molduras, atalhos, ponte de rotas e o site sem o pacote do AuroraOS.
// Roda depois do smoke e da Trilha (scripts/e2e.sh). Cada verificação imprime ✓ ou ✗; sai com código 1 se alguma
// falhar. SHOTS=<pasta>: salva telas de 1280×720 e 1920×1080 nos dois temas.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.E2E_BASE || 'http://localhost:4173/'; // E2E_BASE: outro servidor
const SHOTS = process.env.SHOTS || '';
const CHAVE_PERFIL = 'detetive.os.perfil';
const EVENTO_PERFIL = 'detetive-os-perfil';
const ALTURA_BARRA = 44;
const TITULOS_DA_MESA = {
  correio: 'Correio interno', terminal: 'Terminal SQL', arquivos: 'Arquivos', manual: 'Manual do Analista', agenda: 'Agenda',
  rh: 'Intranet RH', predio: 'Prédio Aurora', relatorio: 'Relatório do expediente', perfil: 'Meu crachá',
};
const PACOTE_DO_OS = /AuroraOS|\/inter-|jetbrains-mono/i;

let falhas = 0;
const ok = (msg) => console.log('✓', msg);
const falha = (msg) => { falhas++; console.log('✗', msg); };
const check = (cond, msg) => (cond ? ok(msg) : falha(msg));
async function etapa(nome, f) {
  try { await f(); } catch (e) { falha(`${nome}: ${String(e.message).split('\n')[0]}`); }
}

async function entrar(page, nome = 'Alex M.') {
  await page.waitForSelector('.os-login');
  const campo = page.locator('.os-login input');
  if (await campo.count()) await campo.fill(nome);
  await page.click('button:has-text("Entrar no expediente")');
  await page.waitForSelector('.os-barra');
}
const janela = (page, tipo) => page.locator(`section[role="dialog"][data-janela="${tipo}"]`);
const encaixeDe = async (page, tipo) => (await janela(page, tipo).getAttribute('class')).match(/os-encaixe-(\w+)/)[1];
const focada = async (page) => page.evaluate(() => document.querySelector('.os-barra-app[aria-pressed="true"]')?.getAttribute('data-app') ?? null);
/** Pede uma janela como fazem os links das telas reaproveitadas (a ponte de rotas troca o hash por #/os). */
async function pedir(page, hash, tipo) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await janela(page, tipo).waitFor();
}

(async () => {
  const browser = await chromium.launch();
  const erros = [];
  const vigiar = (page, onde) => {
    page.on('pageerror', (e) => erros.push(`${onde}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') erros.push(`${onde}: ${m.text()}`); });
  };

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  vigiar(page, 'AuroraOS');

  await etapa('primeira abertura mostra o login; com perfil corrompido também', async () => {
    await page.goto(BASE + '#/os');
    await page.waitForSelector('.os-login');
    check(await page.locator('label:has-text("Que nome vai no seu crachá?")').count() === 1, 'primeira abertura: login com o campo do nome do crachá');
    check(await page.locator('button:has-text("Primeira vez? Fazer o nivelamento (5 min)")').count() === 1, 'primeira abertura: convite ao nivelamento');
    check(await page.locator('.topbar').count() === 0, 'primeira abertura: o site não aparece');
    await page.click('button:has-text("Entrar no expediente")');
    check(await page.locator('[role="alert"]:has-text("Escreva o nome que vai no crachá.")').count() === 1, 'login: nome vazio explica o que falta');
    await page.evaluate((k) => localStorage.setItem(k, '{'), CHAVE_PERFIL);
    await page.reload();
    await page.waitForSelector('.os-login');
    check(await page.locator('.os-login input').count() === 1, 'perfil corrompido: login de novo, sem tela branca');
  });

  await etapa('login leva à mesa com selo TREINAMENTO, expediente e relógio', async () => {
    await entrar(page);
    const selo = (await page.locator('.os-selo').textContent()).trim();
    check(selo === 'TREINAMENTO', `mesa: selo do ambiente (${selo})`);
    const exp = (await page.locator('.os-expediente-texto').textContent()).trim();
    check(/^Expediente: \d+ de \d+ (item|itens) · \d+ min$|^Expediente livre/.test(exp), `mesa: expediente na barra (${exp})`);
    const hora = (await page.locator('.os-relogio b').textContent()).trim();
    check(/^\d\d:\d\d$/.test(hora), `mesa: relógio (${hora})`);
    check(await page.locator('.os-sessao:has-text("Sessão de hoje")').count() === 1, 'mesa: widget da Sessão de hoje aberto');
    const perfil = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), CHAVE_PERFIL);
    check(perfil?.nome === 'Alex M.' && perfil?.tema === 'corporativo', 'login: perfil salvo no aparelho, no tema Corporativo');
  });

  await etapa('cada ícone da mesa abre uma janela role=dialog com o título do app', async () => {
    for (const [tipo, titulo] of Object.entries(TITULOS_DA_MESA)) {
      await page.click(`.os-icone-mesa[data-app="${tipo}"]`);
      const j = janela(page, tipo);
      await j.waitFor();
      const rotulo = await page.evaluate((t) => {
        const s = document.querySelector(`section[role="dialog"][data-janela="${t}"]`);
        return document.getElementById(s.getAttribute('aria-labelledby'))?.textContent ?? '';
      }, tipo);
      const pressionado = await focada(page);
      check(rotulo === titulo && pressionado === tipo, `ícone ${titulo}: janela role=dialog com o título e o botão da barra pressionado`);
      await j.locator('button[aria-label="Fechar (Ctrl+F4)"]').click();
      await j.waitFor({ state: 'detached' });
    }
  });

  await etapa('Tab fica preso na janela ativa', async () => {
    await page.click('.os-icone-mesa[data-app="perfil"]');
    await janela(page, 'perfil').waitFor();
    let dentro = true;
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press(i % 7 === 6 ? 'Shift+Tab' : 'Tab');
      dentro = dentro && await page.evaluate(() => !!document.activeElement?.closest('section[data-janela="perfil"]'));
    }
    check(dentro, 'Tab e Shift+Tab não saem da janela ativa');
    await page.keyboard.press('Control+F4');
    await janela(page, 'perfil').waitFor({ state: 'detached' });
  });

  await etapa('Ctrl+F7, Ctrl+F8, Ctrl+F10, Ctrl+F6 e Ctrl+F4 mudam encaixe, foco e fecham', async () => {
    await pedir(page, '#/perfil', 'perfil');
    await pedir(page, '#/revisao', 'agenda');
    check(await focada(page) === 'agenda' && await encaixeDe(page, 'agenda') === 'max', 'atalhos: a última janela aberta fica focada e maximizada');
    await page.keyboard.press('Control+F7');
    check(await encaixeDe(page, 'agenda') === 'esquerda', 'Ctrl+F7 encaixa à esquerda');
    await page.keyboard.press('Control+F6');
    check(await focada(page) === 'perfil', 'Ctrl+F6 alterna para a outra janela');
    await page.keyboard.press('Control+F8');
    check(await encaixeDe(page, 'perfil') === 'direita' && await encaixeDe(page, 'agenda') === 'esquerda', 'Ctrl+F8 encaixa à direita; as duas lado a lado');
    const [a, b] = [await janela(page, 'agenda').boundingBox(), await janela(page, 'perfil').boundingBox()];
    check(Math.abs(a.width - 640) <= 1 && Math.abs(b.x - 640) <= 1, `meia tela: cada janela com metade da largura (${a.width} e ${b.x})`);
    await page.keyboard.press('Control+F10');
    check(await encaixeDe(page, 'perfil') === 'max', 'Ctrl+F10 maximiza');
    await page.keyboard.press('Control+F4');
    await janela(page, 'perfil').waitFor({ state: 'detached' });
    check(await focada(page) === 'agenda', 'Ctrl+F4 fecha a focada e o foco vai para a de baixo');
    await page.keyboard.press('Control+F4');
    await janela(page, 'agenda').waitFor({ state: 'detached' });
  });

  await etapa('redimensionar para 1920×1080 e de volta: a janela maximizada ocupa a área acima da barra', async () => {
    await pedir(page, '#/perfil', 'perfil');
    for (const [w, h] of [[1920, 1080], [1280, 720]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(100);
      const box = await janela(page, 'perfil').boundingBox();
      const barra = await page.locator('.os-barra').boundingBox();
      check(box.x === 0 && box.y === 0 && box.width === w && box.height === h - ALTURA_BARRA && barra.y === h - ALTURA_BARRA,
        `${w}×${h}: maximizada em ${box.x},${box.y} ${box.width}×${box.height}, barra em y=${barra.y}`);
    }
    await page.keyboard.press('Control+F4');
  });

  await etapa('tema Retrô fica salvo depois de recarregar', async () => {
    await page.evaluate(([k, ev]) => {
      const p = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify({ ...p, tema: 'retro' }));
      window.dispatchEvent(new Event(ev));
    }, [CHAVE_PERFIL, EVENTO_PERFIL]);
    check(await page.getAttribute('.os', 'data-tema') === 'retro', 'tema Retrô aplicado na hora, pelo evento do perfil');
    await page.reload();
    await page.waitForSelector('.os-barra');
    check(await page.getAttribute('.os', 'data-tema') === 'retro', 'tema Retrô continua depois de recarregar (e a aba volta direto à mesa)');
    await page.evaluate(([k, ev]) => {
      const p = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify({ ...p, tema: 'corporativo' }));
      window.dispatchEvent(new Event(ev));
    }, [CHAVE_PERFIL, EVENTO_PERFIL]);
  });

  await etapa('#/perfil e #/ dentro do AuroraOS não mostram o site; o hash volta para #/os', async () => {
    await pedir(page, '#/perfil', 'perfil');
    check(await page.locator('.topbar').count() === 0 && await page.evaluate(() => location.hash) === '#/os', '#/perfil abre o Meu crachá, sem o site, e o hash volta para #/os');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForFunction(() => location.hash === '#/os');
    check(await page.locator('.topbar').count() === 0 && await page.locator('.os-barra').count() === 1, '#/ continua no AuroraOS');
    await page.goBack();
    await page.waitForTimeout(200);
    check(await page.locator('.topbar').count() === 0 && await page.locator('.os-barra').count() === 1, 'Voltar do navegador continua no AuroraOS');
    await page.keyboard.press('Control+F4');
  });

  await etapa('o mesmo item da Sessão de hoje abre o Correio de novo depois de fechar', async () => {
    for (const vez of [1, 2]) {
      if (await page.locator('.os-sessao').count() === 0) await page.click('.os-barra-sessao');
      await page.click('.os-sessao .session-list a:has-text("Caso novo")');
      await janela(page, 'correio').waitFor();
      check(await page.evaluate(() => location.hash) === '#/os' && await page.locator('.os-sessao').count() === 0, `item da Sessão de hoje, ${vez}ª vez: Correio aberto, widget fechado, hash em #/os`);
      await janela(page, 'correio').locator('button[aria-label="Fechar (Ctrl+F4)"]').click();
      await janela(page, 'correio').waitFor({ state: 'detached' });
    }
  });

  await etapa('a barra minimiza e restaura; F6 leva o foco para a barra', async () => {
    await page.click('.os-icone-mesa[data-app="manual"]');
    await janela(page, 'manual').waitFor();
    await page.click('.os-barra-app[data-app="manual"]');
    check(await janela(page, 'manual').isHidden() && await focada(page) === null, 'botão da barra na janela focada minimiza');
    await page.click('.os-barra-app[data-app="manual"]');
    check(await janela(page, 'manual').isVisible() && await focada(page) === 'manual', 'botão da barra restaura e foca');
    await page.keyboard.press('F6');
    check(await page.evaluate(() => !!document.activeElement?.closest('.os-barra')), 'F6 leva o foco para a barra de tarefas');
    await page.keyboard.press('Control+F4');
  });
  await ctx.close();

  await etapa('Primeira vez? abre o nivelamento já na entrada', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const p = await c.newPage();
    vigiar(p, 'nivelamento');
    await p.goto(BASE + '#/os');
    await p.fill('.os-login input', 'Sam');
    await p.click('button:has-text("Primeira vez? Fazer o nivelamento (5 min)")');
    await janela(p, 'nivelamento').waitFor();
    check(await focada(p) === 'nivelamento', 'convite ao nivelamento entra e abre a janela do Nivelamento');
    await c.close();
  });

  await etapa('o site sem #/os não baixa o pacote do AuroraOS', async () => {
    for (const [onde, opcoes] of [['computador', { viewport: { width: 1280, height: 860 } }], ['celular', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
      const c = await browser.newContext(opcoes);
      const p = await c.newPage();
      vigiar(p, `site ${onde}`);
      const baixados = [];
      p.on('request', (r) => { if (PACOTE_DO_OS.test(r.url())) baixados.push(r.url()); });
      await p.goto(BASE + '#/');
      await p.waitForSelector('.topbar');
      await p.waitForLoadState('networkidle');
      await p.evaluate(() => { location.hash = '#/perfil'; });
      await p.waitForTimeout(300);
      check(baixados.length === 0 && await p.locator('.os').count() === 0, `site no ${onde}: sem AuroraOS e sem as fontes dele (${baixados.length}${baixados.length ? ': ' + baixados.join(', ') : ''})`);
      await c.close();
    }
  });

  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const tema of ['corporativo', 'retro']) {
      for (const [w, h] of [[1280, 720], [1920, 1080]]) {
        await etapa(`telas ${tema} ${w}×${h}`, async () => {
          const c = await browser.newContext({ viewport: { width: w, height: h } });
          await c.addInitScript(([k, t]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ nome: 'Alex M.', tema: t, criadoEm: '2026-12-26T10:00:00.000Z' })); }, [CHAVE_PERFIL, tema]);
          const p = await c.newPage();
          await p.goto(BASE + '#/os');
          await p.waitForSelector('.os-login');
          await p.waitForTimeout(300);
          await p.screenshot({ path: path.join(SHOTS, `${tema}-${w}x${h}-1-login.png`) });
          await entrar(p);
          await p.waitForTimeout(300);
          await p.screenshot({ path: path.join(SHOTS, `${tema}-${w}x${h}-2-mesa.png`) });
          await p.click('.os-icone-mesa[data-app="correio"]');
          await janela(p, 'correio').waitFor();
          await p.keyboard.press('Control+F7');
          await pedir(p, '#/revisao', 'agenda');
          await p.keyboard.press('Control+F8');
          await p.click('.os-barra-sessao');
          await p.waitForTimeout(800);
          await p.screenshot({ path: path.join(SHOTS, `${tema}-${w}x${h}-3-janelas.png`) });
          await c.close();
        });
      }
    }
    ok(`telas salvas em ${SHOTS}`);
  }

  check(erros.length === 0, `sem erros no console da página ${erros.length ? JSON.stringify(erros) : ''}`);
  await browser.close();
  if (falhas > 0) { console.error(`✗ ${falhas} verificação(ões) do AuroraOS falharam`); process.exit(1); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
