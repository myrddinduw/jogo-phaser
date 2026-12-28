// Fumaça do app empacotado, com Playwright _electron: confere o conteúdo do pacote (app.asar sem .map, sem o DuckDB
// "mvp" e sem node_modules, nada desempacotado, idiomas só pt-BR e en-US), abre o executável (EXE), confere o endurecimento (origem
// app://detetive/, sem Node no renderer, preload, CSP, só o DuckDB "eh", nada de rede, links https fora do app) e o
// fluxo do AuroraOS: login com o crachá, selo TREINAMENTO, d1-01 resolvido no Correio, "Copiar código" no Meu crachá
// (a área de transferência recebe o código DD1.), "Exportar portfólio" no Relatório (o HTML baixado traz o nome, o
// d1-01 e a consulta digitada), o Caderno (o guiado abre e Ctrl+Enter roda a 1ª consulta) e, na segunda abertura com o mesmo perfil, o crachá com o mesmo nome
// e o d1-01 resolvido; com o progresso da fase 3 semeado (promoção vista), #/missao/m-01 abre o Pipeline e a etapa 1
// (escolha, respondida pelo texto da opção lida do YAML) fica certa.
//   EXE=release/linux-unpacked/detetive-de-dados xvfb-run -a node teste-fumaca.cjs
// DETETIVE_SEM_SANDBOX=1 acrescenta --no-sandbox (só para contêiner que roda como root).
// O pacote publicado sai com o fuse do inspect desligado (a fumaça confere no binário de EXE); o Playwright precisa do
// inspect, então o app é aberto a partir de uma cópia da pasta com só esse fuse ligado (fuses.cjs, copiaComInspect),
// em release/fumaca-inspect/, apagada no fim. O conteúdo do pacote é conferido na pasta original.
const { _electron } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parse: parseYaml } = require('yaml');
const { lerFuses, copiaComInspect, INSPECT } = require('./fuses.cjs');

const EXE = process.env.EXE;
if (!EXE) {
  console.error('Defina EXE com o executável empacotado (ex.: release/linux-unpacked/detetive-de-dados).');
  process.exit(2);
}
const COPIA = path.join(__dirname, 'release', 'fumaca-inspect');

