// Teste de ponta a ponta da casca do AuroraOS (computador do banco) no Chromium headless sobre o `vite preview`:
// login com crachá, mesa, barra de tarefas, molduras, atalhos, ponte de rotas e o site sem o pacote do AuroraOS.
// Menu Iniciar (teclado, abrir app, encerrar o expediente), alvos de toque do Clássico e o perfil antigo que vira Clássico.
// Depois, o expediente completo em 1280×720 e 1920×1080 nos três temas: Correio (d1-01 resolvido e "Próximo caso →"),
// Terminal, Arquivos, Manual, Agenda, Intranet RH, Prédio, Central de Modelos (matriz e ROC), Relatório, Meu crachá (exportar e importar) e a conversa de
// promoção (que abre o Portal de Dados) e uma missão de ponta a ponta (Sessão de hoje → Pipeline, Portal → Ver pedido
// de acesso pendente → m-01, Correio → m-02 no Pipeline com fechar e reabrir, Servidor); cada janela maximizada e em meia tela passa
// por uma auditoria de texto cortado e de contraste (WCAG AA). Antes da promoção, a mesa não tem as janelas das missões.
// Revisão de código: #/revisao-codigo e #/caso/r-01 pela ponte, no Correio.
// Caderno: o guiado "Fechamento do D3" inteiro (Executar todas), Ctrl+Enter numa célula nova, gráfico, .md e #/caderno.
// Roda depois do smoke e da Trilha (scripts/e2e.sh). Cada verificação imprime ✓ ou ✗; sai com código 1 se alguma
// falhar. SHOTS=<pasta>: salva as telas. COMBOS=classico-1280x720,…: só essas combinações do expediente completo.
// E2E_PARALELO=<n>: quantas combinações rodam ao mesmo tempo (padrão 2; 1 = uma de cada vez).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { parse: parseYaml } = require('yaml');

const BASE = process.env.E2E_BASE || 'http://localhost:4173/'; // E2E_BASE: outro servidor
const SHOTS = process.env.SHOTS || '';
const CHAVE_PERFIL = 'detetive.os.perfil';
const EVENTO_PERFIL = 'detetive-os-perfil';
const ALTURA_BARRA = 44;
const TITULOS_DA_MESA = {
  correio: 'Correio interno', terminal: 'Terminal SQL', arquivos: 'Arquivos', manual: 'Manual do Analista', agenda: 'Agenda',
  rh: 'Intranet RH', predio: 'Prédio Aurora', relatorio: 'Relatório do expediente', perfil: 'Meu crachá',
  modelos: 'Central de Modelos',
  observatorio: 'Observatório',
  caderno: 'Caderno',
  paineis: 'Painéis',
};
const PACOTE_DO_OS = /AuroraOS|\/inter-|jetbrains-mono|pixelify/i;

let falhas = 0;
const ok = (msg) => console.log('✓', msg);
const falha = (msg) => { falhas++; console.log('✗', msg); };
const check = (cond, msg) => (cond ? ok(msg) : falha(msg));
/** Roda `f` para cada item, no máximo `n` de cada vez (a ordem de início segue a lista). */
async function emParalelo(itens, n, f) {
  const fila = [...itens];
  await Promise.all(Array.from({ length: Math.min(n, fila.length) }, async () => { while (fila.length) await f(fila.shift()); }));
}
async function etapa(nome, f) {
  try { await f(); } catch (e) { falha(`${nome}: ${String(e.message).split('\n')[0]}`); }
}
/** Fecha as janelas e o widget: a etapa seguinte começa com a mesa limpa, mesmo depois de uma falha. */
async function limparMesa(page) {
  for (let i = 0; i < 12 && await page.locator('section[role="dialog"]').count(); i++) {
    const s = page.locator('section[role="dialog"]').last();
    if (await s.isHidden()) await page.click(`.os-barra-app[data-app="${await s.getAttribute('data-janela')}"]`);
    await page.locator('section[role="dialog"]:visible button[aria-label="Fechar (Ctrl+F4)"]').last().click();
  }
  if (await page.locator('.os-sessao').count()) await page.click('.os-sessao-fechar');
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

const STORAGE_KEY = 'detetive.progress.v1';
const resolvido = (id) => ({ caseId: id, solved: true, hintsUsed: 0, wrongAttempts: 0, errosTolerados: 2, versaoRegra: 2, solvedAt: '2026-12-20T10:00:00.000Z', updatedAt: '2026-12-20T10:00:00.000Z' });
const D1_CONCEITOS = ['select-colunas', 'where-filtros', 'ordenacao-limite', 'null-logica', 'operadores-logicos', 'qualidade-dados'];
const D2_CONCEITOS = ['agregacao', 'contagem-distinta', 'group-by', 'having', 'case-when', 'media-de-medias'];
const D3_CONCEITOS = ['chaves', 'inner-join', 'cardinalidade', 'left-join', 'anti-join', 'self-join'];
const progresso = (records, concepts, reviews = {}) => JSON.stringify({
  records: Object.fromEntries(records.map((id) => [id, resolvido(id)])), reviews, events: [], historias: {},
  placement: { concepts, updatedAt: '2026-12-20T10:00:00.000Z' },
});
/** D1 e D2 dominados com os chefes: andar 3 aberto (fase 2, HOMOLOGAÇÃO), uma revisão vencida do d1-01. */
const PROGRESSO_ANDAR3 = progresso(['d1-01', 'd1-15', 'd2-18'], [...D1_CONCEITOS, ...D2_CONCEITOS],
  { 'd1-01': { caseId: 'd1-01', step: 1, due: '2026-12-20', updatedAt: '2026-12-19T10:00:00.000Z' } });
/** D3 dominado e d3-18 resolvido: fase 3 e a primeira conversa de promoção pendente. */
const PROGRESSO_PROMOCAO = progresso(['d1-15', 'd2-18', 'd3-18'], [...D1_CONCEITOS, ...D2_CONCEITOS, ...D3_CONCEITOS]);
const PROGRESSO_D2 = progresso(['d1-15'], D1_CONCEITOS);
/** Fase 3 com a promoção já vista: o Portal de Dados aberto, sem o aviso da conversa por cima. */
const PROGRESSO_MISSOES = JSON.stringify({ ...JSON.parse(PROGRESSO_PROMOCAO), promocoesVistas: ['promocao-1'] });
/** Missões de dados lidas dos YAML (consultas oficiais digitadas, opções tocadas pelo texto). */
const MISSOES = Object.fromEntries(fs.readdirSync('content/missoes').filter((f) => f.endsWith('.yaml'))
  .map((f) => parseYaml(fs.readFileSync(path.join('content/missoes', f), 'utf8'))).map((m) => [m.id, m]));
const APPS_DAS_MISSOES = ['portal', 'pipeline', 'servidor'];
/** Revisão de código de colega (content/revisao): linhas e comentários vêm dos YAML. */
const REVISOES = fs.readdirSync('content/revisao').filter((f) => f.endsWith('.yaml')).sort()
  .map((f) => parseYaml(fs.readFileSync(path.join('content/revisao', f), 'utf8')));

async function digitarSql(page, raiz, sql) {
  const ed = page.locator(`${raiz} .cm-content`);
  await ed.waitFor();
  await ed.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(sql);
  await page.keyboard.press('Escape'); // fecha o autocompletar
}
async function passarCartoes(page, raiz) {
  await page.waitForSelector(`${raiz} .case`);
  const b = page.locator(`${raiz} >> text=Entendi, ir para o caso`);
  while (await b.count()) { await b.first().click(); await page.waitForTimeout(50); }
}
/** Entrega a consulta da etapa; se a previsão aparecer, prevê e entrega. */
async function entregarSql(page, raiz, sql) {
  await digitarSql(page, raiz, sql.replace(/\s+/g, ' ').trim());
  await page.click(`${raiz} >> text=Entregar resposta`);
  await page.waitForTimeout(300);
  if (await page.locator(`${raiz} .previsao`).count()) {
    await page.click(`${raiz} .previsao .chip:text-is("11–100")`);
    await page.click(`${raiz} .previsao .chip:text-is("Acho que sim")`);
    await page.click(`${raiz} >> text=Entregar com essa previsão`);
  }
}
/** Responde uma etapa de escolha pelo texto da opção. */
async function escolher(page, raiz, texto) {
  await page.locator(raiz).getByRole('radio', { name: texto, exact: true }).click();
  await page.click(`${raiz} >> text=Confirmar resposta`);
}
/** Joga a missão da etapa `de` até o fim (a tela já está na etapa `de`). */
async function jogarMissao(page, raiz, m, de = 0) {
  const total = m.etapas.length;
  for (let j = de; j < total; j++) {
    const e = m.etapas[j];
    if (e.tipo === 'escolha') await escolher(page, raiz, e.opcoes[e.resposta]);
    else await entregarSql(page, raiz, e.consulta_oficial);
    if (j < total - 1) {
      await page.waitForSelector(`${raiz} >> text=Etapa ${j + 1} de ${total} certa`, { timeout: 90000 });
      await page.click(`${raiz} >> text=Ir para a etapa ${j + 2}`);
    }
  }
  await page.waitForSelector(`${raiz} >> text=Missão resolvida!`, { timeout: 90000 });
}
const estadosDaEsteira = (page) => page.locator('section[data-janela="pipeline"] .os-pipeline-cartao')
  .evaluateAll((els) => els.map((e) => (e.className.match(/os-pipeline-(feita|atual|pendente)/) || [])[1]));

/** Perfil já criado (o login só pede "Entrar no expediente") e, opcionalmente, um progresso semeado. */
async function novoContexto(browser, { w, h, tema = 'classico', prog = null, extra = {} }) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, ...extra });
  await c.addInitScript(([k, t, kp, p]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ nome: 'Alex M.', tema: t, temaEscolhido: true, criadoEm: '2026-12-26T10:00:00.000Z' }));
    if (p && !localStorage.getItem(kp)) localStorage.setItem(kp, p);
  }, [CHAVE_PERFIL, tema, STORAGE_KEY, prog]);
  return c;
}

