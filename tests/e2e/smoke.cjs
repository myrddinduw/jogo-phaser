// Teste de ponta a ponta no Chromium headless (o e2e o roda sobre scripts/servidor-netlify.cjs, com a CSP do netlify.toml): D1, D2 (d2-14 em etapas) e D3
// (Câmara trancada e aberta, mapa, d3-03, trava de linhas, d3-15 em etapas, d3-02 com duas mini-tabelas no celular) e as
// missões de dados (Portal fechado, "Missão não encontrada", seção da Home, missão só de escolha no celular) e a trilha
// expressa de entrevista (seção da Home, #/expressa, x-01 resolvido, 📌 no celular sem .wasm), a revisão de código
// (seção da Home, #/revisao-codigo, r-04 no computador com erros, r-06 inteiro no celular sem .wasm), a Central de
// Modelos (seção da Home, as 5 etapas no computador, a etapa 1 por toque no celular sem .wasm) e o Observatório
// (seção da Home, 4 experimentos, gráficos acessíveis, toque no celular sem .wasm), o Simulado de entrevista técnica
// (tests/e2e/simuladoTecnico.cjs: relógio do Playwright, pausa, tempo esgotado e relatório; escolhas no celular sem .wasm)
// e o Caderno (seção da Home, #/caderno com a 1ª célula do guiado no computador; 📌 no celular sem .wasm).
const fs = require('fs');
const { chromium } = require('playwright');
const { parse: parseYaml } = require('yaml');
const simuladoTecnicoE2E = require('./simuladoTecnico.cjs');
const BASE = process.env.E2E_BASE || 'http://localhost:4173/'; // E2E_BASE: outro servidor
const STORAGE_KEY = 'detetive.progress.v1';
const CSV_CABECALHO = 'data,caso,tipo,conceitos,modo,correto,dicas,segundos,confianca,variante,reflexao,previsao,previsao_confianca,linhas_reais';
const LIMITE_LEVE_MS = 3000;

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

async function openCase(page, id) {
  await page.goto(BASE + '#/caso/' + id);
  await passConcepts(page);
}