// No Windows o processo do Electron pode segurar uma DLL por alguns instantes depois do close(): o rmSync repete em
// EPERM/EBUSY e, se ainda assim falhar, só avisa (a pasta temporária não entra nos artifacts; os testes já passaram).
function apagarPasta(pasta) {
  try {
    fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch (e) {
    console.warn(`aviso: não deu para apagar ${pasta} (${e.code ?? e.message}); siga sem ela`);
  }
}
let exeDaFumaca = null; // executável da cópia com o inspect ligado (preenchido no começo da fumaça)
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
  const app = await _electron.launch({ executablePath: exeDaFumaca, args, timeout: 60000 });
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

const NOME = 'Alex M.';
const CONTEUDO = path.join(__dirname, '..', 'content');
const lerYaml = (...p) => parseYaml(fs.readFileSync(path.join(CONTEUDO, ...p), 'utf8'));
const conceitosDe = (d) => fs.readdirSync(path.join(CONTEUDO, d)).filter((f) => f.endsWith('.yaml')).flatMap((f) => lerYaml(d, f).conceitos);
/** Fase 3 (D1–D3 dominados, chefes resolvidos) com a primeira promoção vista: o Portal de Dados aberto. */
function progressoFase3(atual) {
  const quando = '2026-12-20T10:00:00.000Z';
  const records = { ...(atual?.records ?? {}) };
  for (const id of ['d1-15', 'd2-18', 'd3-18']) {
    records[id] = { caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2, solvedAt: quando, updatedAt: quando };
  }
  const concepts = [...new Set(['d1', 'd2', 'd3'].flatMap(conceitosDe))];
  return { reviews: {}, events: [], historias: {}, ...atual, records, placement: { concepts, updatedAt: quando }, promocoesVistas: ['promocao-1'] };
}
const janela = (page, tipo) => page.locator(`section[role="dialog"][data-janela="${tipo}"]`);

(async () => {
  // ---------- Fuses ----------
  const exe = path.resolve(__dirname, EXE);
  const { fio } = lerFuses(exe);
  check(fio[INSPECT] === '0', `pacote publicado com o fuse do inspect desligado (fio ${fio})`);
  exeDaFumaca = await copiaComInspect(exe, COPIA);
  const fioCopia = lerFuses(exeDaFumaca).fio;
  check(fioCopia[INSPECT] === '1' && fioCopia.slice(0, INSPECT) + fioCopia.slice(INSPECT + 1) === fio.slice(0, INSPECT) + fio.slice(INSPECT + 1),
    `cópia da fumaça só com o inspect ligado (fio ${fioCopia})`);

  // ---------- Conteúdo do pacote ----------
  // app.asar ao lado do executável (linux-unpacked/ e win-unpacked/): só o necessário, sem mapas nem o DuckDB "mvp".
  const pastaExe = path.dirname(path.resolve(__dirname, EXE));
  const asar = path.join(pastaExe, 'resources', 'app.asar');
  if (fs.existsSync(asar)) {
    const itens = require('@electron/asar').listPackage(asar).map((f) => f.split(path.sep).join('/'));
    check(!itens.some((f) => f.endsWith('.map')), 'app.asar sem mapas .map');
    check(!itens.some((f) => /duckdb.*mvp/.test(f)) && itens.some((f) => /\/duckdb-eh[^/]*\.wasm$/.test(f)), 'app.asar com o DuckDB "eh" e sem o "mvp"');
    check(!itens.some((f) => f.startsWith('/node_modules')), 'app.asar sem node_modules');
    check(!fs.existsSync(path.join(pastaExe, 'resources', 'app.asar.unpacked')), 'nada desempacotado ao lado do asar');
    const idiomas = fs.readdirSync(path.join(pastaExe, 'locales')).sort();
    check(JSON.stringify(idiomas) === JSON.stringify(['en-US.pak', 'pt-BR.pak']), `idiomas do Chromium só pt-BR e en-US (${idiomas.join(', ')})`);
  }

  // ---------- Primeira abertura ----------
  let { app, page, erros, pedidos, t } = await abrir();
  await page.waitForSelector('.os-login', { timeout: 60000 });
  console.log(`login do AuroraOS em ${Date.now() - t} ms desde o launch`);
  check(await page.locator('.topbar').count() === 0, 'o app instalado abre direto no AuroraOS (sem o site)');
  check(await page.locator('button:has-text("Primeira vez? Fazer o nivelamento (5 min)")').count() === 1, 'primeira abertura: crachá novo com o convite ao nivelamento');
  await page.screenshot({ path: path.join(SHOTS, '1-login.png') });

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

  // Login com o nome do crachá.
  await page.fill('.os-login input', NOME);
  await page.click('button:has-text("Entrar no expediente")');
  await page.waitForSelector('.os-barra');
  const selo = (await page.locator('.os-selo').textContent()).trim();
  check(selo === 'TREINAMENTO', `mesa do AuroraOS com o selo ${selo}`);
  await page.screenshot({ path: path.join(SHOTS, '2-mesa.png') });

  // Caso d1-01 no Correio, pedido pela ponte de rotas (como os links das telas).
  await page.evaluate(() => {
    location.hash = '#/caso/d1-01';
  });
  const J = 'section[data-janela="correio"]';
  await page.waitForSelector(`${J} .case`);
  await pularCartoes(page);
  await page.click(`${J} .cm-content`);
  await page.keyboard.press('Control+a');
  await page.keyboard.type("SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private';");
  await page.keyboard.press('Escape');
  const tq = Date.now();
  await page.click(`${J} >> text=Entregar resposta`);
  await page.waitForTimeout(300);
  const pular = page.locator(`${J} .previsao >> text=Pular`);
  if (await pular.count()) await pular.click();
  await page.waitForSelector(`${J} >> text=Caso resolvido`, { timeout: 90000 });
  console.log(`primeira consulta (instancia o wasm e carrega o Aurora) em ${Date.now() - tq} ms`);
  check(await page.evaluate(() => location.hash) === '#/os', 'caso d1-01 resolvido no Correio do AuroraOS');
  await page.screenshot({ path: path.join(SHOTS, '3-correio-resolvido.png') });
  await page.keyboard.press('Control+F4');
  await janela(page, 'correio').waitFor({ state: 'detached' });

  // Meu crachá: "Copiar código" põe o código DD1. na área de transferência do sistema.
  await app.evaluate(({ clipboard }) => clipboard.writeText('vazio'));
  await page.click('.os-icone-mesa[data-app="perfil"]');
  await page.click('section[data-janela="perfil"] button:has-text("Copiar código")');
  await page.waitForSelector('section[data-janela="perfil"] >> text=Código copiado', { timeout: 15000 });
  const copiado = await app.evaluate(({ clipboard }) => clipboard.readText());
  check(copiado.startsWith('DD1.'), `"Copiar código" no crachá: a área de transferência recebe o código (${copiado.slice(0, 12)}…, ${copiado.length} caracteres)`);
  await page.screenshot({ path: path.join(SHOTS, '4-cracha-copiado.png') });

  // Relatório: "Exportar portfólio" baixa o HTML pelo caminho normal do Electron (will-download). O espião só troca a
  // caixa "Salvar como" por um caminho fixo; nada no main.cjs muda.
  const destino = path.join(PERFIL, 'portfolio.html');
  await app.evaluate(({ session }, arq) => {
    session.defaultSession.once('will-download', (_e, item) => {
      item.setSavePath(arq);
      globalThis.__download = { nome: item.getFilename(), estado: 'baixando' };
      item.once('done', (_ev, estado) => { globalThis.__download.estado = estado; });
    });
  }, destino);
  await page.keyboard.press('Control+F4');
  await page.click('.os-icone-mesa[data-app="relatorio"]');
  await page.click('section[data-janela="relatorio"] button:has-text("Exportar portfólio")');
  let baixado = null;
  for (let i = 0; i < 100 && baixado?.estado !== 'completed'; i++) {
    await page.waitForTimeout(100);
    baixado = await app.evaluate(() => globalThis.__download ?? null);
  }
  const portfolio = baixado?.estado === 'completed' ? fs.readFileSync(destino, 'utf8') : '';
  check(
    /^portfolio-detetive-de-dados-\d{4}-\d{2}-\d{2}\.html$/.test(baixado?.nome ?? '') && portfolio.includes(`Portfólio de SQL · ${NOME}`)
      && portfolio.includes('100% sintéticos') && portfolio.includes('Os clientes private') && portfolio.includes('Sua consulta'),
    `"Exportar portfólio" no Relatório baixa o HTML no app empacotado (${JSON.stringify(baixado)}, ${portfolio.length} bytes)`,
  );
  await page.screenshot({ path: path.join(SHOTS, '4b-relatorio-portfolio.png') });

  // Caderno: o guiado abre e a 1ª consulta roda no DuckDB do app (Ctrl+Enter no editor da célula).
  await page.keyboard.press('Control+F4');
  await page.click('.os-icone-mesa[data-app="caderno"]');
  const C = 'section[data-janela="caderno"]';
  await page.click(`${C} button:has-text("Abrir o guiado: Fechamento do D3")`);
  await page.click(`${C} li[data-celula="c3"] .cm-content`);
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector(`${C} li[data-celula="c3"] .caderno-resultado table`, { timeout: 30000 });
  check(await page.locator(`${C} li[data-celula="c3"] tbody tr`).count() === 8, 'Caderno: Ctrl+Enter roda a 1ª consulta do guiado no app empacotado (8 categorias)');
  await page.screenshot({ path: path.join(SHOTS, '4c-caderno.png') });
  await page.keyboard.press('Control+F4');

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
  await page.waitForSelector('.os-login', { timeout: 60000 });
  console.log(`segunda abertura: login em ${Date.now() - t} ms`);
  const nome = (await page.locator('.os-cracha-nome').textContent()).trim();
  check(nome === NOME && await page.locator('.os-login input').count() === 0, `segunda abertura: o crachá já traz o nome (${nome}), sem pedir de novo`);
  const salvo = JSON.parse(await page.evaluate(() => localStorage.getItem('detetive.progress.v1')) || 'null');
  check(!!salvo?.records?.['d1-01']?.solved, 'segunda abertura com o mesmo perfil mantém o d1-01 resolvido');
  await page.click('button:has-text("Entrar no expediente")');
  await page.waitForSelector('.os-barra');
  await page.screenshot({ path: path.join(SHOTS, '5-segunda-abertura.png') });

  // Missão de dados: progresso da fase 3 semeado, #/missao/m-01 abre o Pipeline e a etapa 1 é respondida pelo texto.
  await page.evaluate((p) => localStorage.setItem('detetive.progress.v1', JSON.stringify(p)), progressoFase3(salvo));
  await page.reload();
  // Recarregar na mesma sessão volta direto à mesa; o crachá só aparece se a sessão tiver acabado.
  await page.waitForSelector('.os-barra, .os-login', { timeout: 60000 });
  if (await page.locator('.os-login').count()) await page.click('button:has-text("Entrar no expediente")');
  await page.waitForSelector('.os-barra');
  check((await page.locator('.os-selo').textContent()).trim() === 'PRODUÇÃO · LEITURA', 'fase 3 semeada: selo PRODUÇÃO · LEITURA');
  const m01 = fs.readdirSync(path.join(CONTEUDO, 'missoes')).map((f) => f.endsWith('.yaml') && lerYaml('missoes', f)).find((m) => m && m.id === 'm-01');
  const etapa1 = m01.etapas[0];
  await page.evaluate(() => {
    location.hash = '#/missao/m-01';
  });
  const P = 'section[data-janela="pipeline"]';
  await page.waitForSelector(`${P} .question.etapa`, { timeout: 30000 });
  check(await page.evaluate(() => location.hash) === '#/os', '#/missao/m-01 abre o Pipeline do AuroraOS');
  await page.locator(P).getByRole('radio', { name: etapa1.opcoes[etapa1.resposta], exact: true }).click();
  await page.click(`${P} >> text=Confirmar resposta`);
  await page.waitForSelector(`${P} >> text=Etapa 1 de ${m01.etapas.length} certa`, { timeout: 30000 });
  check(true, `m-01: etapa 1 de ${m01.etapas.length} certa no Pipeline do app empacotado`);
  await page.screenshot({ path: path.join(SHOTS, '6-pipeline-m01.png') });
  check(erros.length === 0, `sem erro no console na segunda abertura (${JSON.stringify(erros)})`);
  await app.close();
  apagarPasta(PERFIL);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
}).finally(() => {
  apagarPasta(COPIA);
  process.exit(process.exitCode ?? 0);
});