/**
 * Auditoria da tela: texto cortado por um contêiner que esconde o excesso (reticências de propósito na prévia do
 * e-mail, no nome da janela e no botão da barra ficam de fora), texto que passa da borda do contêiner com rolagem
 * (tabelas e código rolam de propósito) e contraste do texto com o fundo abaixo de 4,5:1 (3:1 em texto grande).
 */
async function auditar(page) {
  return page.evaluate(() => {
    const parse = (c) => {
      let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c);
      if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
      m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/.exec(c);
      if (m) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]];
      return null;
    };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const razao = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const misturar = (cima, baixo) => [0, 1, 2].map((i) => cima[i] * cima[3] + baixo[i] * (1 - cima[3])).concat(1);
    const raiz = document.querySelector('.os');
    // Fundo efetivo: camadas de cor até a primeira opaca; com imagem ou degradê no caminho (fora a mesa), não dá para medir.
    const fundo = (el) => {
      const camadas = [];
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage !== 'none' && e !== raiz) return null;
        const c = parse(cs.backgroundColor);
        if (c && c[3] > 0) { camadas.push(c); if (c[3] >= 1) break; }
      }
      let cor = camadas.pop();
      if (!cor || cor[3] < 1) return null;
      while (camadas.length) cor = misturar(camadas.pop(), cor);
      return cor;
    };
    const desc = (el) => `${el.tagName.toLowerCase()}${[...el.classList].map((c) => '.' + c).join('')} "${(el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 50)}"`;
    const visivel = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.05; };
    const DE_PROPOSITO = '.sr-only, .os-correio-previa, .os-janela-nome, .os-barra-app-nome, .os-sessao-titulo h2, .cm-editor, svg';
    const achados = [];
    for (const el of raiz.querySelectorAll('*')) {
      if (el.closest(DE_PROPOSITO) || !visivel(el)) continue;
      const temTexto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!temTexto) continue;
      const cs = getComputedStyle(el);
      if ((el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(cs.overflowX)) || (el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2 && /hidden|clip/.test(cs.overflowY)))
        achados.push(`cortado: ${desc(el)}`);
      if (!el.closest('table, .table-wrap, pre, .code')) {
        for (let a = el.parentElement; a && a !== raiz; a = a.parentElement) {
          if (!/auto|scroll|hidden|clip/.test(getComputedStyle(a).overflowX)) continue;
          const r = el.getBoundingClientRect(), j = a.getBoundingClientRect();
          if (r.right > j.right + 1 || r.left < j.left - 1) achados.push(`passa da borda: ${desc(el)}`);
          break;
        }
      }
      const cor = parse(cs.color), bg = fundo(el);
      if (cor && bg && !el.closest('button:disabled, [aria-disabled="true"]')) {
        const r = razao(cor[3] < 1 ? misturar(cor, bg) : cor, bg);
        const grande = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700);
        if (r < (grande ? 3 : 4.5)) achados.push(`contraste ${r.toFixed(2)}: ${desc(el)} (${cs.color})`);
      }
    }
    // Link que sai do jogo sem ser https (os `#/…` passam pela ponte de rotas).
    for (const a of raiz.querySelectorAll('a[href]')) {
      const h = a.getAttribute('href');
      if (visivel(a) && !h.startsWith('#') && !h.startsWith('https:')) achados.push(`link fora da ponte: ${h}`);
    }
    return [...new Set(achados)];
  });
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
    check(perfil?.nome === 'Alex M.' && perfil?.tema === 'classico', 'login: perfil salvo no aparelho, no tema Clássico (o padrão)');
    check(await page.getAttribute('.os', 'data-tema') === 'classico', 'login: a mesa abre no Clássico');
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
      localStorage.setItem(k, JSON.stringify({ ...p, tema: 'classico' }));
      window.dispatchEvent(new Event(ev));
    }, [CHAVE_PERFIL, EVENTO_PERFIL]);
  });

  await etapa('#/perfil e #/ dentro do AuroraOS não mostram o site; o hash volta para #/os', async () => {
    await pedir(page, '#/perfil', 'perfil');
    check(await page.locator('.topbar').count() === 0 && await page.evaluate(() => location.hash) === '#/os', '#/perfil abre o Meu crachá, sem o site, e o hash volta para #/os');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForFunction(() => location.hash === '#/os');
    check(await page.locator('.topbar').count() === 0 && await page.locator('.os-barra').count() === 1 && await page.locator('.os-sessao').count() === 1,
      '#/ continua no AuroraOS e mostra a Sessão de hoje (o início)');
    await page.goBack();
    await page.waitForTimeout(200);
    check(await page.locator('.topbar').count() === 0 && await page.locator('.os-barra').count() === 1, 'Voltar do navegador continua no AuroraOS');
    await page.keyboard.press('Control+F4');
  });

  await etapa('Voltar do navegador entre duas entradas #/os (só popstate, sem hashchange) mostra a Sessão de hoje', async () => {
    await limparMesa(page);
    try {
      await pedir(page, '#/revisao', 'agenda');
      await page.waitForFunction(() => location.hash === '#/os');
      if (await page.locator('.os-sessao').count()) await page.click('.os-sessao-fechar');
      check(await page.locator('.os-sessao').count() === 0 && await page.evaluate(() => history.length) >= 2, 'Agenda aberta pelo link, widget fechado, duas entradas #/os no histórico');
      await page.evaluate(() => {
        const vistos = [];
        window.addEventListener('hashchange', () => vistos.push('hashchange'), { once: true });
        window.addEventListener('popstate', () => vistos.push('popstate'), { once: true });
        window.__vistos = vistos;
      });
      await page.goBack();
      await page.locator('.os-sessao:has-text("Sessão de hoje")').waitFor({ timeout: 3000 });
      const vistos = await page.evaluate(() => window.__vistos);
      check(vistos.includes('popstate') && !vistos.includes('hashchange'), `o Voltar entre duas entradas #/os só dispara popstate (${vistos.join(', ')})`);
      check(await page.evaluate(() => location.hash) === '#/os' && await page.locator('.topbar').count() === 0 && await page.locator('.os-barra').count() === 1,
        'Voltar do navegador mostra a Sessão de hoje, continua no AuroraOS e o hash fica em #/os');
    } finally {
      // o widget fica por cima da Agenda e cobriria o botão de fechar
      if (await page.locator('.os-sessao').count()) await page.click('.os-sessao-fechar');
      await limparMesa(page);
    }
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

  await etapa('Revisão de código: #/revisao-codigo abre o Correio na pasta; #/caso/r-01 resolvido tocando na linha', async () => {
    await limparMesa(page);
    const J = 'section[data-janela="correio"]';
    const r01 = REVISOES[0];
    try {
      await pedir(page, '#/revisao-codigo', 'correio');
      await page.waitForSelector(`${J} .os-correio-pasta.on:has-text("Revisão de código")`);
      const itens = await page.locator(`${J} .os-correio-lista li`).count();
      check(itens === REVISOES.length && await page.evaluate(() => location.hash) === '#/os',
        `#/revisao-codigo abre o Correio na pasta "Revisão de código" com os ${REVISOES.length} pedidos e o hash volta para #/os (${itens})`);
      await pedir(page, `#/caso/${r01.id}`, 'correio');
      await page.waitForSelector(`${J} .revisar`);
      check((await page.locator(`${J} .os-correio-cabecalho`).innerText()).includes('Colega do Cadastro'), `#/caso/${r01.id} abre o pedido no Correio, de colega do Cadastro`);
      for (const l of r01.linhas_com_problema) await page.click(`${J} .revisar-linhas li:nth-child(${l.linha}) button`);
      await page.click(`${J} button:has-text("Conferir marcação")`);
      for (const l of r01.linhas_com_problema) await page.click(`${J} .revisar-comentario button.option:text-is(${JSON.stringify(l.opcoes[l.resposta])})`);
      await page.waitForSelector(`${J} >> text=Caso resolvido`);
      const achados = await auditar(page);
      check(achados.length === 0, `${r01.id} resolvido no Correio; tela sem texto cortado, contraste ruim nem link fora da ponte${achados.length ? ' — ' + achados.slice(0, 6).join(' | ') : ''}`);
      const rec = await page.evaluate(([k, id]) => { const p = JSON.parse(localStorage.getItem(k)); return { r: p.records[id], rev: p.reviews[id] }; }, [STORAGE_KEY, r01.id]);
      check(rec.r?.solved === true && !rec.rev, `${r01.id} gravado como resolvido, fora da revisão espaçada`);
      await pedir(page, '#/revisao', 'agenda');
      check(await janela(page, 'agenda').count() === 1, '#/revisao continua abrindo a Agenda (revisão espaçada), sem colidir com #/revisao-codigo');
    } finally {
      if (await page.locator('.os-sessao').count()) await page.click('.os-sessao-fechar');
      await limparMesa(page);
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

  await etapa('menu Iniciar: apps da mesa, teclado, abrir uma janela e encerrar o expediente', async () => {
    await limparMesa(page);
    const iniciar = page.locator('.os-barra-iniciar');
    await iniciar.click();
    const menu = page.locator('#os-menu-iniciar[role="menu"]');
    await menu.waitFor();
    check(await iniciar.getAttribute('aria-expanded') === 'true', 'Iniciar: aria-expanded verdadeiro com o menu aberto');
    const rotulos = await menu.locator('[role="menuitem"]').allTextContents();
    check(JSON.stringify(rotulos.slice(0, -3)) === JSON.stringify(Object.values(TITULOS_DA_MESA)) && rotulos.slice(-3).join('|') === 'Sessão de hoje|Mostrar a área de trabalho|Encerrar o expediente',
      `Iniciar: os apps da mesa na ordem e as ações do expediente (${rotulos.join(', ')})`);
    check(await page.evaluate(() => document.activeElement?.getAttribute('data-item')) === 'correio', 'Iniciar: o foco vai para o primeiro item');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    check(await page.evaluate(() => document.activeElement?.getAttribute('data-item')) === 'arquivos', 'Iniciar: seta para baixo anda pelos itens');
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
    check(await page.evaluate(() => document.activeElement?.getAttribute('data-item')) === 'sair', 'Iniciar: seta para cima dá a volta até o último item');
    await page.keyboard.press('Escape');
    check(await menu.count() === 0 && await page.evaluate(() => document.activeElement?.classList.contains('os-barra-iniciar')), 'Iniciar: Esc fecha o menu e devolve o foco ao botão');
    await iniciar.click();
    await menu.locator('[data-item="manual"]').click();
    await janela(page, 'manual').waitFor();
    check(await menu.count() === 0 && await focada(page) === 'manual', 'Iniciar: escolher um app fecha o menu e abre a janela focada');
    await page.keyboard.press('Control+F4');
    await iniciar.click();
    await page.mouse.click(640, 300);
    check(await menu.count() === 0, 'Iniciar: tocar fora fecha o menu');
    await iniciar.click();
    await menu.locator('[data-item="sair"]').click();
    await page.waitForSelector('.os-login');
    check(await page.locator('.os-barra').count() === 0 && await page.locator('.os-login input').count() === 0, 'Encerrar o expediente: volta ao crachá com o perfil guardado');
    await page.reload();
    await page.waitForSelector('.os-login');
    check(true, 'Encerrar o expediente: recarregar pede o crachá de novo');
    await entrar(page);
  });

  await etapa('Clássico: alvos de toque de pelo menos 32 px na barra, nas janelas e no menu', async () => {
    await limparMesa(page);
    await page.click('.os-icone-mesa[data-app="agenda"]');
    await janela(page, 'agenda').waitFor();
    await page.click('.os-barra-iniciar');
    const pequenos = await page.evaluate(() => [...document.querySelectorAll('.os-barra button, .os-janela-controles button, .os-menu-item, .os-icone-mesa')]
      .map((b) => { const r = b.getBoundingClientRect(); return { n: b.getAttribute('aria-label') || b.textContent.trim().slice(0, 20), w: r.width, h: r.height }; })
      .filter((r) => r.w < 32 || r.h < 32).map((r) => `${r.n} ${Math.round(r.w)}×${Math.round(r.h)}`));
    check(pequenos.length === 0, `Clássico: todo alvo com 32 px ou mais${pequenos.length ? ' — ' + pequenos.join(' | ') : ''}`);
    const achados = await auditar(page);
    check(achados.length === 0, `Clássico: menu Iniciar aberto sem texto cortado nem contraste ruim${achados.length ? ' — ' + achados.slice(0, 6).join(' | ') : ''}`);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+F4');
  });
  await ctx.close();

  await etapa('perfil antigo com o Corporativo de fábrica abre no Clássico; o Corporativo escolhido fica', async () => {
    for (const [extra, esperado] of [[{}, 'classico'], [{ temaEscolhido: true }, 'corporativo']]) {
      const c = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      await c.addInitScript(([k, e]) => localStorage.setItem(k, JSON.stringify({ nome: 'Alex M.', tema: 'corporativo', criadoEm: '2026-12-26T10:00:00.000Z', ...e })), [CHAVE_PERFIL, extra]);
      const p = await c.newPage();
      vigiar(p, 'perfil antigo');
      await p.goto(BASE + '#/os');
      await p.waitForSelector('.os-login');
      check(await p.getAttribute('.os', 'data-tema') === esperado, `perfil "corporativo"${extra.temaEscolhido ? ' escolhido' : ' de fábrica'}: tema ${esperado}`);
      await c.close();
    }
  });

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

  // ---------- Expediente completo, em 1280×720 e 1920×1080 nos três temas ----------
  const COMBOS = (process.env.COMBOS || 'classico-1280x720,corporativo-1280x720,retro-1280x720,classico-1920x1080,corporativo-1920x1080,retro-1920x1080').split(',');
  // Cada combinação usa só contextos próprios (aparelho, tema e progresso isolados), então duas rodam ao mesmo tempo no
  // mesmo Chromium; as linhas de cada uma levam a etiqueta [tema L×A]. E2E_PARALELO=1 volta a rodar uma de cada vez.
  const PARALELO = Math.max(1, Number(process.env.E2E_PARALELO) || 2);
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  await emParalelo(COMBOS, PARALELO, async (combo) => {
    const [tema, tam] = combo.split('-');
    const [w, h] = tam.split('x').map(Number);
    const tag = `[${tema} ${w}×${h}]`;
    const foto = async (p, nome) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${tema}-${w}x${h}-${nome}.png`) }); };
    /** Auditoria da tela na hora; `nome` também vira o nome da foto. */
    const conferir = async (p, nome) => {
      await foto(p, nome);
      const achados = await auditar(p);
      check(achados.length === 0, `${tag} ${nome}: sem texto cortado, contraste ruim nem link fora da ponte${achados.length ? ' — ' + achados.slice(0, 6).join(' | ') : ''}`);
    };
    /** Cada janela maximizada e encaixada à esquerda (meia tela) passa pela auditoria. */
    const conferirJanela = async (p, tipo, nome) => {
      await conferir(p, `${nome}-max`);
      if (w === 1280) {
        await p.keyboard.press('Control+F7');
        await p.waitForTimeout(150);
        await conferir(p, `${nome}-meia`);
        await p.keyboard.press('Control+F10');
      }
    };
    /** A ação principal aparece sem rolar (dentro da área acima da barra de tarefas). */
    const acaoVisivel = async (p, seletor, rotulo) => {
      const b = await p.locator(seletor).first().boundingBox();
      check(!!b && b.y >= 0 && b.y + b.height <= h - ALTURA_BARRA && b.x >= 0 && b.x + b.width <= w,
        `${tag} ${rotulo} visível sem rolar (${b ? `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}×${Math.round(b.height)}` : 'ausente'})`);
    };

    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const p = await ctx.newPage();
    vigiar(p, `expediente ${tema} ${w}×${h}`);

    await etapa(`${tag} login e mesa`, async () => {
      await p.goto(BASE + '#/os');
      await p.waitForSelector('.os-login');
      await p.evaluate(([k, t]) => localStorage.setItem(k, JSON.stringify({ nome: 'Alex M.', tema: t, temaEscolhido: true, criadoEm: '2026-12-26T10:00:00.000Z' })), [CHAVE_PERFIL, tema]);
      await p.reload();
      await p.waitForSelector('.os-login');
      await p.waitForTimeout(200);
      await conferir(p, '01-login');
      await entrar(p);
      check(await p.getAttribute('.os', 'data-tema') === tema, `${tag} tema ${tema} aplicado`);
      await p.waitForTimeout(200);
      await conferir(p, '02-mesa');
    });

    await etapa(`${tag} Correio: d1-01 resolvido pela ponte e "Próximo caso →" na mesma janela`, async () => {
      await pedir(p, '#/caso/d1-01', 'correio');
      const J = 'section[data-janela="correio"]';
      await p.waitForSelector(`${J} .concept`);
      check(true, `${tag} #/caso/d1-01 abre o Correio com o cartão de conceito`);
      await conferir(p, '03-correio-cartao');
      await passarCartoes(p, J);
      await p.waitForTimeout(100);
      const rolagem = await p.evaluate((j) => document.querySelector(`${j} .os-correio-leitura`).scrollTop, J);
      check(rolagem === 0, `${tag} depois dos cartões de conceito, a leitura volta ao topo (${rolagem})`);
      await acaoVisivel(p, `${J} button:has-text("Entregar resposta")`, 'Correio: "Entregar resposta"');
      await conferirJanela(p, 'correio', '04-correio-caso');
      await acaoVisivel(p, `${J} button:has-text("Entregar resposta")`, 'Correio maximizado de novo: "Entregar resposta"');
      await p.keyboard.press('Control+F7');
      await acaoVisivel(p, `${J} button:has-text("Entregar resposta")`, 'Correio encaixado à esquerda: "Entregar resposta"');
      await p.keyboard.press('Control+F10');
      await digitarSql(p, J, "SELECT nome, cidade, segmento FROM clientes WHERE segmento = 'private';");
      await p.click(`${J} >> text=Entregar resposta`);
      await p.waitForSelector(`${J} .previsao`);
      await p.click(`${J} .previsao .chip:text-is("11–100")`);
      await p.click(`${J} .previsao .chip:text-is("Acho que sim")`);
      await p.click(`${J} >> text=Entregar com essa previsão`);
      await p.waitForSelector(`${J} >> text=Caso resolvido`, { timeout: 90000 });
      check(true, `${tag} d1-01 resolvido dentro do Correio`);
      await conferir(p, '05-correio-resolvido');
      await p.click(`${J} a:has-text("Próximo caso →")`);
      await p.waitForSelector(`${J} .case h2:has-text("Quem atender primeiro")`);
      check(await janela(p, 'correio').count() === 1 && await p.locator('.topbar').count() === 0 && await p.evaluate(() => location.hash) === '#/os',
        `${tag} "Próximo caso →" abre o d1-02 no mesmo Correio, sem o site`);
      const resolvidoD101 = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['d1-01']?.solved, STORAGE_KEY);
      check(resolvidoD101 === true, `${tag} d1-01 resolvido no progresso`);
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Terminal: Ctrl+Enter, erro, divisor e tabela larga`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="terminal"]');
      const J = 'section[data-janela="terminal"]';
      await janela(p, 'terminal').waitFor();
      await acaoVisivel(p, `${J} button:has-text("▶ Executar")`, 'Terminal: "▶ Executar"');
      await digitarSql(p, J, 'SELECT count(*) AS n FROM transacoes');
      await p.keyboard.press('Control+Enter');
      await p.waitForSelector(`${J} .os-terminal-resultado >> text=1 linha`, { timeout: 90000 });
      check(await encaixeDe(p, 'terminal') === 'max', `${tag} Ctrl+Enter no editor roda a consulta e a janela continua maximizada`);
      await digitarSql(p, J, 'SELEC 1');
      await p.keyboard.press('Control+Enter');
      await p.waitForSelector(`${J} [role="alert"]`, { timeout: 30000 });
      check(true, `${tag} erro de sintaxe aparece em role=alert`);
      const sep = p.locator(`${J} [role="separator"]`);
      const antes = Number(await sep.getAttribute('aria-valuenow'));
      await sep.focus();
      await p.keyboard.press('ArrowUp');
      await p.keyboard.press('ArrowUp');
      const depois = Number(await sep.getAttribute('aria-valuenow'));
      check(depois === antes - 48, `${tag} divisor pelo teclado (${antes} → ${depois})`);
      await digitarSql(p, J, 'SELECT c.*, t.* FROM clientes c JOIN contas t ON t.cliente_id = c.id');
      await p.keyboard.press('Control+Enter');
      await p.waitForSelector(`${J} .os-terminal-resultado table`, { timeout: 60000 });
      const rolou = await p.evaluate((j) => {
        const wrap = document.querySelector(`${j} .os-terminal-resultado .table-wrap`);
        const larga = wrap.scrollWidth > wrap.clientWidth;
        wrap.scrollLeft = wrap.scrollWidth;
        const td = wrap.querySelector('tbody td');
        const r = td.getBoundingClientRect(), rw = wrap.getBoundingClientRect();
        return { larga, colunas: wrap.querySelectorAll('thead th').length, primeira: r.left >= rw.left - 1 && r.right <= rw.right };
      }, J);
      check(rolou.larga && rolou.colunas === 18 && rolou.primeira, `${tag} 18 colunas rolam na horizontal com a 1ª coluna visível (${JSON.stringify(rolou)})`);
      await conferirJanela(p, 'terminal', '06-terminal');
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Arquivos: prévia e dicionário de clientes`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="arquivos"]');
      const J = 'section[data-janela="arquivos"]';
      await p.click(`${J} button:has-text("clientes")`);
      await p.waitForSelector(`${J} .os-arquivos-previa tbody tr`, { timeout: 60000 });
      const linhas = await p.locator(`${J} .os-arquivos-previa tbody tr`).count();
      const dic = await p.locator(`${J} .os-arquivos-dicionario tbody tr`).count();
      check(linhas === 6 && dic >= 10, `${tag} clientes: 6 linhas de prévia e o dicionário (${linhas}, ${dic})`);
      const aviso = await p.locator(`${J} .os-arquivos-aviso-previa`).innerText();
      check(aviso === 'Primeiras 6 de 300 linhas. Para ver tudo, consulte no Terminal.', `${tag} Arquivos: aviso de prévia parcial (${aviso})`);
      const valores = await p.locator(`${J} .os-arquivos-dicionario tr:has(code:text-is("segmento")) .os-arquivos-valores`).innerText();
      check(valores.includes("'private'") && valores.includes("'alta_renda'"), `${tag} Arquivos: valores de segmento com private (${valores})`);
      await acaoVisivel(p, `${J} button:has-text("Abrir no Terminal")`, 'Arquivos: "Abrir no Terminal"');
      await conferirJanela(p, 'arquivos', '07-arquivos');
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Agenda sem revisão: "Voltar ao início" fecha a janela e mostra a Sessão de hoje`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="agenda"]');
      const J = 'section[data-janela="agenda"]';
      await p.waitForSelector(`${J} >> text=Nenhuma revisão para hoje`);
      await conferirJanela(p, 'agenda', '08-agenda-vazia');
      await p.click(`${J} a:has-text("Voltar ao início")`);
      await janela(p, 'agenda').waitFor({ state: 'detached' });
      check(await p.locator('.os-sessao').count() === 1 && await p.locator('.topbar').count() === 0 && await p.evaluate(() => location.hash) === '#/os',
        `${tag} "Voltar ao início" fecha a Agenda e mostra a Sessão de hoje, sem o site`);
      await p.click('.os-sessao-fechar');
    });

    await etapa(`${tag} Intranet RH: Centro → Sala de Testes na mesma janela`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="rh"]');
      const J = 'section[data-janela="rh"]';
      await p.waitForSelector(`${J} >> text=Centro de Seleção`);
      await conferirJanela(p, 'rh', '09-rh-centro');
      await p.click(`${J} a[href="#/selecao/testes"]`);
      await p.waitForSelector(`${J} h2:has-text("Sala de Testes")`);
      check(await janela(p, 'rh').count() === 1 && await p.locator('.topbar').count() === 0, `${tag} Sala de Testes abre na mesma janela do RH`);
      await conferirJanela(p, 'rh', '10-rh-testes');
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Central de Modelos: ícone da mesa, matriz, curvas e ponte de #/modelos`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="modelos"]');
      const J = 'section[data-janela="modelos"]';
      await p.waitForSelector(`${J} .modelos-etapa`);
      await p.locator(J).getByRole('radio', { name: 'Sobe ou fica igual', exact: true }).click();
      await p.click(`${J} >> text=Confirmar previsão`);
      await p.locator(`${J} #modelos-limiar`).fill('500');
      await acaoVisivel(p, `${J} #modelos-limiar`, 'Central de Modelos: controle do limiar');
      await conferirJanela(p, 'modelos', '10b-modelos-matriz');
      await p.click(`${J} button:has-text("3. KS e AUC")`);
      await p.locator(J).getByRole('radio', { name: 'Uns 80' }).click();
      await p.click(`${J} >> text=Confirmar previsão`);
      check(await p.locator(`${J} svg[role="img"]`).count() === 1, `${tag} Central de Modelos: curva ROC em SVG dentro da janela`);
      await conferirJanela(p, 'modelos', '10c-modelos-roc');
      await p.click(`${J} a:has-text("Voltar ao início")`);
      await janela(p, 'modelos').waitFor({ state: 'detached' });
      await p.click('.os-sessao-fechar');
      await pedir(p, '#/modelos', 'modelos');
      check(await p.locator('.topbar').count() === 0 && await p.evaluate(() => location.hash) === '#/os', `${tag} #/modelos pela ponte abre a janela da Central, sem o site`);
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Observatório: prever, simular e ler o gráfico`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="observatorio"]');
      const J = 'section[data-janela="observatorio"]';
      await p.waitForSelector(`${J} #obs-falsos-positivos`);
      await p.click(`${J} #obs-falsos-positivos >> text=Perto de 50 (5%)`);
      await p.click(`${J} #obs-falsos-positivos button:has-text("Simular")`);
      await p.waitForSelector(`${J} #obs-falsos-positivos .obs-explicacao`);
      check(await p.locator(`${J} #obs-falsos-positivos svg[role="img"] desc`).count() === 1 && await p.locator('.topbar').count() === 0,
        `${tag} Observatório: experimento 1 simulado dentro da janela, com gráfico acessível`);
      await conferirJanela(p, 'observatorio', '10b-observatorio');
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Caderno: o guiado "Fechamento do D3" inteiro, Ctrl+Enter, gráfico e .md`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="caderno"]');
      const J = 'section[data-janela="caderno"]';
      await p.click(`${J} button:has-text("Abrir o guiado: Fechamento do D3")`);
      await p.click(`${J} button:has-text("Executar todas")`);
      await p.waitForSelector(`${J} .caderno-aviso:has-text("Todas as células SQL foram executadas")`, { timeout: 60000 });
      const linhas = await p.locator(`${J} .caderno-resultado table`).evaluateAll((ts) => ts.map((t) => t.querySelectorAll('tbody tr').length));
      const desc = await p.locator(`${J} .caderno-graf-svg desc`).textContent();
      check(JSON.stringify(linhas) === '[8,7,3,6,5]' && desc.startsWith('Gráfico de barras de total_aprovado por categoria. eletronicos: 444.719,24')
        && await p.locator(`${J} .caderno-erro`).count() === 0 && await p.locator('.topbar').count() === 0,
        `${tag} Caderno: o guiado roda inteiro (linhas ${linhas.join(', ')}) com o gráfico de barras acessível`);
      await conferirJanela(p, 'caderno', '10d-caderno');
      // Célula nova: Ctrl+Enter executa nela (o AuroraOS não pega a tecla) e o resultado com 2 colunas oferece o gráfico.
      await p.click(`${J} button:has-text("Célula SQL")`);
      const nova = `${J} li.caderno-celula-codigo[data-celula="c12"]`;
      await digitarSql(p, nova, "SELECT strftime(t.data_compra, '%Y-%m') AS mes, count(*) AS compras FROM cartoes_transacoes t GROUP BY mes ORDER BY mes");
      await p.keyboard.press('Control+Enter');
      await p.locator(`${nova} .caderno-resultado table`).waitFor({ timeout: 30000 });
      await p.click(`${nova} button:has-text("Mostrar o gráfico")`);
      check(await p.locator(`${nova} tbody tr`).count() === 12 && (await p.locator(`${nova} .caderno-graf-svg desc`).textContent()).startsWith('Gráfico de linhas de compras por mes')
        && await focada(p) === 'caderno', `${tag} Caderno: Ctrl+Enter executa a célula nova e o mês vira gráfico de linhas`);
      const [md] = await Promise.all([p.waitForEvent('download'), p.click(`${J} button:has-text("Exportar .md")`)]);
      const texto = fs.readFileSync(await md.path(), 'utf8');
      check(md.suggestedFilename() === 'caderno-fechamento-do-d3.md' && texto.includes('```sql\nSELECT e.categoria') && texto.includes('| categoria | total_aprovado |')
        && texto.includes('| eletronicos | 444719.24 |') && texto.includes('100% sintéticos'), `${tag} Caderno: "Exportar .md" leva as consultas e os resultados em tabela`);
      await p.keyboard.press('Control+F4');
      await pedir(p, '#/caderno', 'caderno');
      check(await p.locator(`${J} select`).inputValue() !== '' && await p.locator(`${J} li.caderno-celula`).count() === 12,
        `${tag} #/caderno pela ponte reabre o Caderno guardado no aparelho (12 células)`);
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Painéis: montar um painel e ler a crítica`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="paineis"]');
      const J = 'section[data-janela="paineis"]';
      await p.waitForSelector(`${J} #paineis-pedido`);
      await p.click(`${J} .paineis-lista button:has-text("2. Movimento mês a mês")`);
      await p.waitForSelector(`${J} #paineis-pedido[data-pedido="mensal"]`);
      for (const nome of ['Soma do valor das transações', 'Mês de 2024', 'Linhas']) await p.locator(J).getByRole('radio', { name: nome, exact: true }).click();
      await p.click(`${J} button:has-text("Entregar o painel")`);
      await p.waitForSelector(`${J} .paineis-critica`);
      check((await p.locator(`${J} .paineis-veredito`).innerText()).includes('O painel responde à pergunta.')
        && await p.locator(`${J} svg[role="img"] desc`).count() >= 3 && await p.locator('.topbar').count() === 0,
        `${tag} Painéis: painel montado na janela, crítica e os dois painéis de contraste com gráficos acessíveis`);
      await conferirJanela(p, 'paineis', '10c-paineis');
      await p.keyboard.press('Control+F4');
    });

    await etapa(`${tag} Relatório do expediente e Meu crachá`, async () => {
      await limparMesa(p);
      await p.click('.os-icone-mesa[data-app="relatorio"]');
      await p.waitForSelector('section[data-janela="relatorio"] h2');
      await conferirJanela(p, 'relatorio', '11-relatorio');
      // Portfólio exportável (E5): baixa o HTML com o nome do crachá, o d1-01 e a consulta digitada no Correio.
      const [portfolio] = await Promise.all([p.waitForEvent('download'), p.click('section[data-janela="relatorio"] button:has-text("Exportar portfólio")')]);
      const html = fs.readFileSync(await portfolio.path(), 'utf8');
      check(/^portfolio-detetive-de-dados-\d{4}-\d{2}-\d{2}\.html$/.test(portfolio.suggestedFilename()) && html.includes('Portfólio de SQL · Alex M.')
        && html.includes('100% sintéticos') && html.includes('Os clientes private') && html.includes('Sua consulta')
        && html.includes('WHERE segmento = &#39;private&#39;') && !/<script|https?:\/\//i.test(html),
        `${tag} Relatório: "Exportar portfólio" baixa o HTML com o nome do crachá, o d1-01 e a consulta digitada`);
      await p.keyboard.press('Control+F4');
      await p.click('.os-icone-mesa[data-app="perfil"]');
      await p.waitForSelector('section[data-janela="perfil"] >> text=Levar o progresso para outro aparelho');
      await conferirJanela(p, 'perfil', '12-cracha');
    });

    await etapa(`${tag} Meu crachá: gerar o código e importar em outro aparelho`, async () => {
      const J = 'section[data-janela="perfil"]';
      await p.click(`${J} button:has-text("Gerar código")`);
      await p.waitForSelector(`${J} #codigo-progresso`);
      const codigo = await p.inputValue(`${J} #codigo-progresso`);
      check(codigo.startsWith('DD1.'), `${tag} código de progresso gerado no crachá (${codigo.length} caracteres)`);
      await conferir(p, '13-cracha-codigo');
      await p.keyboard.press('Control+F4');
      const c2 = await browser.newContext({ viewport: { width: w, height: h } });
      const p2 = await c2.newPage();
      vigiar(p2, `importar ${tema} ${w}×${h}`);
      await p2.goto(BASE + '#/os');
      await entrar(p2, 'Sam');
      await p2.click('.os-sessao-fechar');
      await p2.click('.os-icone-mesa[data-app="perfil"]');
      await p2.fill('section[data-janela="perfil"] #importar-progresso', 'Meu progresso:\n' + codigo + '\n');
      await p2.click('section[data-janela="perfil"] button:has-text("Importar")');
      await p2.waitForSelector('section[data-janela="perfil"] [role="status"]:has-text("Importado")');
      const rec = await p2.evaluate((k) => JSON.parse(localStorage.getItem(k)).records['d1-01'], STORAGE_KEY);
      check(rec?.solved === true, `${tag} outro aparelho: importar o código traz o d1-01 resolvido`);
      await c2.close();
    });
    await ctx.close();

    await etapa(`${tag} Agenda com revisão vencida, Prédio com o andar 3 aberto e Manual`, async () => {
      const c = await novoContexto(browser, { w, h, tema, prog: PROGRESSO_ANDAR3 });
      const q = await c.newPage();
      vigiar(q, `andar 3 ${tema} ${w}×${h}`);
      await q.goto(BASE + '#/os');
      await entrar(q);
      check((await q.locator('.os-selo').textContent()).trim() === 'HOMOLOGAÇÃO', `${tag} D1 e D2 dominados: selo HOMOLOGAÇÃO`);
      await q.click('.os-sessao-fechar');
      await q.click('.os-icone-mesa[data-app="agenda"]');
      await q.waitForSelector('section[data-janela="agenda"] .case h2:has-text("Os clientes private")');
      check(await q.locator('section[data-janela="agenda"] .os-agenda-hoje:has-text("1 revisão")').count() === 1, `${tag} Agenda mostra a revisão vencida no hoje`);
      await conferirJanela(q, 'agenda', '14-agenda-revisao');
      await q.keyboard.press('Control+F4');
      await q.click('.os-icone-mesa[data-app="predio"]');
      const J = 'section[data-janela="predio"]';
      await q.click(`${J} .os-predio-andar:has-text("Câmara de Compensação")`);
      await q.waitForSelector(`${J} button:has-text("Ir para o andar 3")`);
      check(await q.locator(`${J} .os-predio-situacao:has-text("aberto")`).count() === 1, `${tag} Prédio: andar 3 aberto`);
      await conferirJanela(q, 'predio', '15-predio');
      await q.click(`${J} button:has-text("Ir para o andar 3")`);
      await janela(q, 'correio').waitFor();
      await q.waitForSelector('section[data-janela="correio"] .os-correio-pasta.on:has-text("Câmara de Compensação")');
      check(true, `${tag} "Ir para o andar 3" abre o Correio na pasta do andar`);
      await conferirJanela(q, 'correio', '16-correio-andar3');
      await q.keyboard.press('Control+F4');
      await q.keyboard.press('Control+F4');
      await q.click('.os-icone-mesa[data-app="manual"]');
      const M = 'section[data-janela="manual"]';
      await conferirJanela(q, 'manual', '17-manual-indice');
      await q.fill(`${M} input[type="search"]`, 'left join');
      await q.click(`${M} .os-manual-item:has-text("LEFT JOIN, ninguém fica de fora")`);
      await q.waitForSelector(`${M} button:has-text("Voltar ao índice")`);
      await conferirJanela(q, 'manual', '18-manual-left-join');
      await q.click(`${M} button:has-text("Voltar ao índice")`);
      await q.waitForSelector(`${M} input[type="search"]`);
      check(true, `${tag} Manual abre o cartão de LEFT JOIN e volta ao índice`);
      await c.close();
    });

    await etapa(`${tag} promoção: aviso uma vez só, conversa, concluir e recarregar`, async () => {
      const c = await novoContexto(browser, { w, h, tema, prog: PROGRESSO_PROMOCAO });
      const q = await c.newPage();
      vigiar(q, `promoção ${tema} ${w}×${h}`);
      await q.goto(BASE + '#/os');
      await entrar(q);
      await q.waitForSelector('.os-aviso:has-text("Conversa com a gerência")');
      check(await q.locator('.os-aviso').count() === 1, `${tag} aviso da conversa com a gerência aparece (um só)`);
      await conferir(q, '19-promocao-aviso');
      await q.click('.os-aviso button:has-text("Abrir a conversa")');
      const J = 'section[data-janela="promocao"]';
      await q.waitForSelector(`${J} button:has-text("Guardar as perguntas")`);
      check(await q.locator('.os-aviso').count() === 0, `${tag} com a conversa aberta, o aviso some`);
      await acaoVisivel(q, `${J} button:has-text("Guardar as perguntas")`, 'Promoção: "Guardar…"');
      await conferirJanela(q, 'promocao', '20-promocao');
      await q.click(`${J} button:has-text("Guardar as perguntas")`);
      await q.waitForSelector(`${J} >> text=Analista de Dados Júnior`);
      await conferir(q, '21-promocao-concluida');
      check(await q.locator(`${J} >> text=O Portal de Dados abriu`).count() === 1, `${tag} promoção anuncia o Portal de Dados aberto`);
      await q.click(`${J} button:has-text("Abrir o Portal de Dados")`);
      await janela(q, 'portal').locator('.os-portal-camadas').waitFor();
      check(await focada(q) === 'portal', `${tag} "Abrir o Portal de Dados" abre o Portal`);
      await q.keyboard.press('Control+F4');
      await janela(q, 'portal').waitFor({ state: 'detached' });
      await q.keyboard.press('Control+F4');
      await q.waitForTimeout(200);
      check(await q.locator('.os-aviso').count() === 0, `${tag} depois de concluir, o aviso não volta`);
      await q.reload();
      await q.waitForSelector('.os-barra');
      await q.waitForTimeout(500);
      const salvo = await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_KEY);
      check(await q.locator('.os-aviso').count() === 0 && (salvo.promocoesVistas ?? []).includes('promocao-1'), `${tag} recarregar: sem aviso e promocao-1 vista`);
      check(!!salvo.reviews['tec:sql-count'], `${tag} tec:sql-count entrou na revisão`);
      check((await q.locator('.os-selo').textContent()).trim() === 'PRODUÇÃO · LEITURA', `${tag} selo PRODUÇÃO · LEITURA`);
      await q.click('.os-icone-mesa[data-app="perfil"]');
      check((await q.locator('section[data-janela="perfil"] .os-perfil-cargo').textContent()).trim() === 'Analista de Dados Júnior', `${tag} crachá: Analista de Dados Júnior`);
      await c.close();
    });

    await etapa(`${tag} missões: Sessão de hoje → Pipeline, Portal → Ver pedido de acesso pendente → m-01, Correio → m-02, Servidor`, async () => {
      const c = await novoContexto(browser, { w, h, tema, prog: PROGRESSO_MISSOES });
      const q = await c.newPage();
      vigiar(q, `missões ${tema} ${w}×${h}`);
      await q.goto(BASE + '#/os');
      await entrar(q);
      for (const tipo of APPS_DAS_MISSOES) check(await q.locator(`.os-icone-mesa[data-app="${tipo}"]`).count() === 1, `${tag} com as missões abertas, a mesa mostra ${tipo}`);
      const P = 'section[data-janela="pipeline"]';

      // Sessão de hoje: a linha do chamado aberto leva ao Pipeline pela ponte.
      const linha = q.locator('.os-sessao .chamado-aberto a');
      check((await linha.innerText()).includes(MISSOES['m-01'].chamado), `${tag} Sessão de hoje mostra o chamado aberto ${MISSOES['m-01'].chamado}`);
      await linha.click();
      await janela(q, 'pipeline').waitFor();
      await q.waitForSelector(`${P} .os-pipeline-titulo:has-text("${MISSOES['m-01'].chamado}")`);
      check(await q.evaluate(() => location.hash) === '#/os' && await q.locator('.os-sessao').count() === 0 && await janela(q, 'correio').count() === 0,
        `${tag} "Chamado aberto" abre o Pipeline no m-01 (hash em #/os, widget fechado)`);
      await q.keyboard.press('Control+F4');
      await janela(q, 'pipeline').waitFor({ state: 'detached' });

      // Portal: camadas com contagem, ação principal, tabela confidencial pede acesso → Pipeline do m-01.
      await q.click('.os-icone-mesa[data-app="portal"]');
      const PO = 'section[data-janela="portal"]';
      await q.waitForSelector(`${PO} .os-portal-camadas`);
      const contagens = await q.locator(`${PO} .os-portal-camadas li .os-portal-contagem`).allInnerTexts();
      check(contagens.length === 4 && contagens.every((n) => Number(n) >= 1), `${tag} Portal: 4 camadas, cada uma com contagem (${contagens.join(', ')})`);
      await acaoVisivel(q, `${PO} .os-portal-barra button:has-text("Abrir no Servidor")`, 'Portal: "Abrir no Servidor"');
      await conferirJanela(q, 'portal', '22-portal');
      await q.click(`${PO} .os-portal-camada:has-text("Tratada")`);
      const linhaContato = q.locator(`${PO} tr:has(button.os-portal-tabela:text-is("tratada_clientes_contato"))`);
      await linhaContato.locator('button:has-text("Ver pedido de acesso pendente")').click();
      await janela(q, 'pipeline').waitFor();
      await q.waitForSelector(`${P} .os-pipeline-titulo:has-text("${MISSOES['m-01'].chamado}")`);
      check(true, `${tag} Portal: "Ver pedido de acesso pendente" em tratada_clientes_contato abre o Pipeline do m-01`);
      check(JSON.stringify(await estadosDaEsteira(q)) === JSON.stringify(['atual', 'pendente', 'pendente']), `${tag} esteira do m-01: 3 cartões, o 1º atual`);
      await acaoVisivel(q, `${P} button:has-text("Confirmar resposta")`, 'Pipeline: "Confirmar resposta"');
      await conferirJanela(q, 'pipeline', '23-pipeline-m01');
      await jogarMissao(q, P, MISSOES['m-01']);
      check(JSON.stringify(await estadosDaEsteira(q)) === JSON.stringify(['feita', 'feita', 'feita']), `${tag} m-01 resolvida no Pipeline: esteira toda feita`);
      await conferir(q, '24-pipeline-m01-resolvida');
      await q.keyboard.press('Control+F4');
      await janela(q, 'pipeline').waitFor({ state: 'detached' });
      await q.waitForSelector(`${PO} tr:has(button.os-portal-tabela:text-is("tratada_clientes_contato")) >> text=leitura`);
      check(await linhaContato.locator('button:has-text("Ver pedido de acesso pendente")').count() === 0, `${tag} depois do m-01, o Portal mostra leitura em tratada_clientes_contato`);
      await q.click(`${PO} .os-portal-camada:has-text("Chamados das áreas")`);
      await q.waitForSelector(`${PO} .os-portal-chamados`);
      await conferirJanela(q, 'portal', '25-portal-chamados');
      await q.keyboard.press('Control+F4');

      // Correio: pasta "Chamados do Portal" → m-02 → "Abrir no Pipeline →"; etapa SQL, fechar e reabrir, terminar.
      await limparMesa(q);
      await q.click('.os-icone-mesa[data-app="correio"]');
      const CO = 'section[data-janela="correio"]';
      await q.click(`${CO} .os-correio-pasta:has-text("Chamados do Portal")`);
      await q.click(`${CO} .os-correio-item:has-text("${MISSOES['m-02'].chamado}")`);
      await q.waitForSelector(`${CO} .os-correio-chamado button:has-text("Abrir no Pipeline →")`);
      await conferirJanela(q, 'correio', '26-correio-chamado');
      await q.click(`${CO} .os-correio-chamado button:has-text("Abrir no Pipeline →")`);
      await q.waitForSelector(`${P} .os-pipeline-titulo:has-text("${MISSOES['m-02'].chamado}")`);
      check(JSON.stringify(await estadosDaEsteira(q)) === JSON.stringify(['atual', 'pendente', 'pendente']), `${tag} Correio → Pipeline do m-02: 3 cartões, o 1º atual`);
      await acaoVisivel(q, `${P} button:has-text("Entregar resposta")`, 'Pipeline: "Entregar resposta"');
      await conferirJanela(q, 'pipeline', '27-pipeline-m02-sql');
      await entregarSql(q, P, MISSOES['m-02'].etapas[0].consulta_oficial);
      await q.waitForSelector(`${P} >> text=Etapa 1 de 3 certa`, { timeout: 90000 });
      check(JSON.stringify(await estadosDaEsteira(q)) === JSON.stringify(['feita', 'atual', 'pendente']), `${tag} etapa 1 do m-02 certa: cartão 1 feito`);
      await conferir(q, '28-pipeline-m02-etapa1');
      await q.keyboard.press('Control+F4');
      await janela(q, 'pipeline').waitFor({ state: 'detached' });
      await pedir(q, '#/missao/m-02', 'pipeline');
      await q.waitForSelector(`${P} .question.etapa >> text=Etapa 2 de 3`);
      check(JSON.stringify(await estadosDaEsteira(q)) === JSON.stringify(['feita', 'atual', 'pendente']) && await q.locator(`${P} >> text=Você continua de onde parou`).count() === 1,
        `${tag} fechar o Pipeline e reabrir por #/missao/m-02: volta na etapa 2, esteira igual`);
      await jogarMissao(q, P, MISSOES['m-02'], 1);
      check(JSON.stringify(await estadosDaEsteira(q)) === JSON.stringify(['feita', 'feita', 'feita']), `${tag} m-02 resolvida no Pipeline`);
      const salvo = await q.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_KEY);
      check(salvo.records['m-01']?.solved && salvo.records['m-02']?.solved && !salvo.reviews['m-01'] && !salvo.reviews['m-02'],
        `${tag} m-01 e m-02 resolvidas no progresso, fora da revisão`);
      await limparMesa(q);

      // Servidor: faixa com o selo, grupos por camada, consulta numa tabela de camada.
      await q.click('.os-icone-mesa[data-app="servidor"]');
      const SV = 'section[data-janela="servidor"]';
      await q.waitForSelector(`${SV} .os-servidor-faixa`);
      check((await q.locator(`${SV} .os-servidor-selo`).innerText()).trim() === 'PRODUÇÃO · LEITURA', `${tag} Servidor: faixa com o selo PRODUÇÃO · LEITURA`);
      const gruposSv = (await q.locator(`${SV} .os-servidor-grupo h3`).allTextContents()).map((t) => t.trim());
      check(JSON.stringify(gruposSv) === JSON.stringify(['Bruta', 'Tratada', 'Analítica', 'Controle', 'Banco de treinamento']), `${tag} Servidor: tabelas por camada (${gruposSv.join(', ')})`);
      await acaoVisivel(q, `${SV} button:has-text("▶ Executar")`, 'Servidor: "▶ Executar"');
      await digitarSql(q, SV, 'SELECT count(*) AS n FROM controle_cargas');
      await q.keyboard.press('Control+Enter');
      await q.waitForSelector(`${SV} .os-terminal-resultado >> text=1 linha`, { timeout: 90000 });
      check(true, `${tag} Servidor: SELECT count(*) em controle_cargas com Ctrl+Enter dá 1 linha`);
      await conferirJanela(q, 'servidor', '29-servidor');
      await q.keyboard.press('Control+F4');
      // Terminal com as missões abertas: os nomes compridos das tabelas de camada cabem na lista.
      await q.click('.os-icone-mesa[data-app="terminal"]');
      await q.waitForSelector('section[data-janela="terminal"] button.os-terminal-nome:text-is("analitica_clientes_segmento")');
      await conferirJanela(q, 'terminal', '30-terminal-missoes');
      await c.close();
    });
  });

  await etapa('antes da promoção: a mesa não tem Portal, Pipeline nem Servidor; #/missao/m-01 mostra o que falta', async () => {
    const c = await novoContexto(browser, { w: 1280, h: 720, prog: PROGRESSO_ANDAR3 });
    const q = await c.newPage();
    vigiar(q, 'sem missões');
    await q.goto(BASE + '#/os');
    await entrar(q);
    for (const tipo of APPS_DAS_MISSOES) check(await q.locator(`.os-icone-mesa[data-app="${tipo}"]`).count() === 0, `sem missões: a mesa não mostra ${tipo}`);
    check(await q.locator('.os-sessao .chamado-aberto').count() === 0, 'sem missões: a Sessão de hoje não mostra chamado');
    await q.click('.os-sessao-fechar');
    await pedir(q, '#/missao/m-01', 'pipeline');
    await q.waitForSelector('section[data-janela="pipeline"] >> text=Para abrir o Portal de Dados');
    check(await q.locator('section[data-janela="pipeline"] .case').count() === 0, '#/missao/m-01 antes da promoção abre o Pipeline com o que falta, sem a missão');
    await q.keyboard.press('Control+F4');
    await pedir(q, '#/missao/m-99', 'pipeline');
    await q.waitForSelector('section[data-janela="pipeline"] >> text=Missão não encontrada.');
    check(true, '#/missao/m-99 no AuroraOS: "Missão não encontrada."');
    await q.keyboard.press('Control+F4');
    await pedir(q, '#/missoes', 'portal');
    await q.waitForSelector('section[data-janela="portal"] >> text=Para abrir o Portal de Dados');
    check(true, '#/missoes antes da promoção abre o Portal com o que falta');
    await c.close();
  });

  await etapa('d2-14 no Correio mostra as duas etapas', async () => {
    const c = await novoContexto(browser, { w: 1280, h: 720, prog: PROGRESSO_D2 });
    const q = await c.newPage();
    vigiar(q, 'd2-14');
    await q.goto(BASE + '#/os');
    await entrar(q);
    await pedir(q, '#/caso/d2-14', 'correio');
    const J = 'section[data-janela="correio"]';
    await passarCartoes(q, J);
    check((await q.locator(`${J} .question.etapa`).innerText()).startsWith('Etapa 1 de 2'), 'd2-14: o Correio mostra a etapa 1 de 2');
    await digitarSql(q, J, 'SELECT canal, COUNT(*) AS ofertas, ROUND(100.0 * SUM(CASE WHEN aceita THEN 1 ELSE 0 END) / COUNT(*), 1) AS taxa FROM ofertas WHERE campanha_id = 5 GROUP BY canal ORDER BY canal');
    await q.click(`${J} >> text=Entregar resposta`);
    await q.waitForTimeout(300);
    if (await q.locator(`${J} .previsao`).count()) {
      await q.click(`${J} .previsao .chip:text-is("2–10")`);
      await q.click(`${J} .previsao .chip:text-is("Acho que sim")`);
      await q.click(`${J} >> text=Entregar com essa previsão`);
    }
    await q.waitForSelector(`${J} >> text=Etapa 1 de 2 certa`, { timeout: 90000 });
    await q.click(`${J} >> text=Ir para a etapa 2`);
    await q.waitForSelector(`${J} .question.etapa >> text=Etapa 2 de 2`);
    check(await q.locator(`${J} .question.etapa`).count() === 2, 'd2-14: depois da etapa 1, a etapa 2 aparece no Correio');
    await c.close();
  });

  await etapa('um pedaço de janela que não carrega não derruba a mesa', async () => {
    const c = await novoContexto(browser, { w: 1280, h: 720 });
    const q = await c.newPage(); // sem vigiar: o erro de carga é o que se testa aqui
    await q.route('**/terminal-*.js', (r) => r.abort());
    await q.goto(BASE + '#/os');
    await entrar(q);
    await q.click('.os-sessao-fechar');
    await q.click('.os-icone-mesa[data-app="terminal"]');
    await q.waitForSelector('section[data-janela="terminal"] [role="alert"]:has-text("Esta janela teve um problema")');
    await q.keyboard.press('Control+F8'); // à direita: os ícones da mesa ficam à vista
    await q.click('.os-icone-mesa[data-app="correio"]');
    await janela(q, 'correio').locator('.os-correio-pastas').waitFor();
    check(await janela(q, 'terminal').count() === 1, 'Terminal sem o pedaço de código mostra o aviso e o Correio ainda abre ao lado');
    // A rede volta: "Feche e abra de novo" funciona de verdade (a falha não fica guardada no cache do React.lazy).
    await q.unroute('**/terminal-*.js');
    await janela(q, 'correio').locator('button[aria-label="Fechar (Ctrl+F4)"]').click(); // o Correio está por cima
    await janela(q, 'terminal').locator('button[aria-label="Fechar (Ctrl+F4)"]').click();
    await janela(q, 'terminal').waitFor({ state: 'detached' });
    await q.click('.os-icone-mesa[data-app="terminal"]');
    await janela(q, 'terminal').locator('button:has-text("▶ Executar")').waitFor({ timeout: 30000 });
    check(await janela(q, 'terminal').locator('[role="alert"]').count() === 0, 'Terminal fechado e aberto de novo, com a rede de volta, carrega sem o aviso');
    await c.close();
  });

  check(erros.length === 0, `sem erros no console da página ${erros.length ? JSON.stringify(erros) : ''}`);
  await browser.close();
  if (falhas > 0) { console.error(`✗ ${falhas} verificação(ões) do AuroraOS falharam`); process.exit(1); }
})().catch((e) => { console.error('✗', e.message); process.exit(1); });