// Levar o progresso para outro aparelho: gera o código e baixa o arquivo no aparelho de origem e importa cada um
// num contexto novo, sem progresso (outro aparelho). `vigiar` acompanha as páginas novas (erros e arquivos pesados).
async function transferirProgresso(browser, origem, opcoesCtx, caseId, rotulo, vigiar, check) {
  await origem.goto(BASE + '#/perfil');
  await origem.waitForSelector('text=Levar o progresso para outro aparelho');
  await origem.click('.transferencia >> text=Gerar código');
  await origem.waitForSelector('#codigo-progresso');
  const codigo = await origem.inputValue('#codigo-progresso');
  check(codigo.startsWith('DD1.'), `${rotulo}: código de progresso gerado (${codigo.length} caracteres)`);
  const [download] = await Promise.all([origem.waitForEvent('download'), origem.click('.transferencia >> text=Baixar arquivo (.json)')]);
  check(/^detetive-progresso-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()), `${rotulo}: arquivo de progresso baixado (${download.suggestedFilename()})`);
  const caminho = await download.path();
  for (const via of ['código', 'arquivo']) {
    const ctx = await browser.newContext(opcoesCtx);
    const outro = await ctx.newPage();
    vigiar(outro);
    await outro.goto(BASE + '#/perfil');
    await outro.waitForSelector('#importar-progresso');
    const antes = await outro.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
    check(!antes || !JSON.parse(antes).records[caseId], `${rotulo}: aparelho novo começa sem o ${caseId}`);
    if (via === 'código') await outro.fill('#importar-progresso', 'Meu progresso:\n' + codigo + '\n');
    else await outro.setInputFiles('.transferencia input[type=file]', caminho);
    await outro.locator('.transferencia').getByRole('button', { name: 'Importar', exact: true }).click();
    const status = outro.locator('.transferencia [role=status]');
    await status.waitFor();
    const texto = await status.innerText();
    const salvo = JSON.parse(await outro.evaluate((k) => localStorage.getItem(k), STORAGE_KEY));
    check(/^Importado:/.test(texto) && salvo.records[caseId]?.solved === true, `${rotulo}: importar pelo ${via} traz o ${caseId} resolvido (${texto})`);
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  // Violação de CSP (o e2e roda o smoke sobre scripts/servidor-netlify.cjs, com os cabeçalhos do netlify.toml) aparece
  // só no console ("Refused to … Content Security Policy"): vira erro como as exceções da página.
  const watch = (page) => {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  };
  const check = (cond, msg) => { if (!cond) throw new Error(msg); console.log('✓', msg); };

  // ---------- Computador ----------
  const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  const desk = await deskCtx.newPage();
  watch(desk);
  await desk.goto(BASE + '#/caso/d1-01');
  await desk.waitForSelector('.concept');
  check(true, 'cartão de conceito abre antes do primeiro caso do conceito');
  await passConcepts(desk);
  await typeSql(desk, "SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private';");
  await desk.click('text=Entregar resposta');
  // Prever antes de rodar: o primeiro "Entregar" abre o passo da previsão em vez de rodar.
  await desk.waitForSelector('.previsao');
  check(true, 'primeira execução de uma investigação pergunta quantas linhas você espera');
  await desk.click('.previsao .chip:text-is("11–100")');
  await desk.click('.previsao .chip:text-is("Acho que sim")');
  await desk.click('text=Entregar com essa previsão');
  await desk.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  check(true, 'caso d1-01 resolvido com a consulta digitada');
  check(await desk.locator('text=Você esperava 11–100; vieram 19. Bateu com a sua previsão.').count() === 1,
    'depois de rodar, a previsão é comparada com o resultado real');

  // Reflexão depois do acerto
  const REFLEXAO = 'Porque private é um texto e não o nome de uma coluna';
  await desk.fill('#reflexao', REFLEXAO);
  await desk.click('.reflection >> text=Guardar');
  await desk.waitForSelector('text=Anotado no seu histórico');
  const salvo = JSON.parse(await desk.evaluate((k) => localStorage.getItem(k), STORAGE_KEY));
  const ev = salvo.events.find((e) => e.caseId === 'd1-01' && e.reflexao === REFLEXAO);
  check(ev && ev.reflexao === REFLEXAO, 'reflexão salva no histórico do aparelho');
  const acerto = salvo.events.find((e) => e.caseId === 'd1-01' && e.modo === 'caso');
  check(acerto?.previsao?.faixa === '11–100' && acerto.previsao.confianca === 1 && acerto.previsao.linhas === 19,
    `previsão guardada no evento do acerto (${JSON.stringify(acerto?.previsao)})`);

  await desk.goto(BASE + '#/');
  await desk.reload();
  await desk.waitForSelector('.case-list');
  const firstStars = await desk.locator('.case-list li').first().locator('.stars').innerText();
  check(firstStars === '★★★', `estrelas persistem após recarregar (${firstStars})`);

  // Mapa: um único jogo Phaser reaproveitado (antes, cada visita ao início abria um contexto WebGL novo).
  const avisosGl = [];
  desk.on('console', (m) => { if (/Too many active WebGL contexts/i.test(m.text())) avisosGl.push(m.text()); });
  for (let i = 0; i < 6; i++) {
    await desk.goto(BASE + '#/perfil'); await desk.waitForSelector('text=Modo de jogo');
    await desk.goto(BASE + '#/'); await desk.waitForSelector('.map canvas');
  }
  check((await desk.locator('canvas').count()) === 1 && avisosGl.length === 0, `mapa reaproveita o mesmo canvas em 6 visitas, sem aviso de contextos WebGL (${avisosGl.length})`);
  check((await desk.title()) === 'Início · Detetive de Dados' && (await desk.locator('h1').count()) === 1, 'início tem <h1> e título da aba próprio');

  // Exportar CSV
  await desk.goto(BASE + '#/perfil');
  await desk.waitForSelector('text=Baixar CSV');
  const [download] = await Promise.all([desk.waitForEvent('download'), desk.click('text=Baixar CSV')]);
  const csvPath = await download.path();
  const csv = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  check(/^detetive-historico-\d{4}-\d{2}-\d{2}\.csv$/.test(download.suggestedFilename()), `CSV baixado (${download.suggestedFilename()})`);
  check(csv.split('\r\n')[0] === CSV_CABECALHO, 'CSV com o cabeçalho certo');
  check(csv.includes(REFLEXAO), 'CSV traz a reflexão');
  check(csv.includes(',11–100,1,19'), 'CSV traz a previsão de linhas');

  // Portfólio exportável (E5): HTML estático com a consulta digitada no d1-01, sem JS nem rede, com o aviso de dados sintéticos.
  await desk.waitForSelector('text=Exportar portfólio');
  const [portfolio] = await Promise.all([desk.waitForEvent('download'), desk.click('text=Exportar portfólio')]);
  check(/^portfolio-detetive-de-dados-\d{4}-\d{2}-\d{2}\.html$/.test(portfolio.suggestedFilename()), `portfólio baixado (${portfolio.suggestedFilename()})`);
  const html = fs.readFileSync(await portfolio.path(), 'utf8');
  check(html.startsWith('<!DOCTYPE html>') && html.includes('100% sintéticos') && html.includes('Banco Aurora'), 'portfólio com o aviso de dados 100% sintéticos do Banco Aurora');
  check(html.includes('Os clientes private') && html.includes('Sua consulta')
    && html.includes('SELECT nome, cidade, segmento FROM clientes WHERE segmento = &#39;private&#39;;'), 'portfólio traz o d1-01 com a consulta digitada (escapada)');
  check(!/<script|https?:\/\//i.test(html), 'portfólio sem script e sem endereço de rede');

  // Levar o progresso para outro aparelho (arquivo e código DD1.)
  await transferirProgresso(browser, desk, { viewport: { width: 1280, height: 860 }, acceptDownloads: true }, 'd1-01', 'computador', watch, check);

  // Resposta errada: explica a diferença sem revelar a resposta
  await openCase(desk, 'd1-02');
  await typeSql(desk, 'SELECT nome FROM clientes');
  await desk.click('text=Entregar resposta');
  // Um toque pula a previsão e roda; fica lembrado na sessão (os próximos casos não perguntam).
  await desk.click('.previsao >> text=Pular');
  await desk.waitForSelector('.verdict.wrong', { timeout: 60000 });
  const wrong = await desk.locator('.verdict.wrong').innerText();
  check(/1 coluna; o esperado tem 3/.test(wrong), 'resposta errada explica a diferença sem revelar a resposta');

  // Diagnóstico sem nenhuma linha do esperado: pega valores do esperado executando a oficial, recarrega e
  // entrega uma resposta com as mesmas colunas e linhas erradas.
  await typeSql(desk, "SELECT id, nome, renda_mensal FROM clientes WHERE segmento = 'alta_renda' ORDER BY renda_mensal DESC, id LIMIT 10");
  await desk.click('text=▶ Executar');
  await desk.waitForSelector('.result >> text=10 linhas', { timeout: 60000 });
  const rendasEsperadas = await desk.locator('.result tbody tr td:nth-child(3)').allInnerTexts();
  check(rendasEsperadas.length === 10, 'consulta oficial do d1-02 executada para pegar valores do esperado');
  await desk.reload();
  await passConcepts(desk);
  await typeSql(desk, "SELECT id, nome, renda_mensal FROM clientes WHERE segmento = 'varejo' ORDER BY renda_mensal DESC, id LIMIT 10");
  await desk.click('text=Entregar resposta');
  await desk.waitForSelector('.verdict.wrong', { timeout: 60000 });
  // Amostra da diferença (E2), na base de treino: até 3 linhas que sobram (da sua resposta) e até 3 que faltam (da
  // oficial); fora da amostra "Linhas que faltam", nenhuma linha do esperado aparece.
  const veredito = await desk.locator('.verdict.wrong').innerText();
  check(veredito.includes('Linhas que sobram na sua resposta') && veredito.includes('Linhas que faltam'),
    'erro de propósito no d1-02 mostra a amostra "Linhas que sobram na sua resposta" / "Linhas que faltam"');
  const tabelasDiff = desk.locator('.diff-erro .result');
  check(await tabelasDiff.count() === 2, 'amostra com as duas tabelas (sobram e faltam)');
  const sobram = await tabelasDiff.nth(0).locator('tbody tr').count();
  const faltamRendas = await tabelasDiff.nth(1).locator('tbody tr td:nth-child(3)').allInnerTexts();
  check(sobram === 3 && faltamRendas.length === 3, `no máximo 3 linhas de cada lado (sobram ${sobram}, faltam ${faltamRendas.length})`);
  check(JSON.stringify(faltamRendas) === JSON.stringify(rendasEsperadas.slice(0, 3)), 'as linhas que faltam são as 3 primeiras da oficial');
  check(/de 10 linhas/.test(await tabelasDiff.nth(1).innerText()), 'a amostra diz quantas faltam no total');
  const pagina = await desk.locator('body').innerText();
  const vazou = rendasEsperadas.slice(3).filter((r) => pagina.includes(r));
  check(vazou.length === 0, `diagnóstico não mostra linha do esperado fora da amostra (vazou: ${JSON.stringify(vazou)})`);
  check(/sobra/.test(veredito), 'diagnóstico mostra as linhas que sobram do seu resultado');

  // Caso com sem_diff (d1-11, 5 linhas: duas amostras dariam a resposta inteira): o erro não traz amostra.
  await openCase(desk, 'd1-11');
  await typeSql(desk, "SELECT id, nome, segmento FROM clientes WHERE segmento = 'varejo' ORDER BY id");
  await desk.click('text=Entregar resposta');
  await desk.waitForSelector('.verdict.wrong', { timeout: 60000 });
  check(await desk.locator('.diff-erro').count() === 0 && !(await desk.locator('.verdict.wrong').innerText()).includes('Linhas que faltam'),
    'com sem_diff o erro não mostra a amostra da diferença');

  // Comandos recusados
  await typeSql(desk, 'DROP TABLE clientes');
  await desk.click('text=▶ Executar');
  await desk.waitForSelector('.error');
  check(/só vale consultar/.test(await desk.locator('.error').innerText()), 'comando que altera o banco é recusado');
  await typeSql(desk, "SELECT * FROM read_csv('https://exemplo.com/dados.csv')");
  await desk.click('text=▶ Executar');
  await desk.waitForSelector('.error >> text=de fora do Banco Aurora', { timeout: 20000 });
  check((await desk.locator('.error').innerText()).includes('Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora.'),
    'read_csv de endereço externo é recusado');

  // Consulta pesada cancelada pelo tempo; a seguinte funciona
  await typeSql(desk, 'SELECT count(*) FROM transacoes a, transacoes b, transacoes c');
  const t0 = Date.now();
  await desk.click('text=▶ Executar');
  await desk.waitForSelector('.error >> text=A consulta demorou demais', { timeout: 30000 });
  check(true, `consulta pesada cancelada pelo tempo (${Date.now() - t0} ms)`);
  await typeSql(desk, 'SELECT 41 + 1 AS resposta');
  await desk.click('text=▶ Executar');
  await desk.waitForSelector('.result td >> text=42', { timeout: 20000 });
  check(true, 'a consulta seguinte funciona depois do tempo esgotado');

  // Muitas linhas: mostra só 500
  await typeSql(desk, 'SELECT * FROM transacoes');
  await desk.click('text=▶ Executar');
  await desk.waitForSelector('.result >> text=500', { timeout: 60000 });
  check(await desk.locator('.result tbody tr').count() === 500, 'resultado grande mostra só 500 linhas');

  // Rota com ?code= (volta do login) abre o caso certo
  await desk.goto(BASE + '?code=abc#/caso/d1-03');
  await desk.waitForSelector('.case-head h2');
  check((await desk.locator('.case-head h2').innerText()).includes('O telefone que não existe'), "rota '?code=abc#/caso/d1-03' abre o caso d1-03");

  // Tentar primeiro: "Tentar sem o cartão" pula os cartões; no primeiro erro o cartão abre sozinho.
  await desk.goto(BASE + '#/caso/d1-07');
  await desk.waitForSelector('.concept');
  while (await desk.locator('text=Tentar sem o cartão').count()) { await desk.click('text=Tentar sem o cartão'); await desk.waitForTimeout(50); }
  await desk.waitForSelector('.tentar-aviso');
  check(await desk.locator('.concept').count() === 0, '"Tentar sem o cartão" vai direto ao caso');
  await typeSql(desk, "SELECT * FROM clientes WHERE segmento = 'Private'");
  await desk.click('text=Entregar resposta');
  await desk.waitForSelector('.verdict.wrong', { timeout: 60000 });
  check(await desk.locator('text=Resultado vazio: confira se o texto está escrito igual ao da base').count() === 1,
    'resultado vazio com texto no WHERE sugere conferir maiúsculas e acentos');
  await desk.waitForSelector('.concept');
  check(await desk.locator('text=O cartão abriu para ajudar').count() === 1, 'no primeiro erro, o cartão adiado abre sozinho');

  // Com o conceito dominado no nivelamento, o caso abre direto no editor.
  const nivCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await nivCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, JSON.stringify({
    records: {}, reviews: {}, events: [], historias: {},
    placement: { concepts: ['select-colunas', 'where-filtros'], updatedAt: '2026-12-24T10:00:00.000Z' },
  })]);
  const niv = await nivCtx.newPage();
  watch(niv);
  await niv.goto(BASE + '#/caso/d1-01');
  await niv.waitForSelector('.tentar-aviso');
  check(await niv.locator('.concept').count() === 0, 'conceito dominado no nivelamento: o caso abre sem o cartão');
  await nivCtx.close();


  // ---------- Distrito 2 (Tesouraria) ----------
  const D1_CONCEITOS = ['select-colunas', 'where-filtros', 'ordenacao-limite', 'null-logica', 'operadores-logicos', 'qualidade-dados'];
  const PROGRESSO_D2 = JSON.stringify({
    records: { 'd1-15': { caseId: 'd1-15', solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, solvedAt: '2026-12-24T10:00:00.000Z', updatedAt: '2026-12-24T10:00:00.000Z' } },
    reviews: {}, events: [], historias: {},
    placement: { concepts: D1_CONCEITOS, updatedAt: '2026-12-24T10:00:00.000Z' },
  });
  // Entrega; se o passo da previsão abrir, escolhe a faixa e entrega com ela.
  async function entregarPrevendo(page, faixa) {
    await page.click('text=Entregar resposta');
    await page.waitForTimeout(300);
    if (await page.locator('.previsao').count()) {
      await page.click(`.previsao .chip:text-is("${faixa}")`);
      await page.click('text=Entregar com essa previsão');
    }
  }

  const trancadoCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const trancado = await trancadoCtx.newPage();
  watch(trancado);
  await trancado.goto(BASE + '#/');
  await trancado.waitForSelector('#distrito-1');
  check(await trancado.locator('#distrito-2:not(.trancado)').count() === 0 && await trancado.locator('#distrito-2 .case-list').count() === 0,
    'Tesouraria (D2) trancada sem progresso (só a seção 🔒 com o que falta)');
  await trancadoCtx.close();

  const d2Ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await d2Ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_D2]);
  const d2 = await d2Ctx.newPage();
  watch(d2);
  await d2.goto(BASE + '#/');
  await d2.waitForSelector('#distrito-2:not(.trancado)');
  check((await d2.locator('#distrito-2 h2').innerText()).includes('Tesouraria'), 'Tesouraria aberta com o D1 dominado e o chefe d1-15 resolvido');
  check(await d2.locator('#distrito-2 .case-list li').count() === 18, 'Tesouraria lista os 18 casos');

  // d2-03: o cartão group-by abre antes do caso, e a consulta digitada resolve.
  await d2.goto(BASE + '#/caso/d2-03');
  await d2.waitForSelector('.case');
  const titulosCartoes = [];
  const entendiD2 = d2.locator('text=Entendi, ir para o caso');
  while (await entendiD2.count()) { titulosCartoes.push(await d2.locator('.concept h3').innerText()); await entendiD2.click(); await d2.waitForTimeout(50); }
  check(titulosCartoes.includes('Um resumo por grupo com GROUP BY'), `d2-03 abre o cartão group-by (${titulosCartoes.join(' | ')})`);
  await typeSql(d2, 'SELECT campanha_id, COUNT(*) AS ofertas FROM ofertas GROUP BY campanha_id ORDER BY campanha_id');
  await entregarPrevendo(d2, '2–10');
  await d2.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  check(true, 'caso d2-03 resolvido com a consulta digitada');

  // d2-14 em duas etapas: cada uma corrigida pela própria consulta; a etapa 2 só aparece depois da 1.
  const ETAPA1 = 'SELECT canal, COUNT(*) AS ofertas, ROUND(100.0 * SUM(CASE WHEN aceita THEN 1 ELSE 0 END) / COUNT(*), 1) AS taxa FROM ofertas WHERE campanha_id = 5 GROUP BY canal ORDER BY canal';
  const ETAPA2 = 'SELECT segmento, canal, COUNT(*) AS ofertas, ROUND(100.0 * SUM(CASE WHEN aceita THEN 1 ELSE 0 END) / COUNT(*), 1) AS taxa FROM ofertas WHERE campanha_id = 5 GROUP BY segmento, canal ORDER BY segmento, canal';
  await openCase(d2, 'd2-14');
  check(await d2.locator('.question.etapa').count() === 1 && (await d2.locator('.question.etapa').innerText()).startsWith('Etapa 1 de 2'),
    'd2-14 mostra só a etapa 1, com o enunciado dela');
  await typeSql(d2, ETAPA2);
  await entregarPrevendo(d2, '2–10');
  await d2.waitForSelector('.verdict.wrong', { timeout: 90000 });
  check(true, 'd2-14: a consulta da etapa 2 não passa na etapa 1 (corrige pela consulta da etapa 1)');
  await typeSql(d2, ETAPA1);
  await d2.click('text=Entregar resposta');
  await d2.waitForSelector('text=Etapa 1 de 2 certa', { timeout: 60000 });
  check(await d2.locator('.etapa-certa .result tbody tr').count() === 2, 'd2-14: a etapa 1 certa mostra o resultado (app e agência)');
  check(await d2.locator('text=Caso resolvido').count() === 0, 'd2-14: acertar a etapa 1 não resolve o caso');
  const recEtapa1 = await d2.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['d2-14'], STORAGE_KEY);
  check(!recEtapa1 || !recEtapa1.solved, 'd2-14: nada de caso resolvido no progresso depois da etapa 1');
  await d2.click('text=Ir para a etapa 2');
  await d2.waitForSelector('.question.etapa >> text=Etapa 2 de 2');
  check(await d2.locator('.question.etapa').count() === 2, 'd2-14: a etapa 2 aparece depois da etapa 1 feita');
  // Sair e voltar: o caso reabre na etapa 2.
  await d2.reload();
  await passConcepts(d2);
  await d2.waitForSelector('text=Você continua de onde parou');
  check((await d2.locator('.question.etapa').last().innerText()).startsWith('Etapa 2 de 2'), 'd2-14: ao voltar, o caso reabre na etapa 2');
  await typeSql(d2, ETAPA2);
  await entregarPrevendo(d2, '2–10');
  await d2.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  check(await d2.locator('.previsao-comparacao').count() >= 1, 'd2-14: a previsão de linhas vale também na etapa 2');
  const recD214 = await d2.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['d2-14'], STORAGE_KEY);
  check(recD214?.solved === true && recD214.wrongAttempts === 1 && recD214.errosTolerados === 4,
    `d2-14 resolvido na etapa 2, com o erro da etapa 1 contando no caso (${JSON.stringify(recD214)})`);
  check(await d2.evaluate(() => localStorage.getItem('detetive:etapa:d2-14')) === null, 'd2-14: resolvido, a etapa guardada é apagada');

  // Nivelamento por distrito
  await d2.goto(BASE + '#/nivelamento/2');
  await d2.waitForSelector('text=Nivelamento: Tesouraria');
  await d2.click('text=Começar');
  await d2.waitForSelector('text=Pergunta 1 de');
  check((await d2.locator('.choice h3, .bugline h3').first().innerText()).includes('Dois contatos estão sem e-mail'), '#/nivelamento/2 mostra o primeiro item do D2');
  await d2Ctx.close();

  // ---------- Distrito 3 (Câmara de Compensação) ----------
  const D2_CONCEITOS = ['agregacao', 'contagem-distinta', 'group-by', 'having', 'case-when', 'media-de-medias'];
  const resolvido = (id) => ({ caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, solvedAt: '2026-12-25T10:00:00.000Z', updatedAt: '2026-12-25T10:00:00.000Z' });
  const PROGRESSO_D3 = JSON.stringify({
    records: { 'd1-15': resolvido('d1-15'), 'd2-18': resolvido('d2-18') },
    reviews: {}, events: [], historias: {},
    placement: { concepts: [...D1_CONCEITOS, ...D2_CONCEITOS], updatedAt: '2026-12-25T10:00:00.000Z' },
  });
  /** Toca no prédio do distrito n no mapa (o canvas é 960x540 em escala FIT; o prédio fica 18 px acima do ponto). */
  async function tocarPredio(page, x, y) {
    await page.waitForSelector('.map canvas');
    await page.waitForTimeout(500);
    const box = await page.locator('.map canvas').boundingBox();
    const k = box.width / 960;
    await page.mouse.click(box.x + x * k, box.y + (y - 18) * k);
  }
  const CAMARA = { x: 410, y: 455 };
  /** Executa; se o passo da previsão abrir (primeira execução do caso), pula. Devolve o instante do toque. */
  async function executarPulandoPrevisao(page) {
    await page.keyboard.press('Escape'); // fecha o autocompletar
    await page.click('text=▶ Executar');
    const t = Date.now();
    await page.waitForTimeout(200);
    if (await page.locator('.previsao').count()) await page.click('.previsao >> text=Pular');
    return t;
  }

  // Com o D1 dominado mas sem o D2: a Câmara aparece trancada, na lista e no mapa.
  const d3TrancCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await d3TrancCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_D2]);
  const d3Tranc = await d3TrancCtx.newPage();
  watch(d3Tranc);
  await d3Tranc.goto(BASE + '#/');
  await d3Tranc.waitForSelector('#distrito-3.trancado');
  check((await d3Tranc.locator('#distrito-3.trancado').innerText()).includes('Para abrir a Câmara de Compensação')
    && await d3Tranc.locator('#distrito-3 .case-list').count() === 0, 'Câmara de Compensação (D3) trancada sem o D2 dominado, com o que falta para abrir');
  check(await d3Tranc.locator('.map-aviso').count() === 0, 'mapa: nenhum aviso antes de tocar no prédio trancado');
  await tocarPredio(d3Tranc, CAMARA.x, CAMARA.y);
  await d3Tranc.waitForSelector('.map-aviso', { timeout: 5000 });
  check((await d3Tranc.locator('.map-aviso').innerText()).includes('Para abrir a Câmara de Compensação: domine os 6 conceitos da Tesouraria'),
    `mapa: tocar no prédio trancado mostra o que falta (${await d3Tranc.locator('.map-aviso').innerText()})`);
  await d3TrancCtx.close();

  const d3Ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await d3Ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_D3]);
  const d3 = await d3Ctx.newPage();
  watch(d3);
  await d3.goto(BASE + '#/');
  await d3.waitForSelector('#distrito-3:not(.trancado)');
  check((await d3.locator('#distrito-3 h2').innerText()).includes('Câmara de Compensação'), 'Câmara de Compensação aberta com o D2 dominado e o chefe d2-18 resolvido');
  check(await d3.locator('#distrito-3 .case-list li').count() === 18, 'Câmara de Compensação lista os 18 casos');
  await tocarPredio(d3, CAMARA.x, CAMARA.y);
  await d3.waitForTimeout(300);
  check(await d3.locator('.map-aviso').count() === 0, 'mapa: o prédio aberto não mostra aviso de trancado');
  // O toque no prédio rolou a página até a lista: tocar num caso abre o caso (não um prédio pela posição velha do mapa).
  await d3.locator('#distrito-3 .case-list a').first().click();
  await d3.waitForSelector('.case');
  check(d3.url().endsWith('#/caso/d3-01'), `depois de rolar pelo mapa, tocar no primeiro caso da lista abre o d3-01 (${d3.url()})`);

  // d3-03: o cartão inner-join abre antes do caso, e a consulta digitada resolve.
  await d3.goto(BASE + '#/caso/d3-03');
  await d3.waitForSelector('.case');
  const titulosD3 = [];
  const entendiD3 = d3.locator('text=Entendi, ir para o caso');
  while (await entendiD3.count()) { titulosD3.push(await d3.locator('.concept h3').innerText()); await entendiD3.click(); await d3.waitForTimeout(50); }
  check(titulosD3.includes('INNER JOIN, só os pares'), `d3-03 abre o cartão inner-join (${titulosD3.join(' | ')})`);
  await typeSql(d3, "SELECT e.categoria, COUNT(*) AS compras, SUM(t.valor) AS total FROM cartoes_transacoes t JOIN estabelecimentos e ON e.id = t.estabelecimento_id WHERE t.status = 'aprovada' GROUP BY e.categoria ORDER BY e.categoria");
  await entregarPrevendo(d3, '2–10');
  await d3.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  check(true, 'caso d3-03 resolvido com a consulta digitada');

  // Produto acidental (FROM com vírgula, sem WHERE): a trava de linhas responde em segundos, com a mensagem do ON.
  await openCase(d3, 'd3-13');
  await typeSql(d3, 'SELECT * FROM cartoes_transacoes t, liquidacoes l');
  const tProd = await executarPulandoPrevisao(d3);
  await d3.waitForSelector('.error >> text=Um JOIN sem a condição completa multiplica linhas', { timeout: 10000 });
  // Antes, depois de tocar no mapa e sair do início, o Phaser ainda tratava toques fora do canvas pela posição velha
  // e um toque aqui (no "Pular" da previsão) abria o Centro de Seleção.
  check(d3.url().endsWith('#/caso/d3-13'), `depois de tocar no mapa e sair do início, tocar no caso não abre outro lugar (${d3.url()})`);
  const msProd = Date.now() - tProd;
  const msgProd = await d3.locator('.error').innerText();
  check(msProd < 10000 && /Sua consulta gerou [\d.]+ linhas/.test(msgProd), `produto acidental para em ${msProd} ms com a mensagem da trava (${msgProd.trim()})`);
  await typeSql(d3, 'SELECT 41 + 1 AS resposta');
  await d3.click('text=▶ Executar');
  await d3.waitForSelector('.result td >> text=42', { timeout: 20000 });
  check(true, 'depois da trava, a consulta seguinte funciona');

  // d3-15 em duas etapas (anti-join dos dois lados).
  const D3_ETAPA1 = "SELECT t.id, t.cartao_id, t.valor FROM cartoes_transacoes t LEFT JOIN liquidacoes l ON l.transacao_id = t.id WHERE t.status = 'aprovada' AND l.id IS NULL ORDER BY t.id";
  const D3_ETAPA2 = 'SELECT l.id, l.transacao_id, l.valor FROM liquidacoes l LEFT JOIN cartoes_transacoes t ON t.id = l.transacao_id WHERE t.id IS NULL ORDER BY l.id';
  await openCase(d3, 'd3-15');
  check((await d3.locator('.question.etapa').innerText()).startsWith('Etapa 1 de 2'), 'd3-15 mostra só a etapa 1');
  await typeSql(d3, D3_ETAPA1);
  await entregarPrevendo(d3, '2–10');
  await d3.waitForSelector('text=Etapa 1 de 2 certa', { timeout: 60000 });
  check(await d3.locator('.etapa-certa .result tbody tr').count() === 3 && await d3.locator('text=Caso resolvido').count() === 0,
    'd3-15: a etapa 1 certa mostra as 3 compras sem liquidação e não resolve o caso');
  await d3.click('text=Ir para a etapa 2');
  await d3.waitForSelector('.question.etapa >> text=Etapa 2 de 2');
  await typeSql(d3, D3_ETAPA2);
  await entregarPrevendo(d3, '2–10');
  await d3.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  const recD315 = await d3.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['d3-15'], STORAGE_KEY);
  check(recD315?.solved === true, 'd3-15 resolvido na etapa 2');

  // Resumo para a gestão (E4) no chefe d3-18: campo opcional depois do acerto; ao enviar, a lista de conferência e o
  // resumo-modelo do YAML; o texto fica no progresso e as estrelas não mudam.
  const D3_18 = parseYaml(fs.readFileSync('content/d3/18-chefe-conciliacao.yaml', 'utf8'));
  await openCase(d3, 'd3-18');
  await typeSql(d3, D3_18.consulta_oficial.trim());
  await entregarPrevendo(d3, '2–10');
  await d3.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  await d3.waitForSelector('.resumo-gestao textarea');
  check((await d3.locator('.resumo-gestao h4').innerText()).includes('Resumo para a gestão (3 frases)'), 'd3-18: depois do acerto aparece o campo "Resumo para a gestão (3 frases)"');
  const estrelasD318 = await d3.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['d3-18'], STORAGE_KEY);
  const MEU_RESUMO = '6 compras não batem com o liquidado. Faltam R$ 5.227,16. Recomendo cobrar a bandeira.';
  await d3.fill('.resumo-gestao textarea', MEU_RESUMO);
  await d3.click('.resumo-gestao >> text=Enviar resumo');
  await d3.waitForSelector('.resumo-gestao-modelo');
  const modeloNaTela = await d3.locator('.resumo-gestao-modelo').innerText();
  check(modeloNaTela.includes('R$ 5.227,16') && modeloNaTela.startsWith('Das 990 compras aprovadas'), `d3-18: o resumo-modelo do YAML aparece depois de enviar (${modeloNaTela.slice(0, 60)}…)`);
  check(await d3.locator('.resumo-gestao-item').count() === 4, 'd3-18: lista de conferência com 4 itens');
  await d3.locator('.resumo-gestao-item input').nth(2).check();
  await d3.waitForTimeout(200);
  const salvoD318 = await d3.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_KEY);
  check(salvoD318.resumos?.['d3-18']?.texto === MEU_RESUMO && salvoD318.resumos['d3-18'].conferencia?.[2] === true,
    'd3-18: o resumo escrito e a marca da conferência ficam no progresso');
  check(JSON.stringify(salvoD318.records['d3-18']) === JSON.stringify(estrelasD318), 'd3-18: escrever o resumo não muda o registro nem as estrelas');

  await d3.goto(BASE + '#/nivelamento/3');
  await d3.waitForSelector('text=Nivelamento: Câmara de Compensação');
  await d3.click('text=Começar');
  await d3.waitForSelector('text=Pergunta 1 de');
  check((await d3.locator('.choice h3, .bugline h3').first().innerText()).includes('Qual condição liga cartoes k a clientes c?'), '#/nivelamento/3 mostra o primeiro item do D3');
  await d3Ctx.close();

  // ---------- Missões de dados (Portal de Dados) ----------
  // As missões vêm de content/missoes/*.yaml (lidas aqui com o pacote yaml). Os passos que dependem de uma missão
  // de verdade só rodam se ela existir; o Portal fechado, "Missão não encontrada" e a seção da Home rodam sempre.
  const MISSOES = fs.readdirSync('content/missoes').filter((f) => f.endsWith('.yaml')).sort()
    .map((f) => parseYaml(fs.readFileSync(`content/missoes/${f}`, 'utf8'))).sort((a, b) => a.ordem - b.ordem);
  const soEscolha = (m) => m.etapas.every((e) => e.tipo === 'escolha');
  const D3_CONCEITOS = [...new Set(fs.readdirSync('content/d3').filter((f) => f.endsWith('.yaml'))
    .flatMap((f) => parseYaml(fs.readFileSync(`content/d3/${f}`, 'utf8')).conceitos))];
  const PROGRESSO_FASE3 = JSON.stringify({
    records: { 'd1-15': resolvido('d1-15'), 'd2-18': resolvido('d2-18'), 'd3-18': resolvido('d3-18') },
    reviews: {}, events: [], historias: {},
    placement: { concepts: [...D1_CONCEITOS, ...D2_CONCEITOS, ...D3_CONCEITOS], updatedAt: '2026-12-26T10:00:00.000Z' },
  });
  const opcao = (page, texto) => page.getByRole('radio', { name: texto, exact: true });

  // Sem progresso: nada de missões na Home; links diretos mostram o que falta, id desconhecido não vira tela vazia.
  const semCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const sem = await semCtx.newPage();
  watch(sem);
  await sem.goto(BASE + '#/');
  await sem.waitForSelector('#distrito-1');
  check(await sem.locator('#missoes').count() === 0, 'missões: sem progresso, a Home não mostra a seção de missões');
  await sem.goto(BASE + '#/missoes');
  await sem.waitForSelector('.missoes-trancadas');
  check((await sem.locator('main').innerText()).includes('Para abrir o Portal de Dados'), '#/missoes sem progresso mostra o que falta para abrir o Portal de Dados');
  await sem.goto(BASE + '#/missao/m-99');
  await sem.waitForSelector('text=Missão não encontrada');
  check(true, '#/missao/m-99 mostra "Missão não encontrada"');
  if (MISSOES.length > 0) {
    await sem.goto(BASE + '#/missao/' + MISSOES[0].id);
    await sem.waitForSelector('.missoes-trancadas');
    check((await sem.locator('main').innerText()).includes('Para abrir o Portal de Dados') && await sem.locator('.case').count() === 0,
      `#/missao/${MISSOES[0].id} sem progresso mostra o que falta, nunca a missão`);
  }
  await semCtx.close();

  // Com o D3 aberto (fase 2): a seção aparece trancada, com o que falta.
  const fase2Ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await fase2Ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_D3]);
  const fase2 = await fase2Ctx.newPage();
  watch(fase2);
  await fase2.goto(BASE + '#/');
  await fase2.waitForSelector('#missoes.trancado');
  check((await fase2.locator('#missoes').innerText()).includes('Para abrir o Portal de Dados'), 'missões: com o D3 aberto, a Home mostra a seção trancada com o que falta');
  await fase2Ctx.close();

  // Fase 3 (D3 dominado e d3-18, sem ver a promoção): a seção abre com a lista de chamados.
  const fase3Ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await fase3Ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_FASE3]);
  const fase3 = await fase3Ctx.newPage();
  watch(fase3);
  await fase3.goto(BASE + '#/');
  await fase3.waitForSelector('#missoes:not(.trancado)');
  check(await fase3.locator('#missoes .missoes-lista li').count() === MISSOES.length,
    `missões: na fase 3 a Home lista os ${MISSOES.length} chamados`);
  if (MISSOES.length > 0) {
    check((await fase3.locator('.today .chamado-aberto').innerText()).includes(MISSOES[0].chamado),
      `Sessão de hoje mostra o chamado aberto ${MISSOES[0].chamado}`);
  }
  await fase3.goto(BASE + '#/missoes');
  await fase3.waitForSelector('.missoes h2');
  check(await fase3.locator('.missoes-trancadas').count() === 0, '#/missoes na fase 3 não mostra o Portal fechado');
  const comSql = MISSOES.find((m) => !soEscolha(m));
  if (comSql) {
    await fase3.goto(BASE + '#/missao/' + comSql.id);
    await fase3.waitForSelector('.case .missao-cabecalho');
    check((await fase3.locator('.missao-cabecalho').innerText()).includes(comSql.chamado) && await fase3.locator('.concept').count() === 0,
      `${comSql.id}: cabeçalho com o chamado, sem cartão de conceito aberto antes`);
    check((await fase3.locator('.question.etapa').first().innerText()).startsWith(`Etapa 1 de ${comSql.etapas.length}`), `${comSql.id}: abre na etapa 1`);
    const etapa1 = comSql.etapas[0];
    if (etapa1.tipo !== 'escolha') {
      // O painel de tabelas mostra as tabelas das missões a quem já abriu as missões.
      await fase3.waitForSelector('details.schema');
      check(await fase3.locator('details.schema .schema-table strong:text-is("controle_cargas")').count() === 1,
        'painel de tabelas: com as missões abertas mostra as tabelas com camada');
      await typeSql(fase3, etapa1.consulta_oficial.replace(/\s+/g, ' ').trim());
      await entregarPrevendo(fase3, '2–10');
      await fase3.waitForSelector(`text=Etapa 1 de ${comSql.etapas.length} certa`, { timeout: 90000 });
      const rec = await fase3.evaluate(([k, id]) => JSON.parse(localStorage.getItem(k)).records[id], [STORAGE_KEY, comSql.id]);
      check(!rec || !rec.solved, `${comSql.id}: a etapa 1 de SQL certa não resolve a missão`);
      await fase3.click('text=Ir para a etapa 2');
      await fase3.waitForSelector(`.question.etapa >> text=Etapa 2 de ${comSql.etapas.length}`);
      check(true, `${comSql.id}: a etapa 2 abre depois da etapa 1`);
      // Até o fim: consultas digitadas, decisões tocadas pelo texto.
      const total = comSql.etapas.length;
      for (let j = 1; j < total; j++) {
        const e = comSql.etapas[j];
        if (e.tipo === 'escolha') {
          await opcao(fase3, e.opcoes[e.resposta]).click();
          await fase3.click('text=Confirmar resposta');
        } else {
          await typeSql(fase3, e.consulta_oficial.replace(/\s+/g, ' ').trim());
          await entregarPrevendo(fase3, '2–10');
        }
        if (j < total - 1) {
          await fase3.waitForSelector(`text=Etapa ${j + 1} de ${total} certa`, { timeout: 90000 });
          await fase3.click(`text=Ir para a etapa ${j + 2}`);
        }
      }
      await fase3.waitForSelector('text=Missão resolvida!', { timeout: 90000 });
      const depois = MISSOES[MISSOES.indexOf(comSql) + 1];
      const saida = fase3.locator('.verdict.right a.button').last();
      check(await saida.getAttribute('href') === (depois ? `#/missao/${depois.id}` : '#/missoes')
        && (await saida.innerText()).startsWith(depois ? 'Próxima missão' : 'Voltar às missões'),
        `${comSql.id}: "Missão resolvida!" com ${depois ? 'Próxima missão → ' + depois.id : 'Voltar às missões'}`);
      check((await fase3.locator('.verdict.right').innerText()).includes('Solução oficial') && await fase3.locator('.dominio-linha').count() === 0,
        `${comSql.id}: solução oficial por etapa, sem linha de domínio`);
      if (depois) {
        await saida.click();
        await fase3.waitForSelector(`.missao-cabecalho:has-text("${depois.chamado}")`);
        check(await fase3.evaluate(() => location.hash) === `#/missao/${depois.id}` && (await fase3.locator('.question.etapa').first().innerText()).startsWith('Etapa 1 de'),
          `"Próxima missão →" abre o ${depois.id} na etapa 1`);
      }
    }
  }
  // Última etapa de escolha (decisão do m-04, depois das consultas): o aviso diz que a missão termina; errar duas
  // vezes revela a resposta e encerra a missão (1 ★), sem entrar na revisão.
  const terminaEmEscolha = (m) => !soEscolha(m) && m.etapas[m.etapas.length - 1].tipo === 'escolha' && m.etapas[m.etapas.length - 1].opcoes.length >= 3;
  const ultimaEscolha = MISSOES.find((m) => m.id === 'm-04' && terminaEmEscolha(m)) ?? MISSOES.find((m) => !soEscolha(m) && m.etapas[m.etapas.length - 1].tipo === 'escolha' && m.etapas[m.etapas.length - 1].opcoes.length >= 3 && m.id !== comSql?.id);
  if (ultimaEscolha) {
    const n = ultimaEscolha.etapas.length;
    const e = ultimaEscolha.etapas[n - 1];
    const erradas = e.opcoes.filter((_, i) => i !== e.resposta);
    await fase3.evaluate(([id, etapa]) => localStorage.setItem('detetive:etapa:' + id, JSON.stringify({ etapa, dicas: 0 })), [ultimaEscolha.id, n - 1]);
    await fase3.goto(BASE + '#/missao/' + ultimaEscolha.id);
    await fase3.reload();
    await fase3.waitForSelector(`.question.etapa >> text=Etapa ${n} de ${n}`);
    await opcao(fase3, erradas[0]).click();
    await fase3.click('text=Confirmar resposta');
    await fase3.waitForSelector('text=Você tem mais uma tentativa');
    const aviso = await fase3.locator('.choice').innerText();
    check(aviso.includes('a missão termina') && !aviso.includes('próxima etapa'), `${ultimaEscolha.id}: na última etapa, o aviso diz que a missão termina (não "próxima etapa")`);
    await opcao(fase3, erradas[1]).click();
    await fase3.click('text=Confirmar resposta');
    await fase3.waitForSelector('.verdict.wrong h3 >> text=Resposta');
    const rec = await fase3.evaluate(([k, id]) => { const p = JSON.parse(localStorage.getItem(k)); return { r: p.records[id], rev: p.reviews[id] }; }, [STORAGE_KEY, ultimaEscolha.id]);
    check(rec.r?.solved === true && rec.r?.revelado === true && !rec.rev,
      `${ultimaEscolha.id}: errar duas vezes a última etapa revela a resposta e encerra a missão, fora da revisão (${JSON.stringify(rec.r)})`);
  }
  // Fase 2: o painel de tabelas dos casos não mostra as tabelas das missões.
  const fase2bCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await fase2bCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_D3]);
  const fase2b = await fase2bCtx.newPage();
  watch(fase2b);
  await openCase(fase2b, 'd3-03');
  await fase2b.waitForSelector('details.schema');
  const tabelasPainel = await fase2b.locator('details.schema .schema-table strong').allTextContents();
  check(tabelasPainel.includes('clientes') && tabelasPainel.includes('liquidacoes') && !tabelasPainel.some((t) => /^(bruta|tratada|analitica|controle)_/.test(t)),
    `painel de tabelas: antes das missões, só o banco de treinamento (${tabelasPainel.join(', ')})`);
  await fase2bCtx.close();
  await fase3Ctx.close();

  // Trilha expressa de entrevista (content/expressa): seção da Home sem progresso nenhum, lista em #/expressa, x-01
  // resolvido com a consulta do YAML (fica fora da revisão) e, no celular, a trilha toda com 📌 para o computador.
  const EXPRESSA = fs.readdirSync('content/expressa').filter((f) => f.endsWith('.yaml')).sort()
    .map((f) => parseYaml(fs.readFileSync(`content/expressa/${f}`, 'utf8')));
  const expCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const exp = await expCtx.newPage();
  watch(exp);
  await exp.goto(BASE + '#/');
  await exp.waitForSelector('#expressa');
  check((await exp.locator('#expressa h2').innerText()).includes('Trilha expressa de entrevista')
    && (await exp.locator('#expressa').innerText()).includes(`0 de ${EXPRESSA.length} casos resolvidos`), 'Home: seção da trilha expressa aberta sem progresso');
  await exp.click('#expressa >> text=Abrir a trilha expressa');
  await exp.waitForSelector('.expressa-lista');
  check(exp.url().endsWith('#/expressa') && await exp.locator('.expressa-lista li').count() === EXPRESSA.length,
    `#/expressa lista os ${EXPRESSA.length} casos`);
  await exp.locator('.expressa-lista a').first().click();
  await exp.waitForSelector('.case');
  const titulosX = [];
  const entendiX = exp.locator('text=Entendi, ir para o caso');
  while (await entendiX.count()) { titulosX.push(await exp.locator('.concept h3').innerText()); await entendiX.click(); await exp.waitForTimeout(50); }
  check(exp.url().endsWith('#/caso/' + EXPRESSA[0].id) && titulosX.includes('ROW_NUMBER, numerar dentro do grupo'),
    `${EXPRESSA[0].id} abre com o cartão de ROW_NUMBER (${titulosX.join(' | ')})`);
  check((await exp.locator('.case-head').innerText()).includes('Trilha expressa de entrevista · Caso 1 de 8'), `${EXPRESSA[0].id}: cabeçalho da trilha`);
  await typeSql(exp, EXPRESSA[0].consulta_oficial.replace(/\s+/g, ' ').trim());
  await entregarPrevendo(exp, '2–10');
  await exp.waitForSelector('text=Caso resolvido', { timeout: 90000 });
  const recX = await exp.evaluate(([k, id]) => { const p = JSON.parse(localStorage.getItem(k)); return { r: p.records[id], rev: p.reviews[id] }; }, [STORAGE_KEY, EXPRESSA[0].id]);
  check(recX.r?.solved === true && !recX.rev, `${EXPRESSA[0].id} resolvido com a consulta do YAML, sem entrar na revisão`);
  check(await exp.locator('a:has-text("Próximo caso")').getAttribute('href') === '#/caso/' + EXPRESSA[1].id, `${EXPRESSA[0].id}: "Próximo caso →" segue na trilha`);
  await expCtx.close();

  const expCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const expCel = await expCelCtx.newPage();
  watch(expCel);
  const pesadosExpressa = [];
  expCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosExpressa.push(u); });
  await expCel.goto(BASE + '#/expressa');
  await expCel.waitForSelector('.app.light .expressa-lista');
  const linhasX = await expCel.locator('.expressa-lista li').allInnerTexts();
  check(linhasX.length === EXPRESSA.length && linhasX.every((t) => t.includes('📌 para o computador')), 'celular: a trilha expressa inteira fica com 📌 para o computador');
  await expCel.goto(BASE + '#/caso/' + EXPRESSA[0].id);
  await expCel.waitForSelector('.desktop-only');
  check((await expCel.locator('.desktop-only').innerText()).includes('Este caso é para o computador'), `celular: ${EXPRESSA[0].id} mostra o aviso de computador`);
  check(pesadosExpressa.length === 0, `celular: a trilha expressa no modo leve não baixa .wasm, DuckDB nem editor (${pesadosExpressa.join(', ')})`);
  await expCelCtx.close();

  // Revisão de código de colega (content/revisao): seção da Home, lista em #/revisao-codigo (sem colidir com #/revisao),
  // r-04 no computador com uma linha certa marcada e um comentário errado (2 erros = 2 ★, fora da revisão espaçada) e,
  // no celular, r-06 inteiro tocando nas linhas, sem baixar .wasm. Linhas e comentários vêm dos YAML.
  const REVISOES = fs.readdirSync('content/revisao').filter((f) => f.endsWith('.yaml')).sort()
    .map((f) => parseYaml(fs.readFileSync(`content/revisao/${f}`, 'utf8')));
  const revisao = (id) => REVISOES.find((r) => r.id === id);
  const linhaRev = (page, n) => page.locator(`.revisar-linhas li:nth-child(${n}) button`);
  const comentarioRev = (page, texto) => page.locator(`.revisar-comentario button.option:text-is(${JSON.stringify(texto)})`);
  const revCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const rev = await revCtx.newPage();
  watch(rev);
  await rev.goto(BASE + '#/');
  await rev.waitForSelector('#revisao-codigo');
  check((await rev.locator('#revisao-codigo').innerText()).includes(`0 de ${REVISOES.length} revisões feitas`), 'Home: seção da revisão de código aberta sem progresso');
  await rev.click('#revisao-codigo >> text=Abrir os pedidos de revisão');
  await rev.waitForSelector('.revisao-codigo-lista');
  check(rev.url().endsWith('#/revisao-codigo') && await rev.locator('.revisao-codigo-lista li').count() === REVISOES.length,
    `#/revisao-codigo lista os ${REVISOES.length} pedidos`);
  await rev.goto(BASE + '#/revisao');
  await rev.waitForFunction(() => document.title.startsWith('Revisão ·'));
  check(await rev.locator('.revisao-codigo-lista').count() === 0, `#/revisao continua sendo a revisão espaçada (${await rev.title()})`);
  const r04 = revisao('r-04');
  await rev.goto(BASE + '#/caso/r-04');
  await rev.waitForSelector('.revisar');
  check((await rev.locator('.case-head').innerText()).includes('Revisão de código · colega de Cartões · Caso 4 de 6') && await rev.locator('.concept').count() === 0,
    'r-04: cabeçalho da revisão de código, sem cartão de conceito antes');
  const [l1, l2] = r04.linhas_com_problema;
  const certaQualquer = [1, 2, 3, 4, 5, 6, 7].find((n) => !r04.linhas_com_problema.some((l) => l.linha === n));
  await linhaRev(rev, certaQualquer).click();
  await linhaRev(rev, l1.linha).click();
  await rev.click('button:has-text("Conferir marcação")');
  const aviso1 = await rev.locator('.revisar [role="alert"]').innerText();
  check(aviso1.includes(`A linha ${l1.linha} tem problema`) && aviso1.includes(`A linha ${certaQualquer} está certa`) && aviso1.includes('Ainda falta 1 linha'),
    `r-04: a linha com problema vale, a certa conta como erro e falta 1 (${aviso1})`);
  check(await linhaRev(rev, certaQualquer).isDisabled() && (await linhaRev(rev, certaQualquer).getAttribute('class')).includes('crossed'), 'r-04: a linha certa marcada fica riscada');
  await linhaRev(rev, l2.linha).click();
  await rev.click('button:has-text("Conferir marcação")');
  await rev.waitForSelector('.revisar-comentario');
  const errada = l1.opcoes.findIndex((_, k) => k !== l1.resposta);
  await comentarioRev(rev, l1.opcoes[errada]).click();
  const porQue = await rev.locator('.revisar-comentario [role="alert"]').innerText();
  check(porQue.includes(l1.por_que[errada].trim().slice(0, 40)), 'r-04: comentário errado mostra o "por que" do YAML');
  await comentarioRev(rev, l1.opcoes[l1.resposta]).click();
  await comentarioRev(rev, l2.opcoes[l2.resposta]).click();
  await rev.waitForSelector('text=Caso resolvido');
  const solR04 = await rev.locator('.verdict.right').innerText();
  check(solR04.includes('Consulta corrigida') && solR04.includes('COUNT(*) AS compras'), 'r-04: a explicação mostra a consulta corrigida do YAML');
  const recR04 = await rev.evaluate(([k]) => { const p = JSON.parse(localStorage.getItem(k)); return { r: p.records['r-04'], rev: p.reviews['r-04'] }; }, [STORAGE_KEY]);
  check(recR04.r?.solved === true && recR04.r.wrongAttempts === 2 && recR04.r.errosTolerados === 0 && !recR04.rev,
    `r-04 resolvido com 2 erros (linha certa marcada e comentário errado), sem entrar na revisão (${JSON.stringify(recR04.r)})`);
  check(await rev.locator('.verdict.right h3 .stars').getAttribute('aria-label') === '2 de 3 estrelas', 'r-04: 2 de 3 estrelas na tela');
  check(await rev.locator('a:has-text("Próximo caso")').getAttribute('href') === '#/caso/r-05', 'r-04: "Próximo caso →" segue nos pedidos de revisão');
  await revCtx.close();

  const revCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const revCel = await revCelCtx.newPage();
  watch(revCel);
  const pesadosRevisao = [];
  revCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosRevisao.push(u); });
  await revCel.goto(BASE + '#/revisao-codigo');
  await revCel.waitForSelector('.app.light .revisao-codigo-lista');
  const linhasR = await revCel.locator('.revisao-codigo-lista li').allInnerTexts();
  check(linhasR.length === REVISOES.length && linhasR.every((t) => !t.includes('📌')), 'celular: os pedidos de revisão jogam no celular (sem 📌)');
  const r06 = revisao('r-06');
  await revCel.goto(BASE + '#/caso/r-06');
  await revCel.waitForSelector('.revisar .mini');
  for (const l of r06.linhas_com_problema) await linhaRev(revCel, l.linha).tap();
  await revCel.locator('button:has-text("Conferir marcação")').tap();
  for (const l of r06.linhas_com_problema) await comentarioRev(revCel, l.opcoes[l.resposta]).tap();
  await revCel.waitForSelector('text=Caso resolvido');
  const recR06 = await revCel.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['r-06'], STORAGE_KEY);
  check(recR06?.solved === true && recR06.wrongAttempts === 0, 'celular: r-06 resolvido tocando nas linhas e nos comentários, sem erro');
  check(pesadosRevisao.length === 0, `celular: a revisão de código não baixa .wasm, DuckDB nem editor (${pesadosRevisao.join(', ')})`);
  await revCelCtx.close();
  // Central de Modelos (src/modelos): seção da Home, #/modelos com as 5 etapas (previsão → ação → explicação) no
  // computador e, no celular, a etapa 1 por toque sem baixar .wasm, DuckDB nem editor e sem rolagem lateral.
  const modCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const mod = await modCtx.newPage();
  watch(mod);
  await mod.goto(BASE + '#/');
  await mod.waitForSelector('#modelos');
  check((await mod.locator('#modelos').innerText()).includes('0 de 5 etapas feitas'), 'Home: seção da Central de Modelos com 0 de 5 etapas');
  await mod.click('#modelos >> text=Abrir a Central de Modelos');
  await mod.waitForSelector('.modelos-etapa');
  check(mod.url().endsWith('#/modelos') && (await mod.title()) === 'Central de Modelos · Detetive de Dados', '#/modelos abre a Central com o título da aba');
  check((await mod.locator('.modelos-aviso').innerText()).includes('Dados sintéticos'), 'Central: aviso de dados sintéticos');
  const prever = async (texto) => { await mod.getByRole('radio', { name: texto, exact: true }).click(); await mod.click('text=Confirmar previsão'); };
  const escolherMod = async (texto) => { await mod.getByRole('radio', { name: texto }).click(); await mod.click('.modelos-etapa button:has-text("Confirmar")'); };
  // 1. Matriz de confusão
  await prever('Sobe ou fica igual');
  check(await mod.locator('.modelos-etapa button:has-text("Ver a explicação")').isDisabled(), 'Central 1: a explicação espera você mexer no limiar');
  const vpAntes = await mod.locator('.modelos-matriz td').first().innerText();
  await mod.locator('#modelos-limiar').fill('600');
  const vpDepois = await mod.locator('.modelos-matriz td').first().innerText();
  check(vpAntes !== vpDepois && /^VP \d/.test(vpDepois), `Central 1: o limiar muda a matriz (${vpAntes} → ${vpDepois})`);
  await mod.click('text=Ver a explicação');
  await mod.waitForSelector('.modelos-explicacao >> text=Sua previsão bateu.');
  check(true, 'Central 1: previsão certa e explicação da matriz');
  await mod.click('text=Próxima etapa →');
  // 2. Custo
  await prever('mais alto (recusa mais)');
  await mod.locator('#modelos-limiar').fill('300');
  await mod.click('text=Fixar este limiar');
  await mod.waitForSelector('.modelos-explicacao >> text=A menor perda possível é');
  check(await mod.locator('.modelos-explicacao svg[role="img"]').count() === 1, 'Central 2: limiar fixado comparado com o ótimo e o gráfico da perda');
  await mod.click('text=Próxima etapa →');
  // 3. KS e AUC
  await prever('Uns 80');
  check(await mod.locator('.modelos-etapa svg[role="img"] title:text-is("Curva ROC")').count() === 1, 'Central 3: curva ROC em SVG com título');
  await mod.click('button:has-text("Curvas do KS")');
  check(await mod.locator('.modelos-etapa svg[role="img"] title:text-is("Curvas do KS")').count() === 1, 'Central 3: curvas do KS em SVG com título');
  await escolherMod('separação boa para um score de crédito');
  await mod.waitForSelector('.modelos-explicacao >> text=Escolha certa.');
  check((await mod.locator('.modelos-explicacao').innerText()).includes('Mann-Whitney'), 'Central 3: AUC explicada pela estatística de Mann-Whitney');
  await mod.click('text=Próxima etapa →');
  // 4. Vazamento
  await prever('motivo para desconfiar');
  await escolherMod('Dias em atraso no mês seguinte');
  await mod.waitForSelector('.modelos-explicacao >> text=Escolha certa.');
  await mod.click('text=Próxima etapa →');
  // 5. PSI
  await prever('a mudança na distribuição do score');
  await escolherMod('Atenção (de 0,1 a 0,25)');
  await mod.waitForSelector('.modelos-explicacao >> text=Escolha certa.');
  const feitasMod = await mod.evaluate(() => JSON.parse(localStorage.getItem('detetive.modelos.etapas') || '[]'));
  check(feitasMod.length === 5, `Central: as 5 etapas feitas ficam no aparelho (${feitasMod.join(', ')})`);
  await mod.click('.modelos-explicacao a:has-text("Voltar ao início")');
  await mod.waitForSelector('#modelos');
  check((await mod.locator('#modelos').innerText()).includes('5 de 5 etapas feitas'), 'Home: a seção da Central mostra 5 de 5 etapas');
  await modCtx.close();

  const modCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const modCel = await modCelCtx.newPage();
  watch(modCel);
  const pesadosModelos = [];
  modCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosModelos.push(u); });
  await modCel.goto(BASE + '#/modelos');
  await modCel.waitForSelector('.app.light .modelos-etapa');
  await modCel.getByRole('radio', { name: 'Sobe ou fica igual', exact: true }).tap();
  await modCel.locator('text=Confirmar previsão').tap();
  await modCel.locator('button[aria-label="Subir o limiar em 10"]').tap();
  check((await modCel.locator('.modelos-limiar label').innerText()).includes('310'), 'celular: o limiar sobe por toque (+10)');
  await modCel.locator('text=Ver a explicação').tap();
  await modCel.waitForSelector('.modelos-explicacao >> text=Sua previsão bateu.');
  const larguraMod = await modCel.evaluate(() => document.documentElement.scrollWidth);
  check(larguraMod <= 390, `celular: a Central de Modelos cabe na largura, sem rolagem lateral (${larguraMod}px)`);
  check(pesadosModelos.length === 0, `celular: a Central de Modelos não baixa .wasm, DuckDB nem editor (${pesadosModelos.join(', ')})`);
  await modCelCtx.close();
  // Observatório (src/observatorio): seção da Home, #/observatorio com os 4 experimentos (prever → simular → explicar),
  // gráficos SVG com título e descrição, controle deslizante; no celular, tudo por toque e sem .wasm.
  const obsCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const obs = await obsCtx.newPage();
  watch(obs);
  await obs.goto(BASE + '#/');
  await obs.waitForSelector('#observatorio');
  await obs.click('#observatorio >> text=Abrir o Observatório');
  await obs.waitForSelector('#obs-falsos-positivos');
  check(obs.url().endsWith('#/observatorio') && await obs.locator('.obs-exp').count() === 4, '#/observatorio abre com os 4 experimentos');
  const simular1 = obs.locator('#obs-falsos-positivos button:has-text("Simular")');
  check(await simular1.isDisabled(), 'Observatório: Simular só libera depois da previsão');
  await obs.click('#obs-falsos-positivos >> text=Perto de 50 (5%)');
  await simular1.click();
  await obs.waitForSelector('#obs-falsos-positivos .obs-explicacao');
  const textoFalsos = await obs.locator('#obs-falsos-positivos .obs-resultado').innerText();
  const mFalsos = /(\d+) de 1\.000 testes sem efeito deram p < 0,05/.exec(textoFalsos);
  check(mFalsos && Number(mFalsos[1]) >= 25 && Number(mFalsos[1]) <= 80 && textoFalsos.includes('A simulação concorda'),
    `Observatório 1: perto de 5% de falsos positivos (${mFalsos && mFalsos[1]} de 1.000)`);
  const svg1 = obs.locator('#obs-falsos-positivos svg[role="img"]');
  check(await svg1.locator('title').count() === 1 && (await svg1.locator('desc').textContent()).includes('Contagem por faixa: de 0,00 a 0,05:'),
    'Observatório 1: gráfico com título e descrição com os números');
  await obs.locator('#obs-n-falsos').fill('2000');
  await obs.waitForSelector('#obs-falsos-positivos figcaption:has-text("com 2.000 clientes por grupo")');
  check(true, 'Observatório 1: o controle deslizante refaz a simulação com 2.000 clientes por grupo');
  await obs.click('#obs-teste-ab >> text=Crédito Pessoal Fácil × Pix Parcelado');
  await obs.click('#obs-teste-ab >> text=Com frequência: mais de 10% das vezes');
  await obs.click('#obs-teste-ab button:has-text("Simular")');
  await obs.waitForSelector('#obs-teste-ab .obs-explicacao');
  const textoAB = await obs.locator('#obs-teste-ab .obs-resultado').innerText();
  check(/p-valor da permutação: 0,\d{3}/.test(textoAB) && /teste z: 0,\d{3}/.test(textoAB) && textoAB.includes('16 aceites em 168'),
    'Observatório 4: teste A/B nas ofertas com p-valor da permutação e do teste z');
  await obsCtx.close();

  const obsCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const obsCel = await obsCelCtx.newPage();
  watch(obsCel);
  const pesadosObs = [];
  obsCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosObs.push(u); });
  await obsCel.goto(BASE + '#/observatorio');
  await obsCel.waitForSelector('.app.light #obs-teste-ab');
  const previsoesCel = { 'falsos-positivos': 'Perto de 50 (5%)', 'grandes-numeros': 'Cerca de 3 vezes mais estreita', 'limite-central': 'Um sino quase simétrico em volta da média', 'teste-ab': 'De vez em quando: entre 1% e 10% das vezes' };
  for (const [id, opcao] of Object.entries(previsoesCel)) {
    await obsCel.locator(`#obs-${id} button:has-text("${opcao}")`).tap();
    await obsCel.locator(`#obs-${id} button:has-text("Simular")`).tap();
    await obsCel.waitForSelector(`#obs-${id} .obs-explicacao`);
  }
  check(await obsCel.locator('.obs-explicacao').count() === 4 && await obsCel.locator('.obs-svg').count() >= 5, 'celular: os 4 experimentos do Observatório rodam por toque');
  await obsCel.locator('#obs-limite-central .obs-controle button:has-text("5")').tap();
  await obsCel.waitForSelector('#obs-limite-central figcaption:has-text("Médias de 5 compras")');
  check(pesadosObs.length === 0, `celular: o Observatório no modo leve não baixa .wasm, DuckDB nem editor (${pesadosObs.join(', ')})`);
  await obsCelCtx.close();
  // Painéis (src/paineis): seção da Home, #/paineis, montar a escolha recomendada do pedido 1 (crítica "responde"),
  // a armadilha do eixo cortado no pedido 3 e o contador só no aparelho; no celular, o cartão do pedido 4 por toque e sem .wasm.
  const pnCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const pn = await pnCtx.newPage();
  watch(pn);
  await pn.goto(BASE + '#/');
  await pn.waitForSelector('#paineis');
  await pn.click('#paineis >> text=Abrir os Painéis');
  await pn.waitForSelector('#paineis-pedido[data-pedido="segmentos"]');
  check(pn.url().endsWith('#/paineis') && await pn.locator('.paineis-lista button').count() === 8, '#/paineis abre com os 8 pedidos');
  const radioPn = (pg, nome) => pg.getByRole('radio', { name: nome, exact: true });
  await radioPn(pn, 'Contagem de clientes (cada CPF uma vez)').click();
  await radioPn(pn, 'Segmento padronizado').click();
  await radioPn(pn, 'Barras').click();
  await radioPn(pn, 'Do maior para o menor').click();
  await pn.click('#paineis-pedido button:has-text("Entregar o painel")');
  await pn.waitForSelector('.paineis-critica');
  check((await pn.locator('.paineis-veredito').innerText()).includes('O painel responde à pergunta.'), 'Painéis 1: a escolha recomendada responde à pergunta');
  const descPn = await pn.locator('#pn-seu-segmentos-d').textContent();
  check(descPn.includes('varejo: 188') && await pn.locator('#pn-seu-segmentos-t').count() === 1, 'Painéis 1: gráfico SVG com título e descrição com os números');
  check(await pn.locator('.paineis-contraste svg[role="img"]').count() >= 2, 'Painéis 1: recomendada e exemplo que engana lado a lado');
  await pn.click('.paineis-lista button:has-text("3. Aceite por canal")');
  await pn.waitForSelector('#paineis-pedido[data-pedido="canais-taxa"]');
  await radioPn(pn, 'Taxa de aceite (aceites ÷ ofertas)').click();
  await radioPn(pn, 'Canal de oferta').click();
  await radioPn(pn, 'Barras').click();
  await pn.getByLabel('Eixo começa no zero').uncheck();
  await pn.click('#paineis-pedido button:has-text("Entregar o painel")');
  await pn.waitForSelector('.paineis-critica');
  const eixoPn = await pn.locator('#paineis-pedido > .paineis-critica > .paineis-comentarios [data-regra="eixo-cortado"]').innerText();
  check(eixoPn.includes('O eixo começa em 6,9%') && (await pn.locator('.paineis-veredito').innerText()).startsWith('Refaça'), 'Painéis 3: eixo cortado criticado com os números');
  const guardadoPn = await pn.evaluate((k) => ({ feitos: localStorage.getItem('detetive.paineis.feitos'), prog: localStorage.getItem(k) }), STORAGE_KEY);
  check(guardadoPn.feitos === '["segmentos","canais-taxa"]' && !(guardadoPn.prog || '').includes('paineis'), 'Painéis: só o contador local de pedidos feitos, nada no progresso');
  await pnCtx.close();

  const pnCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pnCel = await pnCelCtx.newPage();
  watch(pnCel);
  const pesadosPn = [];
  pnCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosPn.push(u); });
  await pnCel.goto(BASE + '#/paineis');
  await pnCel.waitForSelector('.app.light #paineis-pedido');
  await pnCel.locator('.paineis-lista button:has-text("4. Taxa de aceite do ano")').tap();
  await pnCel.waitForSelector('#paineis-pedido[data-pedido="taxa-geral"]');
  await radioPn(pnCel, 'Taxa geral (todos os aceites ÷ todas as ofertas)').tap();
  await radioPn(pnCel, 'Nenhuma (o total)').tap();
  await radioPn(pnCel, 'Cartão de número').tap();
  await pnCel.getByLabel('Mostrar a contagem ao lado').tap();
  await pnCel.locator('#paineis-pedido button:has-text("Entregar o painel")').tap();
  await pnCel.waitForSelector('.paineis-critica');
  check((await pnCel.locator('.paineis-veredito').innerText()).includes('O painel responde à pergunta.')
    && (await pnCel.locator('#paineis-pedido > .paineis-figura .paineis-cartao').innerText()).includes('9,7%'), 'celular: o cartão da taxa geral (9,7%) montado por toque');
  const larguraPn = await pnCel.evaluate(() => document.documentElement.scrollWidth);
  check(larguraPn <= 390, `celular: os Painéis cabem na largura, sem rolagem lateral (${larguraPn}px)`);
  check(pesadosPn.length === 0, `celular: os Painéis no modo leve não baixam .wasm, DuckDB nem editor (${pesadosPn.join(', ')})`);
  await pnCelCtx.close();

  // Caderno (src/caderno): seção da Home e #/caderno no computador (a 1ª célula do guiado roda no DuckDB); no celular,
  // o aviso de 📌 para o computador sem baixar .wasm, DuckDB nem editor.
  const cadCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const cad = await cadCtx.newPage();
  watch(cad);
  await cad.goto(BASE + '#/');
  await cad.click('#caderno >> text=Abrir o Caderno');
  await cad.click('button:has-text("Abrir o guiado: Fechamento do D3")');
  await cad.click('li[data-celula="c3"] button:has-text("Executar")');
  await cad.waitForSelector('li[data-celula="c3"] .caderno-resultado table', { timeout: 30000 });
  check(cad.url().endsWith('#/caderno') && (await cad.title()) === 'Caderno · Detetive de Dados'
    && await cad.locator('li[data-celula="c3"] tbody tr').count() === 8 && await cad.locator('li[data-celula="c3"] .caderno-graf-svg title').count() === 1,
    '#/caderno no computador: a 1ª consulta do guiado roda, com tabela e gráfico');
  await cadCtx.close();
  const cadCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const cadCel = await cadCelCtx.newPage();
  watch(cadCel);
  const pesadosCaderno = [];
  cadCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosCaderno.push(u); });
  await cadCel.goto(BASE + '#/caderno');
  await cadCel.waitForSelector('.app.light .caderno-leve');
  await cadCel.waitForLoadState('networkidle');
  check((await cadCel.locator('.caderno-leve').innerText()).includes('📌 O Caderno é para o computador') && await cadCel.locator('.cm-content').count() === 0,
    'celular: #/caderno mostra 📌 para o computador, sem editor');
  check(pesadosCaderno.length === 0, `celular: o Caderno no modo leve não baixa .wasm, DuckDB nem editor (${pesadosCaderno.join(', ')})`);
  await cadCelCtx.close();

  // Celular (modo leve) na fase 3: missão só de escolha joga inteira, sem baixar .wasm; errar duas vezes revela e segue.
  const missCelCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await missCelCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_FASE3]);
  const missCel = await missCelCtx.newPage();
  watch(missCel);
  const pesadosMissao = [];
  missCel.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) pesadosMissao.push(u); });
  await missCel.goto(BASE + '#/missoes');
  await missCel.waitForSelector('.missoes h2');
  if (comSql) {
    const linha = missCel.locator('.missoes-lista li', { hasText: comSql.chamado });
    check((await linha.innerText()).includes('📌 para o computador'), `celular: ${comSql.id} (com SQL) fica com 📌 para o computador`);
    await missCel.goto(BASE + '#/missao/' + comSql.id);
    await missCel.waitForSelector('.desktop-only');
    check(await missCel.locator('.desktop-only').innerText().then((t) => t.includes('Esta missão é para o computador')), `celular: ${comSql.id} mostra o aviso de computador`);
  }
  const leve = MISSOES.find(soEscolha);
  if (leve) {
    await missCel.goto(BASE + '#/missao/' + leve.id);
    await missCel.waitForSelector('.case .missao-cabecalho');
    const n = leve.etapas.length;
    for (let j = 0; j < n; j++) {
      const e = leve.etapas[j];
      const erradas = e.opcoes.filter((_, i) => i !== e.resposta);
      if (j === 0 && n > 1 && erradas.length >= 2) {
        // Errar duas vezes a primeira etapa: a resposta aparece, conta como erro e a missão segue (não resolve).
        await opcao(missCel, erradas[0]).click();
        await missCel.click('text=Confirmar resposta');
        await missCel.waitForSelector('text=você segue para a próxima etapa');
        await opcao(missCel, erradas[1]).click();
        await missCel.click('text=Confirmar resposta');
        await missCel.waitForSelector('.etapa-certa >> text=veja a resposta');
        const rec = await missCel.evaluate(([k, id]) => JSON.parse(localStorage.getItem(k)).records[id], [STORAGE_KEY, leve.id]);
        check(rec && !rec.solved && rec.wrongAttempts === 2 && !rec.revelado,
          `${leve.id}: errar duas vezes a etapa 1 revela a resposta, conta 2 erros e a missão não fica resolvida (${JSON.stringify(rec)})`);
        check((await missCel.locator('.etapa-certa').innerText()).includes(e.opcoes[e.resposta]), `${leve.id}: a resposta da etapa 1 aparece`);
      } else {
        await opcao(missCel, e.opcoes[e.resposta]).click();
        await missCel.click('text=Confirmar resposta');
      }
      if (j < n - 1) {
        if (j > 0 || erradas.length < 2) await missCel.waitForSelector(`text=Etapa ${j + 1} de ${n} certa`);
        await missCel.click(`text=Ir para a etapa ${j + 2}`);
      }
    }
    await missCel.waitForSelector('text=Missão resolvida!');
    const rec = await missCel.evaluate(([k, id]) => { const p = JSON.parse(localStorage.getItem(k)); return { r: p.records[id], rev: p.reviews[id] }; }, [STORAGE_KEY, leve.id]);
    check(rec.r?.solved === true && !rec.rev, `${leve.id}: resolvida no celular, sem entrar na revisão`);
    check(await missCel.evaluate((id) => localStorage.getItem('detetive:etapa:' + id), leve.id) === null, `${leve.id}: resolvida, a etapa guardada é apagada`);
  }
  check(pesadosMissao.length === 0, `celular: missões no modo leve não baixam .wasm, DuckDB nem editor (${pesadosMissao.join(', ')})`);
  await missCelCtx.close();

  // Celular no modo completo: a trava também responde em segundos.
  const phoneFullCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phoneFullCtx.addInitScript(() => { localStorage.setItem('detetive.modo', 'completo'); });
  const phoneFull = await phoneFullCtx.newPage();
  watch(phoneFull);
  await openCase(phoneFull, 'd3-13');
  await typeSql(phoneFull, 'SELECT * FROM cartoes_transacoes t, liquidacoes l');
  const tProdCel = await executarPulandoPrevisao(phoneFull);
  await phoneFull.waitForSelector('.error >> text=Um JOIN sem a condição completa multiplica linhas', { timeout: 15000 });
  const msProdCel = Date.now() - tProdCel;
  check(msProdCel < 10000, `celular (modo completo): produto acidental para em ${msProdCel} ms com a mensagem da trava`);
  await phoneFullCtx.close();

  // ---------- Modo Seleção (plano de 14 dias) na Sessão de hoje ----------
  const planoCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await planoCtx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [STORAGE_KEY, PROGRESSO_D3]);
  const plano = await planoCtx.newPage();
  watch(plano);
  await plano.goto(BASE);
  await plano.click('button:has-text("Ligar o modo Seleção")');
  await plano.waitForSelector('.plano-dia >> text=Dia 1 de 14');
  await plano.waitForSelector('.session-list li[data-plano]');
  const catsPlano = await plano.locator('.session-list li[data-plano]').evaluateAll((els) => els.map((e) => e.dataset.plano));
  check(catsPlano.length === 4 && new Set(catsPlano).size === 4, `modo Seleção: Dia 1 de 14 com 4 itens, um de cada categoria (${catsPlano})`);
  const itensPlano = await plano.evaluate((k) => JSON.parse(localStorage.getItem(k)).planoSelecao, STORAGE_KEY);
  const diaPlano = Object.keys(itensPlano.dias);
  check(diaPlano.length === 1 && itensPlano.dias[diaPlano[0]].length === 4, `modo Seleção: o dia sorteado fica guardado no progresso (${JSON.stringify(itensPlano.dias)})`);
  await plano.click('.plano-selecao-linha button:has-text("Pausar")');
  await plano.waitForSelector('text=Modo Seleção pausado');
  check(await plano.locator('.session-list li[data-plano]').count() === 0, 'modo Seleção pausado: a sessão volta ao normal');
  await plano.click('button:has-text("Retomar o modo Seleção")');
  await plano.waitForSelector('.plano-dia >> text=Dia 1 de 14');
  const depoisPlano = await plano.evaluate((k) => JSON.parse(localStorage.getItem(k)).planoSelecao.dias, STORAGE_KEY);
  check(JSON.stringify(depoisPlano) === JSON.stringify(itensPlano.dias), 'modo Seleção: pausar e retomar não perde o dia sorteado');
  // A questão da Sala de Testes: 1 questão e volta à Sessão com o item feito.
  await plano.click('.session-list li[data-plano="apt"] a');
  await plano.waitForSelector('.apt-opcoes .apt-opcao');
  await plano.locator('.apt-opcoes .apt-opcao').first().click();
  await plano.click('text=Confirmar resposta');
  await plano.click('a:has-text("Voltar à Sessão de hoje")');
  await plano.waitForSelector('.session-list li[data-plano="apt"].done');
  check(true, 'modo Seleção: a questão da Sala de Testes (1 questão) fica feita na Sessão de hoje');
  await planoCtx.close();
  // No AuroraOS: o widget da Sessão de hoje liga o modo Seleção, e a pergunta de entrevista abre a Intranet RH no treino.
  const planoOsCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await planoOsCtx.addInitScript(([k, v]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    if (!localStorage.getItem('detetive.os.perfil')) localStorage.setItem('detetive.os.perfil', JSON.stringify({ nome: 'Alex M.', tema: 'classico', temaEscolhido: true, criadoEm: '2026-12-26T10:00:00.000Z' }));
  }, [STORAGE_KEY, PROGRESSO_D3]);
  const planoOs = await planoOsCtx.newPage();
  watch(planoOs);
  await planoOs.goto(BASE + '#/os');
  await planoOs.click('button:has-text("Entrar no expediente")');
  await planoOs.waitForSelector('.os-sessao');
  await planoOs.click('.os-sessao button:has-text("Ligar o modo Seleção")');
  await planoOs.waitForSelector('.os-sessao .plano-dia >> text=Dia 1 de 14');
  await planoOs.waitForSelector('.os-sessao .session-list li[data-plano]');
  check(await planoOs.locator('.os-sessao .session-list li[data-plano]').count() === 4, 'AuroraOS: o widget mostra o modo Seleção, Dia 1 de 14 com 4 itens');
  await planoOs.click('.os-sessao .session-list li[data-plano="star"] a');
  await planoOs.waitForSelector('section[role="dialog"][data-janela="rh"] >> text=Começar a responder (2 min)');
  check(await planoOs.evaluate(() => location.hash) === '#/os', 'AuroraOS: a pergunta de entrevista do plano abre a Intranet RH no treino, e o hash volta para #/os');
  await planoOsCtx.close();

  // ---------- Simulado de entrevista técnica (Centro de Seleção), com o relógio do Playwright ----------
  await simuladoTecnicoE2E({ browser, BASE, STORAGE_KEY, progresso: PROGRESSO_D3, check, watch });

  // ---------- Celular (modo leve) ----------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await ctx.newPage();
  watch(phone);
  const heavy = [];
  phone.on('request', (r) => {
    const u = r.url();
    if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) heavy.push(u);
  });
  const tLeve = Date.now();
  await phone.goto(BASE);
  await phone.waitForSelector('.app.light .case-list a', { state: 'visible' });
  const msLeve = Date.now() - tLeve;
  console.log(`  tempo até a primeira tela interativa no modo leve: ${msLeve} ms`);
  check(msLeve <= LIMITE_LEVE_MS, `modo leve interativo em até ${LIMITE_LEVE_MS} ms (${msLeve} ms)`);

  // Cada "Entendi" volta ao topo (no celular a página ficava rolada no meio do cartão seguinte).
  await phone.goto(BASE + '#/caso/d1-05');
  await phone.waitForSelector('.concept');
  const entendi = phone.locator('text=Entendi, ir para o caso');
  const rolagens = [];
  while (await entendi.count()) { await entendi.click(); await phone.waitForTimeout(150); rolagens.push(await phone.evaluate(() => scrollY)); }
  check(rolagens.length === 2 && rolagens.every((y) => y === 0), `celular: depois de cada "Entendi" a tela volta ao topo (${rolagens})`);
  await phone.waitForSelector('text=Cronometrado');
  await phone.click('.option:text-is("FALSE, TRUE, NULL")');
  await phone.click('text=Tenho certeza');
  await phone.click('text=Confirmar resposta');
  await phone.waitForSelector('text=Caso resolvido');
  check(true, 'enigma de lógica cronometrado, com confiança, resolvido no celular');
  await openCase(phone, 'd1-06');
  await phone.click('.line >> nth=1');
  await phone.waitForSelector('text=Caso resolvido');
  check(true, 'achar o erro tocando na linha, no celular');
  const prox = await phone.locator('a:has-text("Próximo caso")').getAttribute('href');
  check(prox === '#/caso/d1-09', `celular: "Próximo caso" pula os casos só de computador (${prox})`);
  await phone.goto(BASE + '#/caso/d1-04');
  await phone.waitForSelector('.desktop-only');
  check(await phone.locator('.concept').count() === 0 && await phone.locator('.hints').count() === 0,
    'celular: caso só de computador mostra o aviso no topo, sem cartão antes e sem dicas');

  // Múltipla escolha: no máximo 2 tentativas; depois mostra a resposta, conta como erro e volta na revisão amanhã
  await openCase(phone, 'd1-03');
  await phone.click('.option:text-is("(nenhuma linha)")');
  await phone.click('text=Acho que sim');
  await phone.click('text=Confirmar resposta');
  await phone.waitForSelector('text=Você tem mais uma tentativa');
  check(true, 'primeiro erro na múltipla escolha explica e avisa que resta uma tentativa');
  await phone.click('.option:text-is("Ana | Bruno | Carla")');
  await phone.click('text=Acho que sim');
  await phone.click('text=Confirmar resposta');
  await phone.waitForSelector('.verdict.wrong h3 >> text=Resposta');
  check((await phone.locator('.verdict.wrong h3').innerText()).includes('Carla'), 'segundo erro mostra a resposta com a explicação');
  check(await phone.locator('.option').count() === 0, 'depois da resposta revelada não dá para continuar tentando');
  const revelado = await phone.evaluate((k) => {
    const p = JSON.parse(localStorage.getItem(k));
    const d = new Date(); d.setDate(d.getDate() + 1);
    const amanha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { rec: p.records['d1-03'], rev: p.reviews['d1-03'], amanha };
  }, STORAGE_KEY);
  check(revelado.rec.revelado === true && revelado.rec.wrongAttempts === 2, 'resposta revelada conta como erro no registro');
  check(revelado.rev && revelado.rev.due === revelado.amanha && revelado.rev.step === 0, `caso com resposta revelada volta na revisão amanhã (${revelado.rev && revelado.rev.due})`);

  // Peças: o retorno não conta peças no lugar certo
  await openCase(phone, 'd1-13');
  const bank = phone.locator('.bank');
  for (const peca of ['SELECT', 'nome, renda_mensal', "WHERE uf = 'RJ'", 'FROM clientes', 'ORDER BY renda_mensal DESC, id', 'LIMIT 5']) {
    await bank.getByRole('button', { name: peca, exact: true }).click();
  }
  await phone.click('.pieces >> text=Conferir');
  const retornoPecas = await phone.locator('.pieces .error').innerText();
  check(/FROM vem antes de WHERE/.test(retornoPecas) && !/lugar certo|\d/.test(retornoPecas), `peças: retorno pela ordem lógica, sem contagem (${retornoPecas})`);
  // d2-02 (prever-saida do D2) no modo leve, sem baixar nada pesado.
  await openCase(phone, 'd2-02');
  await phone.click('.option:text-is("5, 4, 2")');
  await phone.click('text=Tenho certeza');
  await phone.click('text=Confirmar resposta');
  await phone.waitForSelector('text=Caso resolvido');
  check(true, 'd2-02 resolvido no celular (modo leve)');
  // d3-02 (prever-saida com duas mini-tabelas) no modo leve: as duas aparecem, com o nome, sem rolagem para o lado.
  await openCase(phone, 'd3-02');
  const nomesMinis = await phone.locator('.minis .mini code').allInnerTexts();
  check(JSON.stringify(nomesMinis) === JSON.stringify(['cartoes_mini', 'clientes_mini']), `d3-02 no celular mostra as duas mini-tabelas (${nomesMinis})`);
  const largura = await phone.evaluate(() => ({ doc: document.documentElement.scrollWidth, tela: innerWidth }));
  check(largura.doc <= largura.tela, `d3-02 no celular sem rolagem horizontal (${largura.doc} ≤ ${largura.tela})`);
  const caixas = await phone.locator('.minis .mini').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top }; }));
  check(caixas.length === 2 && caixas.every((c) => c.left >= 0 && c.right <= 390), `as duas mini-tabelas cabem na largura do celular (${JSON.stringify(caixas)})`);
  await phone.click('.option:text-is("10, Ana | 11, Ana")');
  await phone.click('text=Tenho certeza');
  await phone.click('text=Confirmar resposta');
  await phone.waitForSelector('text=Caso resolvido');
  check(true, 'd3-02 resolvido no celular (modo leve)');
  // Levar o progresso para outro celular, no modo leve (CompressionStream nativo, sem .wasm).
  const vigiarCelular = (pg) => {
    watch(pg);
    pg.on('request', (r) => { const u = r.url(); if (/\.wasm(\?|$)/.test(u) || /CityMap|duckBrowser|duckdb|InvestigationChallenge|phaser|codemirror/i.test(u)) heavy.push(u); });
  };
  await transferirProgresso(browser, phone, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true }, 'd1-05', 'celular', vigiarCelular, check);
  // Caso de SQL aberto no celular: o pré-aquecimento do banco (requestIdleCallback) não pode rodar no modo leve.
  await phone.goto(BASE + '#/caso/d1-01');
  await phone.waitForSelector('.case');
  await phone.waitForTimeout(3500);
  await phone.goto(BASE + '#/');
  await phone.waitForSelector('.case-list');
  // Modo Seleção no celular (modo leve): Dia 1 de 14 com 4 itens, sem baixar nada pesado.
  await phone.goto(BASE + '#/');
  await phone.click('button:has-text("Ligar o modo Seleção")');
  await phone.waitForSelector('.plano-dia >> text=Dia 1 de 14');
  await phone.waitForSelector('.session-list li[data-plano]');
  const catsCel = await phone.locator('.session-list li[data-plano]').evaluateAll((els) => els.map((e) => e.dataset.plano));
  check(catsCel.length === 4, `celular: modo Seleção com Dia 1 de 14 e 4 itens (${catsCel})`);
  const hrefSqlCel = catsCel.includes('sql') ? await phone.locator('.session-list li[data-plano="sql"] a').getAttribute('href') : null;
  check(hrefSqlCel === null || hrefSqlCel.startsWith('#/revisao/'), `celular: o caso de SQL do plano abre como revisão (${hrefSqlCel})`);
  check(heavy.length === 0, `modo leve não baixa .wasm, DuckDB, Phaser nem editor (${heavy.length} arquivos pesados: ${heavy.join(', ')})`);

  check(errors.length === 0, `sem erros no navegador ${JSON.stringify(errors)}`);
  await browser.close();
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
