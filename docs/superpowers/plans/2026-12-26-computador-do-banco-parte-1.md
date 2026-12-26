# Computador do banco (AuroraOS), Parte 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> Executado por agentes (um por task, em worktrees isoladas sobre o branch `computador-banco`), coordenado numa sessão.
> TDD em cada task: teste primeiro, ver falhar pelo motivo certo, implementar o mínimo, ver passar.

**Goal:** App instalável (Electron, Ubuntu e Windows, sem internet) que abre o AuroraOS: login com crachá, área de
trabalho com janelas que reaproveitam o motor e as telas atuais (Correio, Terminal SQL, Arquivos, Manual, Agenda,
Intranet RH, Prédio, Relatório, Sessão de hoje), carreira calculada com a primeira promoção, exportar/importar
progresso no site e no app, e um workflow do GitHub Actions que testa e gera os pacotes.

**Architecture:** o AuroraOS é outra casca React (`src/os/`) sobre o mesmo conteúdo, motor e progresso. `App.tsx`
escolhe a casca (`escolherCasca`): o Electron (preload expõe `window.detetiveDesktop`) e a rota de teste `#/os`
abrem o AuroraOS, carregado sob demanda; o site e o celular não mudam. Toda regra nova é função pura testada no
Vitest; as janelas embrulham os componentes que já existem (`CaseScreen`, `ReviewScreen`, `PlacementScreen`, telas da
Trilha) e os links `#/…` dessas telas viram pedidos de janela (ponte de rotas). O app Electron mora em `desktop/`
(pacote npm próprio), serve o build do Vite por `app://detetive/` e leva só o DuckDB "eh".

**Tech Stack:** React 19, Vite 8, TS, Vitest (ambiente node, sem DOM), DuckDB-WASM, CodeMirror; Electron 45.8.2,
electron-builder 26.18.0, Playwright 1.63 (`chromium` e `_electron`), `@fontsource/inter` e
`@fontsource/jetbrains-mono` (OFL), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-26-computador-do-banco-design.md` (seções 5, 6 e 8; fotos em
`docs/superpowers/specs/img/auroraos/`). Spike de referência: `docs/superpowers/spikes/2026-12-26-desktop/`
(`main.cjs`, `teste.cjs`, `electron-package.json`, `desktop-release.yml`, `transferencia.ts` e o teste).
Fora desta parte: Portal de Dados, Pipeline, Servidor, Missões (Parte 2), Supabase no app, atualização automática,
assinatura de código.

## Global Constraints
- Celular e site **não mudam** de comportamento: `npm run e2e` (smoke e trilha) continua verde sem editar asserção
  antiga; o modo leve não baixa `.wasm`, não carrega DuckDB, Phaser, editor **nem o pacote do AuroraOS**.
- Texto da tela em pt-BR, com "você" e sem flexão de gênero (cargos: "Estágio em Dados", "Analista de Dados Júnior",
  "Analista de Dados Pleno", "Cientista de Dados Pleno"); comentários neutros ("quem joga"). O teste
  `tests/textosUiGenero.test.ts` passa a varrer também `src/os/` (A5).
- Nenhuma regra de estrelas, domínio, revisão, desbloqueio ou correção é reescrita: as janelas chamam as funções e os
  componentes atuais. Carreira e fase são **calculadas**; o único dado novo no progresso é `promocoesVistas`
  (conjunto de ids, união no merge, ausente = vazio). Sem migração.
- Componentes React não têm teste unitário (Vitest roda em node, sem DOM): toda decisão vai para uma função pura com
  teste; a tela é conferida no e2e com Playwright.
- AuroraOS em `src/os/`, carregado só por `import()` dinâmico a partir de `App.tsx`. Cada janela é
  `src/os/apps/<tipo>.tsx` (export default com `PropsConteudoJanela`) e carrega o próprio CSS com classes
  `os-<tipo>-…`; o casco usa `os-…`. Nada de CSS global novo fora de `src/os/` (só a seção do Perfil no site).
- Dentro do AuroraOS as telas reaproveitadas recebem `light={false}` e o mapa Phaser nunca é importado (o Prédio o
  substitui).
- Electron: `app://detetive/`, `contextIsolation`, `sandbox`, sem `nodeIntegration`, CSP por cabeçalho (spike), links
  só `https:` saem para o navegador do sistema, corretor desligado, permissões negadas (exceto escrever na área de
  transferência), fuses. Preload só expõe `{ plataforma: 'desktop', versao }`. Pacote só com o DuckDB "eh".
- Fontes Inter e JetBrains Mono empacotadas (licença OFL copiada para `public/licencas/`); ligaduras desligadas no
  código (`font-variant-ligatures: none`).
- Sem segredos: o workflow não usa `secrets.*`, não publica release (`--publish never`), não assina.
- Antes do commit: `npx vitest run` (timeout 300 s) e `npm run typecheck`; tasks com e2e também `npm run build &&
  npm run e2e`. Commits em português com as linhas de coautoria da sessão; sem push (o coordenador integra a onda
  inteira, empurra e confere o CI).
- Se a worktree não tiver `node_modules`, `ln -s /home/user/jogo-phaser/node_modules node_modules` (nunca em commit).
  `desktop/node_modules` é instalado com `npm ci --prefix desktop` (ignorado pelo git).

## Review Focus
Cinco situações que podem morder quem joga e que o desenho não detalha; cada uma tem teste na task dona:
1. **Links das telas reaproveitadas dentro do AuroraOS** — "Próximo caso →", "← Voltar ao início", item da Sessão de
   hoje clicado duas vezes (o hash não muda na segunda), Voltar do navegador. Esperado: sempre abre ou foca a janela
   certa e nunca troca o AuroraOS pelo site. Testes: A5 (`pedidoDaRota`), B1 (e2e "mesmo item duas vezes" e "#/perfil
   não mostra o site"), C1 (e2e "Próximo caso" no Correio).
2. **Atalhos do AuroraOS × editor e campos de texto** — Ctrl+Enter, Ctrl+Shift+Enter, Ctrl+A, Ctrl+Shift+setas e Tab
   dentro do CodeMirror ou de um `<textarea>` continuam do editor. Esperado: só as teclas do AuroraOS (família
   Ctrl+F*, F6) agem nas janelas. Testes: A5 (`acaoDoAtalho` devolve null), C1 (e2e Ctrl+Enter no Terminal roda a
   consulta e a janela fica onde estava).
3. **Importar progresso de verdade** — código colado de uma mensagem (texto em volta, quebras de linha, espaços),
   `.json` com BOM, arquivo de outra coisa, progresso mais antigo que o do aparelho, importar com um caso aberto, e o
   botão "Copiar código" dentro do Electron (permissão de área de transferência). Esperado: lê ou explica em
   português; nada se perde; estrela e revisão nunca regridem. Testes: A1 (permissão), A2 (unidade e e2e no site),
   C1 (cópia no app empacotado).
4. **Tela de computador real** — 1280×720 com a barra de tarefas, 1920×1080, redimensionar a janela do app, janela
   encaixada em meia tela (640 px). Esperado: a ação principal de cada janela fica visível sem rolar a página, o
   encaixe acompanha o tamanho (frações, não px guardados), o resultado do Terminal rola na horizontal com a 1ª coluna
   fixa. Testes: B1 (e2e redimensionar), C1 (e2e da ação principal de cada janela em 1280×720 e do Correio encaixado).
5. **Primeira abertura e dados locais estranhos** — o app instalado começa vazio (o progresso do site é de outra
   origem), perfil corrompido ou com tema desconhecido, pedaço de código de uma janela que não carrega. Esperado:
   aparece o login com o convite ao nivelamento, nunca tela branca; uma janela com erro mostra aviso e o resto da mesa
   segue. Testes: A5 (`lerPerfil`), B1 (e2e perfil com lixo), C1 (e2e com o pedaço do Terminal bloqueado).

---

## Onda A (A1 a A5 em paralelo; nenhuma depende de outra)

### Task A1: app Electron, empacotamento e CI
**Files:** Create `desktop/package.json`, `desktop/package-lock.json`, `desktop/main.cjs`, `desktop/preload.cjs`,
`desktop/seguranca.cjs`, `desktop/teste-fumaca.cjs`, `scripts/desktop.sh`, `.github/workflows/desktop.yml`,
`tests/desktop.test.ts`. Modify `.gitignore` (+ `desktop/web/`, `desktop/release/`, `desktop/shots/`,
`desktop/perfil-teste/`), `package.json` (só `scripts`).

**Interfaces:**
- Produces: `window.detetiveDesktop = { plataforma: 'desktop', versao: string }` (congelado, via
  `contextBridge.exposeInMainWorld('detetiveDesktop', …)`; `versao` vem de `--detetive-versao=<app.getVersion()>` em
  `webPreferences.additionalArguments`, lido de `process.argv` no preload — preload com sandbox não lê arquivos).
- `desktop/seguranca.cjs` (CommonJS, sem `require('electron')`, testável no Vitest com `createRequire`):
  `CSP: string`, `MIME: Record<string, string>`, `caminhoSeguro(dist: string, url: string, host: string): string | null`,
  `linkExternoPermitido(url: string): boolean`, `permissaoPermitida(permissao: string): boolean`.
- Scripts: `npm run desktop` = `bash scripts/desktop.sh` (padrão `--linux AppImage deb`; aceita `--win nsis zip`):
  `npm run build` → `rm -rf desktop/web && cp -r dist desktop/web` → `rm -f desktop/web/assets/duckdb-mvp-*.wasm` →
  `npm ci --prefix desktop` se faltar → `npx electron-builder "$@" --x64 --publish never` em `desktop/`.
  `npm run desktop:fumaca` = `cd desktop && xvfb-run -a node teste-fumaca.cjs` (`EXE` padrão
  `release/linux-unpacked/detetive-de-dados`).
- `desktop/package.json`: o do spike com `devDependencies` fixas `electron: "45.8.2"`, `electron-builder: "26.18.0"`,
  `playwright: "1.63.0"`; `build.files` = `main.cjs`, `preload.cjs`, `seguranca.cjs`, `web/**`, `package.json`;
  `linux.target` `["AppImage", "deb"]`, `win.target` `["nsis", "zip"]`, `publish: null`,
  `electronFuses: { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableCookieEncryption: true,
  enableEmbeddedAsarIntegrityValidation: true, onlyLoadAppFromAsar: true, enableNodeCliInspectArguments: true }`
  (o último fica ligado: o Playwright `_electron` precisa dele; ver Riscos).

- [ ] **Step 1: testes que falham** em `tests/desktop.test.ts` (`describe('app desktop')`):
  - `'CSP do app: só self, wasm-unsafe-eval e nenhuma origem de rede'` — contém `script-src 'self' 'wasm-unsafe-eval'`,
    `connect-src 'self' blob: data:`, `object-src 'none'`; `expect(CSP).not.toMatch(/https?:/)`.
  - `'caminhoSeguro serve index.html na raiz e arquivos de web/'` — `app://detetive/` → `<dist>/index.html`;
    `app://detetive/assets/a.js?v=1#x` → `<dist>/assets/a.js`.
  - `'caminhoSeguro recusa outro host, ../ codificado e caminho absoluto'` — `app://outro/x`,
    `app://detetive/%2e%2e/%2e%2e/etc/passwd`, `app://detetive/..%2f..%2fetc` → `null`.
  - `'só links https saem do app'` — `https://duckdb.org` true; `http://x`, `file:///etc`, `javascript:alert(1)` false.
  - `'só a permissão de escrever na área de transferência é aceita'` — `clipboard-sanitized-write` true; `media`,
    `notifications`, `geolocation`, `clipboard-read` false.
  - `'package.json do desktop: versões do spike, alvos, fuses e sem publicar'` — lê `desktop/package.json` e confere os
    valores do bloco Interfaces.
  - `'workflow do desktop: push em computador-banco e manual, sem publicar e sem segredos'` — `parse` (pacote `yaml`)
    de `.github/workflows/desktop.yml`: `on.push.branches` = `['computador-banco']`, `on.workflow_dispatch` presente,
    `permissions.contents` = `'read'`, matriz com `ubuntu-latest` e `windows-latest`, texto sem `secrets.` e sem
    `--publish always`, usa `actions/upload-artifact`.
- [ ] **Step 2:** `npx vitest run tests/desktop.test.ts` — FAIL (arquivos não existem).
- [ ] **Step 3: implementar.** `main.cjs` = spike + `preload`, `additionalArguments`, `minWidth: 1024, minHeight: 640`,
  `win.maximize()` antes de mostrar, `app.requestSingleInstanceLock()` (segunda instância foca a primeira),
  `setPermissionRequestHandler((_wc, perm, cb) => cb(permissaoPermitida(perm)))` e também
  `setPermissionCheckHandler`, sem a origem do Supabase na CSP. Workflow: matriz `{ os: ubuntu-latest, alvo:
  '--linux AppImage deb', exe: 'release/linux-unpacked/detetive-de-dados' }` e `{ os: windows-latest, alvo: '--win nsis
  zip', exe: 'release/win-unpacked/Detetive de Dados.exe' }`; passos: checkout v4, setup-node v4 (22, cache npm com os
  dois lockfiles), `npm ci`, `npm test` só no Linux, `bash scripts/desktop.sh ${{ matrix.alvo }}` (shell bash),
  no Linux `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0` e `xvfb-run -a node teste-fumaca.cjs`, no
  Windows `node teste-fumaca.cjs`, ambos com `EXE`; `upload-artifact` de `desktop/release/*.{AppImage,deb,exe,zip}`
  (`detetive-linux`/`detetive-windows`) e de `desktop/shots/` com `if: always()`; env `CSC_IDENTITY_AUTO_DISCOVERY:
  false`.
- [ ] **Step 4: fumaça do app empacotado** (`teste-fumaca.cjs`, a partir do `teste.cjs` do spike; `EXE` obrigatório;
  perfil temporário novo a cada execução; `--no-sandbox` só com `DETETIVE_SEM_SANDBOX=1`, para este contêiner que
  roda como root). Asserções: origem `app://detetive/`; `isSecureContext` e sem `require`/`process`;
  `window.detetiveDesktop` igual a `{ plataforma: 'desktop', versao: <app.getVersion()> }`; cabeçalho CSP presente
  (`fetch(location.href)` → `content-security-policy`); `#/caso/d1-01` resolvido com a consulta digitada (fluxo do
  site, a C1 troca pelo AuroraOS); só `duckdb-eh*.wasm` baixado; nenhum recurso fora de `app:`/`blob:`/`data:`;
  `window.open('https://example.com')` chama `shell.openExternal` (troque por espião com `app.evaluate`) e não abre
  janela; segunda abertura com o mesmo perfil mantém `d1-01` resolvido; sem erro no console. Screenshots em
  `desktop/shots/`.
- [ ] **Step 5: verificar.** `npx vitest run tests/desktop.test.ts` PASS; `npm run desktop` gera
  `release/*.AppImage`, `release/*.deb` e `release/linux-unpacked/`; `npm run desktop:fumaca` imprime todos os ✓;
  `npx @electron/fuses read --app desktop/release/linux-unpacked/detetive-de-dados` mostra RunAsNode desligado (se o
  electron-builder 26 ignorar `electronFuses`, troque por `afterPack` com `@electron/fuses` `flipFuses` e mantenha o
  teste).
- [ ] **Step 6: commit** `git add desktop/ scripts/desktop.sh .github/ .gitignore package.json tests/desktop.test.ts`
  — "Versão instalada: app Electron endurecido, pacotes Linux/Windows e workflow do desktop".

### Task A2: exportar e importar progresso (site)
**Files:** Create `src/progress/transferencia.ts`, `src/ui/TransferenciaProgresso.tsx`, `tests/transferencia.test.ts`.
Modify `src/ui/exportCsv.ts`, `tests/exportCsv.test.ts`, `src/ui/ProfileScreen.tsx`, `src/ui/styles.css` (só a seção
nova), `tests/e2e/smoke.cjs`.

**Interfaces:**
- Produces (`transferencia.ts`, do spike, mesmos nomes): `FORMATO = 'detetive-progresso'`, `VERSAO = 1`,
  `envelope`, `arquivoDeProgresso(p, now?): string`, `nomeDoArquivo(now?): string`
  (`detetive-progresso-AAAA-MM-DD.json`), `codigoDeProgresso(p, now?, { semEventos? }): Promise<string>` (`DD1.…`),
  `lerProgresso(texto: string, now?): Promise<Progress>`, `importarProgresso(local, texto, now?): Promise<Progress>`;
  novos: `interface ResumoImportacao { casos: number; revisoes: number; eventos: number; historias: number }`,
  `resumoDaImportacao(antes: Progress, depois: Progress): ResumoImportacao`, `textoDoResumo(r): string`,
  `LIMITE_TEXTO = 20 * 1024 * 1024`.
- `exportCsv.ts`: `baixarTexto(conteudo: string, nome: string, tipo: string, deps?: DownloadDeps): boolean`;
  `downloadCsv` passa a chamá-la (com o BOM, como hoje).
- `TransferenciaProgresso.tsx`: `export function TransferenciaProgresso(): JSX.Element` (usa `useProgress().replace`);
  botões "Baixar arquivo (.json)", "Gerar código", "Copiar código"; código visível em `<textarea id="codigo-progresso"
  readOnly>`; importação por `<textarea id="importar-progresso">` (rótulo "Cole o código ou o conteúdo do arquivo") ou
  `<input type="file" accept=".json,application/json">`, botão "Importar"; resultado em `role="status"`, erro em
  `role="alert"`. Consumida pelo Perfil do site e pela janela Perfil do AuroraOS (B5).
- `ProfileScreen.tsx`: nova seção "Levar o progresso para outro aparelho" depois de Sincronização, e
  `export function Evolucao()` (hoje interna; a B5 reaproveita).

- [ ] **Step 1: testes que falham** — copie os 4 testes do spike para `tests/transferencia.test.ts` (import de
  `../src/progress/transferencia`) e acrescente:
  - `'código colado no meio de uma mensagem, com quebras de linha e espaços, é lido'` — `'Meu progresso:\n' +
    cod.slice(0, 30) + '\n ' + cod.slice(30) + '  \n'` volta ao mesmo progresso.
  - `'arquivo .json com BOM é lido'` — `'\uFEFF' + arquivoDeProgresso(p)`.
  - `'texto acima do limite é recusado com mensagem em português'` — `rejects.toThrow(/grande demais/)`.
  - `'importar progresso mais antigo não tira estrela nem revisão'` — local com `d1-01` resolvido 0 dica e revisão no
    passo 2; importado com `d1-01` resolvido 2 dicas e passo 0, `updatedAt` mais antigo → `stars` e `step` do local.
  - `'resumo da importação conta só o que é novo'` — `{ casos: 1, revisoes: 1, eventos: 20, historias: 0 }`;
    `textoDoResumo` → `'Importado: 1 caso, 1 revisão e 20 registros novos.'`; tudo zero →
    `'Nada novo: este progresso já estava neste aparelho.'`.
  - Em `tests/exportCsv.test.ts`: `'baixarTexto usa o tipo e o nome dados e devolve false se o navegador recusar'`.
- [ ] **Step 2:** `npx vitest run tests/transferencia.test.ts tests/exportCsv.test.ts` — FAIL.
- [ ] **Step 3: implementar** `transferencia.ts` a partir do spike: tira `\uFEFF`; com `DD1.` em qualquer posição,
  pega do prefixo até o fim e apaga todo espaço em branco; texto acima de `LIMITE_TEXTO` →
  `'Este texto é grande demais para ser um progresso do Detetive de Dados.'`. A tela: gerar o código só no clique
  (CompressionStream é nativo: funciona no modo leve, sem `.wasm`).
- [ ] **Step 4:** testes PASS; `npm run typecheck`.
- [ ] **Step 5: e2e** em `tests/e2e/smoke.cjs` (computador e celular, modo leve): resolver `d1-01` (já acontece) → Perfil →
  "Gerar código" → ler `#codigo-progresso` → contexto novo sem progresso → colar em `#importar-progresso` → "Importar"
  → `role=status` com "Importado:" e `localStorage['detetive.progress.v1'].records['d1-01'].solved`; e o mesmo pelo
  arquivo (`waitForEvent('download')` + `setInputFiles`). No celular, conferir que nenhum `.wasm` foi baixado.
- [ ] **Step 6:** `npm run build && npm run e2e` verde; commit — "Perfil: exportar e importar progresso por arquivo ou
  código DD1.".

### Task A3: carreira calculada e promoções vistas
**Files:** Create `src/progress/carreira.ts`, `tests/carreira.test.ts`. Modify `src/progress/model.ts` (só o tipo
`Progress`), `src/progress/store.ts`, `src/progress/sync.ts`, `tests/sync.test.ts`, `tests/progress.test.ts`.

**Interfaces:**
- `model.ts`: `Progress.promocoesVistas?: string[]` (ausente = nenhuma).
- `store.ts`: `loadLocal` mantém `promocoesVistas` quando é lista de textos (senão omite).
- `sync.ts`: `mergeProgress` junta por união ordenada e **omite** o campo quando os dois lados não têm;
  `toRows` grava `{ item_id: 'promocoes', data: string[], updated_at: UPDATED_AT_MIGRACAO }` se houver;
  `fromRows` lê `'promocoes'`.
- Produces (`carreira.ts`):
  ```ts
  export type Fase = 1 | 2 | 3 | 4 | 5 | 6;
  export interface DefFase { fase: Fase; cargo: string; selo: string; abreComDistrito: number | null }
  export const FASES: readonly DefFase[]; // ver valores abaixo
  export type IdPromocao = 'promocao-1' | 'promocao-2';
  export const PROMOCOES: readonly { id: IdPromocao; aoChegarNaFase: Fase }[]; // [{promocao-1, 3}, {promocao-2, 5}]
  export function faseDaCarreira(p: Progress, cases: Case[]): Fase;
  export function promocaoPendente(p: Progress, cases: Case[]): IdPromocao | null;
  export interface EstadoCarreira { fase: Fase; cargo: string; selo: string; promocaoPendente: IdPromocao | null; proxima: ComoAbrir | null }
  export function estadoDaCarreira(p: Progress, cases: Case[]): EstadoCarreira;
  export function concluirPromocao(p: Progress, id: IdPromocao, cartoesTecnicos: string[], now: Date): Progress;
  ```
  `FASES`: 1 `Estágio em Dados`/`TREINAMENTO`/null; 2 `Estágio em Dados`/`HOMOLOGAÇÃO`/3; 3 `Analista de Dados
  Júnior`/`PORTAL DE DADOS`/4; 4 `Analista de Dados Júnior`/`PORTAL DE DADOS`/6; 5 `Analista de Dados Pleno`/`PRODUÇÃO
  SOMENTE LEITURA`/10; 6 `Cientista de Dados Pleno`/`PRODUÇÃO SOMENTE LEITURA`/12. A fase é a maior em que
  `isDistrictUnlocked(abreComDistrito)` vale para ela **e para todas as anteriores** (para no primeiro falso).
  `proxima` = `comoAbrirDistrito` do distrito da fase seguinte (null na 6). `concluirPromocao` acrescenta o id a
  `promocoesVistas` (sem repetir) e põe na revisão (`registrarCartaoTecnico(…, false, now)`) só os cartões que ainda
  **não** têm item de revisão; chamada duas vezes = mesmo progresso.

- [ ] **Step 1: testes que falham** (`tests/carreira.test.ts`; progresso montado com `withPlacement` dos conceitos de
  `casesOfDistrict(n)` e `records[<chefe>].solved`):
  - `'sem progresso: fase 1, Estágio em Dados, TREINAMENTO, sem promoção'`.
  - `'D2 dominado e d2-18 resolvido: fase 2, HOMOLOGAÇÃO'`; `'D2 dominado sem o chefe: continua na fase 1'`.
  - `'D3 dominado e d3-18 resolvido: fase 3, Analista de Dados Júnior, promoção promocao-1 pendente'`.
  - `'a fase não pula: D3 dominado sem a fase 2 completa fica na fase 1'` (conceitos do D3 dominados e `d3-18`
    resolvido, mas sem `d2-18`).
  - `'promoção vista não volta; concluir duas vezes dá o mesmo progresso'` (`toEqual`).
  - `'concluirPromocao põe só os cartões novos na revisão e não mexe nos que já estão'` (`tec:sql-count` já no passo
    2 fica no passo 2).
  - `'proxima diz o que falta para a fase seguinte'` (fase 1 → `distrito: 3`).
  - Em `tests/sync.test.ts`: `'promoções vistas se juntam por união no merge e nas linhas da nuvem'` e
    `'mergeProgress sem promoções vistas não cria o campo'` (`expect('promocoesVistas' in m).toBe(false)`).
  - Em `tests/progress.test.ts`: `'loadLocal mantém promocoesVistas e descarta valor que não é lista de textos'`.
- [ ] **Step 2:** `npx vitest run tests/carreira.test.ts tests/sync.test.ts tests/progress.test.ts` — FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npx vitest run` inteiro PASS (nenhum teste antigo editado além dos acréscimos); typecheck.
- [ ] **Step 5:** commit — "Carreira calculada do progresso e promoções vistas (união no merge)".

### Task A4: extrações do site sem mudar comportamento e escolha da casca
**Files:** Create `src/ui/SessaoDeHoje.tsx`, `src/app/TelasSelecao.tsx`, `src/app/casca.ts`, `tests/casca.test.ts`.
Modify `src/ui/Home.tsx`, `src/app/App.tsx`, `src/app/router.ts`, `src/env.d.ts`, `tests/router.test.ts`.

**Interfaces:**
- `SessaoDeHoje.tsx` (código movido de `Home.tsx`, mesma marcação e classes):
  `export function SessaoDeHoje({ light, progress, cases }: { light: boolean; progress: Progress; cases: Case[] })`
  (era `TodayPanel`, com boas-vindas), `export function ResumoDaSessao({ s, progress, today, cases }: { s:
  TodaySession; progress: Progress; today: string; cases: Case[] })` (era `SessionResumo`),
  `export function textoDoItem(i: SessionItem): { titulo: string; href: string }`. `Home` importa e usa.
- `TelasSelecao.tsx`: `export function TelasSelecao({ route, light }: { route: Route; light: boolean }): JSX.Element |
  null` — o bloco das rotas `selecao*` de `App.tsx` (lazy + Suspense, mesmos textos de carregamento); `App.tsx` o usa.
- `router.ts`: `export const ehRotaDeSelecao = (r: Route): boolean` (nome começa com `selecao`).
- `casca.ts`:
  ```ts
  export type Casca = 'os' | 'site';
  export const CHAVE_CASCA = 'detetive.casca';
  export function rodandoNoDesktop(w?: { detetiveDesktop?: { plataforma?: string } }): boolean;
  export function escolherCasca(e: { desktop: boolean; hash: string; sessao?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }): Casca;
  ```
  Regras: `desktop` → `'os'`; hash `#/site` → apaga a marca, `'site'`; hash que começa com `#/os` → grava
  `CHAVE_CASCA = 'os'` na sessão, `'os'`; marca `'os'` na sessão → `'os'`; senão `'site'`. Sessão que lança erro =
  sem sessão.
- `env.d.ts`: `interface Window { detetiveDesktop?: { readonly plataforma: 'desktop'; readonly versao: string } }`.

- [ ] **Step 1: testes que falham** — `tests/casca.test.ts`: `'no desktop sempre o AuroraOS, qualquer hash'`, `'#/os abre
  o AuroraOS e marca a sessão; depois #/caso/d1-01 continua no AuroraOS'`, `'#/site volta ao site e apaga a marca'`,
  `'sem desktop e sem marca: site, também em #/ e #/perfil'`, `'sessão indisponível não quebra'`,
  `'rodandoNoDesktop só com plataforma desktop'`. `tests/router.test.ts`: `'ehRotaDeSelecao: todas as rotas selecao* e
  nenhuma outra'`.
- [ ] **Step 2:** `npx vitest run tests/casca.test.ts tests/router.test.ts` — FAIL.
- [ ] **Step 3:** implementar e mover o código (sem mudar texto, classe ou ordem; `App.tsx` ainda não usa a casca, a B1
  liga).
- [ ] **Step 4:** testes PASS; `npm run typecheck && npm run build && npm run e2e` verde sem editar o e2e (prova de que o
  site não mudou).
- [ ] **Step 5:** commit — "Extrai Sessão de hoje e telas da Trilha; escolha da casca (site ou AuroraOS)".

### Task A5: núcleo do AuroraOS (lógica pura)
**Files:** Create `src/os/janelas/tipos.ts`, `src/os/janelas/gerenciador.ts`, `src/os/janelas/atalhos.ts`,
`src/os/apps.ts`, `src/os/ponteDeRotas.ts`, `src/os/temas.ts`, `src/os/perfil.ts`, `src/os/expediente.ts`;
`tests/os/janelas.test.ts`, `tests/os/atalhos.test.ts`, `tests/os/ponte.test.ts`, `tests/os/temas.test.ts`,
`tests/os/perfil.test.ts`, `tests/os/expediente.test.ts`. Modify `tests/textosUiGenero.test.ts` (varre `src/ui` e
`src/os`).

**Interfaces (contrato com todas as tasks B):**
```ts
// janelas/tipos.ts
export const TIPOS_JANELA = ['correio', 'terminal', 'arquivos', 'manual', 'agenda', 'rh', 'predio', 'relatorio', 'perfil', 'nivelamento', 'promocao'] as const;
export type TipoJanela = (typeof TIPOS_JANELA)[number];
export type Encaixe = 'max' | 'esquerda' | 'direita';
export interface ParamsJanela { caso?: string; andar?: number; item?: string; distrito?: number; conceito?: string; tabela?: string; rota?: Route }
export interface Janela { tipo: TipoJanela; encaixe: Encaixe; minimizada: boolean; params: ParamsJanela }
export interface EstadoJanelas { janelas: Janela[]; focada: TipoJanela | null } // janelas na ordem de empilhamento: última = topo
export type AcaoJanela =
  | { tipo: 'abrir'; janela: TipoJanela; params?: ParamsJanela }
  | { tipo: 'focar' | 'fechar' | 'minimizar'; janela: TipoJanela }
  | { tipo: 'encaixar'; janela: TipoJanela; encaixe: Encaixe }
  | { tipo: 'alternar' } | { tipo: 'fecharFocada' } | { tipo: 'encaixarFocada'; encaixe: Encaixe };
export interface PropsConteudoJanela {
  params: ParamsJanela;                                         // {} quando não há
  abrir: (janela: TipoJanela, params?: ParamsJanela) => void;   // abre ou foca outra janela (ou a própria com novos params)
  fechar: () => void;
  ativa: boolean;
}
// janelas/gerenciador.ts
export const ESTADO_INICIAL: EstadoJanelas;
export function reduzirJanelas(e: EstadoJanelas, a: AcaoJanela): EstadoJanelas;
// janelas/atalhos.ts
export interface Tecla { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }
export type AcaoAtalho = AcaoJanela | { tipo: 'focarBarra' };
export function acaoDoAtalho(t: Tecla): AcaoAtalho | null;
export const ATALHOS: readonly { teclas: string; descricao: string }[];
export function proximoFoco(indice: number, total: number, voltar: boolean): number; // Tab preso na janela ativa
// apps.ts
export interface DefApp { titulo: string; icone: string; naMesa: boolean; encaixe: Encaixe }
export const APPS: Record<TipoJanela, DefApp>;
// ponteDeRotas.ts
export const HASH_DO_OS = '#/os';
export function pedidoDaRota(r: Route): { janela: TipoJanela; params: ParamsJanela } | null;
// temas.ts
export type Tema = 'corporativo' | 'retro';
export interface Paleta { bg: string; panel: string; panel2: string; text: string; muted: string; accent: string; ok: string; bad: string; line: string;
  link: string; textoDestaque: string; mesa: string; barra: string; textoBarra: string; titulo: string; textoTitulo: string; selo: string; textoSelo: string }
export const TEMAS: Record<Tema, Paleta>;
export function contraste(a: string, b: string): number;                 // WCAG 2.x, cores #rrggbb
export function variaveisDoTema(t: Tema): Record<string, string>;        // --bg … --line (sobrescrevem as do styles.css) e --os-link, --os-texto-destaque, --os-mesa, --os-barra, --os-texto-barra, --os-titulo, --os-texto-titulo, --os-selo, --os-texto-selo
export interface CorFixa { arquivo: string; seletor: string; propriedade: string; cor: string; corporativo: string; retro: string }
export const CORES_FIXAS: readonly CorFixa[];                           // inventário das cores fixas de src/ui/**/*.css
export function cssDasCoresFixas(t: Tema): string;                       // regras '.os[data-tema="<t>"] <seletor> { <propriedade>: <cor> }'
// perfil.ts
export const CHAVE_PERFIL = 'detetive.os.perfil';
export const EVENTO_PERFIL = 'detetive-os-perfil';
export interface PerfilLocal { nome: string; tema: Tema; criadoEm: string }
export function lerPerfil(kv: Pick<Storage, 'getItem'>): PerfilLocal | null;
export function salvarPerfil(kv: Pick<Storage, 'setItem'>, p: PerfilLocal): void;
export function validarNome(nome: string): string | null;
export function novoPerfil(nome: string, now: Date): PerfilLocal;
// expediente.ts
export interface Expediente { feitos: number; total: number; minutos: number; fracao: number; texto: string }
export function expedienteDeHoje(s: Pick<TodaySession, 'itens'>, p: Progress, now: Date): Expediente;
```
Valores: `APPS` títulos `Correio interno`, `Terminal SQL`, `Arquivos`, `Manual do Analista`, `Agenda`, `Intranet RH`,
`Prédio Aurora`, `Relatório do expediente`, `Meu crachá`, `Nivelamento`, `Conversa com a gerência`; `naMesa` falso só
em `nivelamento` e `promocao`; encaixe padrão `max`. Atalhos: Ctrl+F6 alternar, Ctrl+F4 fechar a focada, Ctrl+F7
encaixar à esquerda, Ctrl+F8 à direita, Ctrl+F10 maximizar, F6 (sem modificador) ir para a barra de tarefas.
Ponte: `caso` → correio `{ caso }`; `revisao` → agenda `{ item }`; `nivelamento` → nivelamento `{ distrito: d ?? 1 }`;
`perfil` → perfil; `selecao*` → rh `{ rota }`; `inicio` → null. Expediente: `minutos` = soma de `segundos` dos eventos
de resposta (`isAnswerEvent`) do dia local de `now`, dividida por 60, para baixo; `texto` =
`'Expediente: 2 de 5 itens · 11 min'`; sem itens → `'Expediente livre: nenhum item para hoje'` e `fracao` 1.

- [ ] **Step 1: testes que falham:**
  - `janelas.test.ts`: `'abrir põe a janela no topo, focada, com o encaixe do app'`; `'abrir uma janela já aberta não
    duplica: foca, desminimiza e troca os params'`; `'fechar foca a de baixo que não está minimizada'`; `'minimizar a
    focada passa o foco; focar uma minimizada a restaura'`; `'alternar com 3 janelas percorre todas e volta à primeira
    em 3 passos'` (a do topo vai para baixo da pilha); `'encaixar à esquerda e à direita e maximizar de volta'`;
    `'ações sobre janela fechada devolvem o mesmo estado'` (`toBe`); `'focada é null com tudo fechado ou minimizado'`.
  - `atalhos.test.ts`: os 6 atalhos acima; `'teclas do editor e dos campos não são do AuroraOS'` — `null` para
    Ctrl+Enter, Ctrl+Shift+Enter, Tab, Shift+Tab, Ctrl+A, Ctrl+Shift+ArrowLeft, Alt+ArrowLeft, Escape, F6 com Ctrl+Shift,
    F4 sem Ctrl; `'proximoFoco dá a volta nas duas direções'` (`proximoFoco(4, 5, false)` = 0, `proximoFoco(0, 5, true)` =
    4).
  - `ponte.test.ts`: `'cada rota do jogo vira a janela certa'` (tabela acima, incluindo `#/selecao/treino/logica/sessao`
    → rh com a rota inteira e `#/revisao/tec:sql-count` → agenda `{ item: 'tec:sql-count' }`); `'#/ não abre janela'`.
  - `temas.test.ts`: `'contraste: preto no branco 21, cor igual 1'`; `'pares de texto com contraste ≥ 4,5 nos dois
    temas'` (text/panel, text/panel2, text/bg, muted/panel, link/panel, textoDestaque/accent, ok/panel, bad/panel,
    textoBarra/barra, textoTitulo/titulo, textoSelo/selo); `'CORES_FIXAS é exatamente o inventário das cores fixas de
    src/ui'` — o teste lê `src/ui/**/*.css` com `fs`, extrai `(arquivo, seletor, propriedade, cor)` de toda declaração
    com `#rgb`/`#rrggbb` e compara com o inventário (cor nova no site falha aqui até ganhar a substituta);
    `'cssDasCoresFixas gera uma regra por cor fixa, com o prefixo do tema'`.
  - `perfil.test.ts`: `'JSON quebrado ou sem nome dá null'`; `'tema desconhecido volta ao Corporativo'`; `'validarNome'`
    — `'  '` → `'Escreva o nome que vai no crachá.'`, 41 letras → `'Use até 40 caracteres.'`, `' Alex M. '` → null;
    `'novoPerfil apara o nome e começa no Corporativo'`; `'salvar e ler devolve o mesmo perfil'`.
  - `expediente.test.ts`: `'conta itens feitos e minutos de hoje, sem eventos de ontem nem reflexões'` (texto exato);
    `'sem itens: expediente livre'`.
  - `textosUiGenero.test.ts`: o caso `'nenhum .tsx ou .ts de src/ui'` passa a varrer `['src/ui', 'src/os']`.
- [ ] **Step 2:** `npx vitest run tests/os` — FAIL.
- [ ] **Step 3:** implementar. Corporativo: janelas claras como nas fotos 03–13 (painel branco, texto escuro, barra e
  títulos azul-petróleo); Retrô: fundo preto, texto verde/âmbar. As substitutas de `CORES_FIXAS` no Corporativo
  mantêm o sentido (fundo de código escuro continua escuro com texto claro, por exemplo `pre.code`).
- [ ] **Step 4:** `npx vitest run` PASS; typecheck.
- [ ] **Step 5:** commit — "AuroraOS: gerenciador de janelas, atalhos, temas, perfil local e expediente".

## Onda B (depois de A1–A5 integradas; B1 a B6 em paralelo)
Cada janela B2–B6 cria `src/os/apps/<tipo>.tsx` com `export default function (props: PropsConteudoJanela)` e não
edita arquivo de outra task. A verificação visual delas fica no e2e da C1; antes do commit: os testes da task,
`npx vitest run`, `npm run typecheck`, `npm run build`. Use as variáveis de `variaveisDoTema` (nada de cor fixa nova).

### Task B1: casca do AuroraOS (login, mesa, barra, molduras) e ligação no App
**Files:** Create `src/os/AuroraOS.tsx`, `src/os/Login.tsx`, `src/os/Mesa.tsx`, `src/os/BarraDeTarefas.tsx`,
`src/os/Moldura.tsx`, `src/os/WidgetSessao.tsx`, `src/os/usePonteDeRotas.ts`, `src/os/registro.ts`, `src/os/os.css`,
`src/os/fontes.ts`, `public/licencas/OFL-Inter.txt`, `public/licencas/OFL-JetBrainsMono.txt`,
`public/assets/CREDITS.md`, `tests/os/registro.test.ts`, `tests/os/fontes.test.ts`, `tests/e2e/os.cjs`. Modify
`src/app/App.tsx`, `package.json` (+ `@fontsource/inter`, `@fontsource/jetbrains-mono`), `package-lock.json`,
`scripts/e2e.sh` (+ `node tests/e2e/os.cjs`).

**Interfaces:**
- Consumes: A4 `escolherCasca`, `rodandoNoDesktop`, `SessaoDeHoje`; A5 inteira; A3 `estadoDaCarreira`.
- `registro.ts`: `export function tipoDoCaminho(caminho: string): TipoJanela | null` (`'./apps/correio.tsx'` →
  `'correio'`; nome fora de `TIPOS_JANELA` → null) e `export function carregadorDoApp(tipo: TipoJanela): (() =>
  Promise<{ default: ComponentType<PropsConteudoJanela> }>) | null`, montado com
  `import.meta.glob('./apps/*.tsx')` (lazy). App que ainda não existe → a moldura mostra "Esta janela chega em breve."
- `App.tsx`: `const AuroraOS = lazy(() => import('../os/AuroraOS'))`; casca escolhida uma vez no primeiro render
  (`escolherCasca({ desktop: rodandoNoDesktop(window), hash: location.hash, sessao: sessionStorage })`); `'os'` →
  `<ProgressProvider><Suspense fallback={<p className="muted">AuroraOS · iniciando…</p>}><AuroraOS /></Suspense>
  </ProgressProvider>`; `'site'` → o `Shell` de hoje.
- `AuroraOS.tsx` (default export): perfil (`lerPerfil(safeStorage())`, escuta `EVENTO_PERFIL`) → `<Login>` ou mesa;
  `useReducer(reduzirJanelas, ESTADO_INICIAL)`; `keydown` em captura com `acaoDoAtalho`; `div.os` com `data-tema`,
  variáveis de `variaveisDoTema` e `<style>{cssDasCoresFixas(tema)}</style>`; aviso (toast) "Conversa com a gerência"
  quando `estadoDaCarreira(...).promocaoPendente` → abre `promocao`.
- `usePonteDeRotas(abrir: (j: TipoJanela, p: ParamsJanela) => void): void`: no início e a cada `hashchange`,
  `pedidoDaRota(parseRoute(location.hash))` → `abrir(...)` → `history.replaceState(history.state, '', HASH_DO_OS)`
  (assim o mesmo link funciona de novo; `replaceState` não dispara `hashchange`).
- `Moldura`: `<section role="dialog" aria-modal="false" aria-labelledby={id do título} data-janela={tipo}
  className={'os-janela os-encaixe-' + encaixe}>`, barra de título com botões de rótulo acessível "Minimizar",
  "Encaixar à esquerda (Ctrl+F7)", "Encaixar à direita (Ctrl+F8)", "Maximizar (Ctrl+F10)", "Fechar (Ctrl+F4)"; corpo com
  rolagem própria; `Suspense` + limite de erro com "Esta janela teve um problema. Feche e abra de novo; o resto do
  AuroraOS continua funcionando."; ao ganhar o foco, foca a própria `section` (`tabIndex={-1}`); Tab preso com
  `proximoFoco`. Geometria só por CSS (`max`: toda a área acima da barra; `esquerda`/`direita`: metade), nada de px
  guardado.
- `BarraDeTarefas`: botão de cada app aberto (`aria-pressed` = focada), "Sessão de hoje" (abre/fecha o widget por
  cima das janelas), selo (`estado.selo`, `title` com fase e cargo), barra e texto de `expedienteDeHoje`, relógio
  (hora e data locais, atualiza a cada 30 s). `Mesa`: ícones de `APPS` com `naMesa` (um clique abre; teclado ok) e
  `WidgetSessao` (embrulha `SessaoDeHoje` com `light={false}`).
- `Login`: sem perfil → crachá com campo "Que nome vai no seu crachá?" (`validarNome`), "Entrar no expediente →";
  com perfil → crachá com nome, cargo de `estadoDaCarreira` e "Entrar no expediente →"; quem não tem registro nem
  nivelamento vê "Primeira vez? Fazer o nivelamento (5 min)", que entra e abre `nivelamento`. Sem senha (decisão).
- `fontes.ts`: importa `@fontsource/inter/{400,600,700}.css` e `@fontsource/jetbrains-mono/400.css`; `os.css` usa
  `--os-fonte: 'Inter'` e código com `'JetBrains Mono'` e `font-variant-ligatures: none` (inclui `.cm-content`).

- [ ] **Step 1: testes que falham** — `registro.test.ts`: `'tipoDoCaminho reconhece os 11 tipos e recusa o resto'`.
  `fontes.test.ts`: `'as licenças OFL das duas fontes estão em public/licencas e citadas no CREDITS.md'` (texto
  contém `SIL Open Font License`).
- [ ] **Step 2:** FAIL; **Step 3:** implementar; **Step 4:** PASS + typecheck + build.
- [ ] **Step 5: e2e `tests/e2e/os.cjs`** (Chromium, `BASE + '#/os'`, 1280×720; `SHOTS` opcional para salvar telas):
  - `'primeira abertura mostra o login; com perfil corrompido também'` (`localStorage['detetive.os.perfil'] = '{'`).
  - `'login leva à mesa com selo TREINAMENTO, expediente e relógio'`.
  - `'cada ícone da mesa abre uma janela role=dialog com o título do app'`; `'Ctrl+F7, Ctrl+F8, Ctrl+F10, Ctrl+F6 e
    Ctrl+F4 mudam encaixe, foco e fecham'` (pela classe `os-encaixe-*` e `aria-pressed`).
  - `'redimensionar para 1920×1080 e de volta: a janela maximizada ocupa a área acima da barra'`
    (`boundingBox` vs. `viewport`).
  - `'tema Retrô fica salvo depois de recarregar'` (troca via `salvarPerfil` + evento, como a janela Perfil fará).
  - `'#/perfil e #/ dentro do AuroraOS não mostram o site; o hash volta para #/os'`.
  - `'o mesmo item da Sessão de hoje abre o Correio de novo depois de fechar'` (`data-janela="correio"` aparece duas
    vezes seguidas, mesmo como "chega em breve").
  - `'o site sem #/os não baixa o pacote do AuroraOS'` (nenhum recurso com `AuroraOS` no nome em `BASE + '#/'`, desktop
    e celular).
- [ ] **Step 6:** `npm run e2e` verde; commit — "AuroraOS: casca com login, mesa, barra de tarefas e janelas".

### Task B2: Correio (casos como e-mails)
**Files:** Create `src/os/apps/correio.tsx`, `src/os/correio/Correio.tsx`, `src/os/correio/caixa.ts`,
`src/os/correio/correio.css`, `tests/os/correio.test.ts`.

**Interfaces:**
- Embrulha `CaseScreen` (sem mudança): painel de leitura = `<CaseScreen key={params.caso} id={params.caso}
  light={false} />` (etapas, estrelas, dicas, cartões, reflexão e "Próximo caso →" vêm dele; o link vira pedido pela
  ponte da B1). Rolagem do painel volta ao topo quando `params.caso` muda.
- `caixa.ts`:
  ```ts
  export const ROTULO_AREA: Record<Area, string>;            // 'atendimento' → 'Atendimento', 'transacoes' → 'Transações', …
  export type EstadoEmail = 'novo' | 'resolvido' | 'revisar' | 'trancado';
  export interface Email { caseId: string; andar: number; ordem: number; remetente: string; assunto: string; previa: string;
    conceitos: string[]; estado: EstadoEmail; estrelas: 0 | 1 | 2 | 3; chefe: boolean; dificuldade: Dificuldade; minutos: number; comoAbrir: string | null }
  export type Pasta = { tipo: 'entrada' } | { tipo: 'resolvidos' } | { tipo: 'revisar' } | { tipo: 'andar'; andar: number };
  export function primeiraFrase(texto: string): string;
  export function emailsDoCorreio(p: Progress, cases: Case[], today: string): Email[];
  export function filtrarPasta(emails: Email[], pasta: Pasta): Email[];
  export function buscarEmails(emails: Email[], termo: string): Email[];   // assunto, remetente e conceitos; sem acento e sem caixa
  export function contagens(emails: Email[]): { entrada: number; resolvidos: number; revisar: number; porAndar: Record<number, { resolvidos: number; total: number }> };
  ```
  Regras: casos dos andares abertos (`isDistrictUnlocked`) entram todos, na ordem andar → `ordem`; do primeiro andar
  trancado com casos entra só o chefe, `estado: 'trancado'` e `comoAbrir` = `textoComoAbrir(comoAbrirDistrito(...))`;
  nada dos outros. `revisar` = está em `dueReviews(p, today, cases)`; `resolvido` = `records[id].solved`; senão
  `novo`. Entrada = `novo` + `revisar` + `trancado`. `params.andar` abre a pasta do andar.
- Tela: pastas | lista (busca, selos de dificuldade/minutos/estrelas) | leitura. E-mail trancado mostra o
  `comoAbrir`, sem abrir o caso. Clicar num e-mail chama `abrir('correio', { caso })`. Com a janela encaixada (largura
  < 900 px, container query) mostra lista **ou** leitura, com "← Caixa de entrada".

- [ ] **Step 1: testes que falham:** `'sem progresso: 17 e-mails novos do andar 1 e o chefe do andar 2 lacrado com o que
  falta'`; `'com o D2 aberto: e-mails do andar 2 entram e o lacrado passa a ser o chefe do andar 3'` (progresso com
  `withPlacement` dos conceitos do D1 e `d1-15` resolvido); `'resolvido mostra as estrelas e sai da entrada; revisão
  vencida vai para Para revisar hoje'`; `'contagens por andar batem com a lista'`; `'busca acha por conceito e por
  remetente, sem acento'` (`'transacoes'` acha "Transações"); `'ROTULO_AREA cobre todas as AREAS'`;
  `'primeiraFrase corta na primeira frase e limita a 140 caracteres com reticências'`.
- [ ] **Step 2–4:** FAIL → implementar → PASS, typecheck, build.
- [ ] **Step 5:** commit — "AuroraOS: Correio interno com os casos como e-mails".

### Task B3: Terminal SQL (editor livre)
**Files:** Create `src/os/apps/terminal.tsx`, `src/os/terminal/Terminal.tsx`, `src/os/terminal/divisor.ts`,
`src/os/terminal/rascunho.ts`, `src/os/terminal/terminal.css`, `tests/os/terminal.test.ts`.

**Interfaces:**
- Reaproveita `SqlEditor` (Ctrl+Enter executa), `ResultTable`, `getBrowserRunner(1)` e `cancelBrowserQueries` (import
  dinâmico de `src/engine/duckBrowser`, como a `InvestigationChallenge`), `portabilityNotes`, `emptyResultHint`,
  `auroraSchema()`. Não muda nenhum deles.
- `divisor.ts`: `export const MIN_PAINEL = 120; export const PASSO_TECLADO = 24;`
  `export function limitarDivisor(y: number, altura: number): number` (entre `MIN_PAINEL` e `altura - MIN_PAINEL`;
  altura < `2 * MIN_PAINEL` → `altura / 2`), `export function passoDoTeclado(atual: number, tecla: 'ArrowUp' |
  'ArrowDown' | 'Home' | 'End', altura: number): number`.
- `rascunho.ts`: `CHAVE_RASCUNHO = 'detetive.os.terminal'`, `RASCUNHO_INICIAL` (`'-- Terminal livre: explore o banco
  de treinamento\nSELECT * FROM clientes LIMIT 10;\n'`), `lerRascunho(kv): string`, `guardarRascunho(kv, sql): void`
  (texto acima de 100 000 caracteres não é guardado).
- Tela: lateral com as tabelas e colunas (clique numa tabela → `abrir('arquivos', { tabela })`), selo do ambiente
  (`estadoDaCarreira(...).selo`); barra da janela com "▶ Executar (Ctrl+Enter)", "■ Cancelar", "Só editor"; divisor
  `role="separator"` com `aria-orientation="horizontal"`, `aria-valuenow` e teclado; resultado dentro de
  `div aria-live="polite"` com rolagem horizontal e 1ª coluna fixa (`position: sticky` em `.os-terminal-resultado`);
  erro em `role="alert"`; rodapé "Conectado: banco de treinamento (semente 1) · Somente SELECT e WITH".

- [ ] **Step 1: testes que falham:** `'limitarDivisor respeita o mínimo dos dois painéis'`; `'tela baixa demais divide ao
  meio'`; `'setas andam 24 px, Home e End vão aos limites'`; `'rascunho: vazio ou lixo dá o inicial; salvo volta igual;
  texto enorme não é guardado'`.
- [ ] **Step 2–4:** FAIL → implementar → PASS, typecheck, build.
- [ ] **Step 5:** commit — "AuroraOS: Terminal SQL com divisor arrastável e resultado em grade".

### Task B4: Arquivos (tabelas e dicionário) e Manual do Analista
**Files:** Create `src/os/apps/arquivos.tsx`, `src/os/apps/manual.tsx`, `src/os/arquivos/tabelas.ts`,
`src/os/arquivos/dicionario.ts`, `src/os/arquivos/Arquivos.tsx`, `src/os/arquivos/arquivos.css`,
`src/os/manual/indice.ts`, `src/os/manual/Manual.tsx`, `src/os/manual/manual.css`, `tests/os/arquivos.test.ts`,
`tests/os/manual.test.ts`.

**Interfaces:**
- `tabelas.ts`: `export const TABELAS_POR_ANDAR: Record<number, string[]>` = `{ 1: ['agencias', 'clientes', 'contas',
  'cartoes', 'transacoes'], 2: ['campanhas', 'ofertas'], 3: ['estabelecimentos', 'cartoes_transacoes', 'liquidacoes']
  }`; `export function andarDaTabela(t: string): number`; `export function casosQueCitam(tabela: string, cases: Case[]):
  number` (palavra inteira em `consultaOficial`, nas `etapas`, `consulta` e `consultaErrada`; `cartoes` não conta
  `cartoes_transacoes`).
- `dicionario.ts`: `export interface ColunaDic { oQueE: string; chave?: 'PK' | 'FK' }`;
  `export const DICIONARIO: Record<string, { descricao: string; colunas: Record<string, ColunaDic> }>` — textos curtos,
  só o que é verdade nas duas sementes, **sem números** (contagens vêm do banco na tela).
- `indice.ts`: `export function cartoesPorAndar(cards: ConceptCard[]): { andar: number; cartoes: ConceptCard[] }[]`
  (ordem do arquivo) e `export function buscarCartoes(cards: ConceptCard[], termo: string): ConceptCard[]` (id, título e
  resumo; sem acento e sem caixa).
- Arquivos: árvore por andar (andar trancado: 🔒, sem prévia), tabela com linhas (`SELECT count(*)`) e colunas, prévia
  `SELECT * FROM <t> LIMIT 6` num `ResultTable`, dicionário ao lado, "Abrir no Terminal" → `abrir('terminal')`;
  `params.tabela` seleciona. Executa pelo `getBrowserRunner(1)` (import dinâmico).
- Manual: embrulha `ConceptCard` (sem mudança, `fechar="Voltar ao índice"`); índice por andar com busca; cartões de
  andar trancado aparecem com "🔒 abre com o andar N"; `params.conceito` abre o cartão.

- [ ] **Step 1: testes que falham:** `'TABELAS_POR_ANDAR tem exatamente as tabelas de auroraSchema(), sem repetir'`;
  `'o dicionário descreve toda coluna de toda tabela e nada além'`; `'nenhuma descrição do dicionário tem algarismo'`;
  `'PK em todo id; FK nas colunas *_id'`; `'casosQueCitam: clientes aparece no D1, liquidacoes só no D3, cartoes não
  conta cartoes_transacoes'`; `'cartões agrupados por andar na ordem do arquivo'`; `'busca acha "left join" sem caixa
  e "anti" pelo id'`.
- [ ] **Step 2–4:** FAIL → implementar → PASS, typecheck, build.
- [ ] **Step 5:** commit — "AuroraOS: Arquivos com dicionário de dados e Manual do Analista".

### Task B5: Agenda, Intranet RH, Meu crachá (Perfil) e Nivelamento
**Files:** Create `src/os/apps/agenda.tsx`, `src/os/apps/rh.tsx`, `src/os/apps/perfil.tsx`,
`src/os/apps/nivelamento.tsx`, `src/os/agenda/semana.ts`, `src/os/agenda/agenda.css`, `src/os/perfil/Cracha.tsx`,
`src/os/perfil/perfil.css`, `tests/os/agenda.test.ts`.

**Interfaces:**
- Agenda embrulha `ReviewScreen` (`<ReviewScreen key={params.item ?? 'fila'} light={false} item={params.item} />`),
  com a faixa da semana acima. `semana.ts`: `export interface DiaAgenda { dia: string; rotulo: string; n: number; hoje:
  boolean }`, `export function semanaDaAgenda(reviews: Record<string, ReviewItem>, hoje: string, dias = 7):
  DiaAgenda[]` (vencidas somam no hoje; `done` não conta; `rotulo` de `rotuloDia`).
- RH embrulha `TelasSelecao` (A4): `<TelasSelecao route={params.rota && ehRotaDeSelecao(params.rota) ? params.rota :
  { name: 'selecao' }} light={false} />`.
- Meu crachá (`Cracha.tsx`): nome (edita com `validarNome`), tema Corporativo/Retrô (rádio; `salvarPerfil` +
  `window.dispatchEvent(new Event(EVENTO_PERFIL))`), cargo, fase e selo (`estadoDaCarreira`, com `proxima` em
  `textoComoAbrir`), `<TransferenciaProgresso />` e `<Evolucao />` (A2).
- Nivelamento embrulha `PlacementScreen`: `<PlacementScreen key={d} distrito={d} />` com `d = params.distrito ?? 1`.

- [ ] **Step 1: testes que falham:** `'7 dias a partir de hoje, com as vencidas no hoje'`; `'revisão encerrada não
  conta'`; `'rótulos hoje e amanhã'`.
- [ ] **Step 2–4:** FAIL → implementar → PASS, typecheck, build.
- [ ] **Step 5:** commit — "AuroraOS: Agenda, Intranet RH, crachá e nivelamento".

### Task B6: Prédio, Relatório do expediente e conversa de promoção
**Files:** Create `src/os/apps/predio.tsx`, `src/os/apps/relatorio.tsx`, `src/os/apps/promocao.tsx`,
`src/os/predio/andares.ts`, `src/os/predio/Predio.tsx`, `src/os/predio/predio.css`, `src/os/relatorio/relatorio.ts`,
`src/os/relatorio/Relatorio.tsx`, `src/os/promocao/roteiro.ts`, `src/os/promocao/Promocao.tsx`,
`src/os/promocao/promocao.css`, `tests/os/predio.test.ts`, `tests/os/promocao.test.ts`.

**Interfaces:**
- `andares.ts`: `export type EstadoAndar = 'aberto' | 'trancado' | 'em-obras'` (em obras = sem casos);
  `export interface Andar { numero: number; nome: string; area: string; tema: string; chefe: string; estado: EstadoAndar;
  conceitos: number; conceitosDominados: number; casos: number; resolvidos: number; consolidado: boolean; comoAbrir:
  string | null }`; `export function andaresDoPredio(p: Progress, cases: Case[]): Andar[]` (13 andares de
  `DISTRICTS`, do 1 ao 13; `consolidado` de `consolidatedDistricts`; `comoAbrir` de `textoComoAbrir`).
- Prédio (substitui o mapa Phaser no app): andares de cima para baixo, painel do andar escolhido (conceitos com ✓/○ por
  `masteredConcepts` e títulos de `conceptCard`), "Ir para o andar N" → `abrir('correio', { andar: N })`,
  "Nivelamento do andar" (se `placementOf(N)`) → `abrir('nivelamento', { distrito: N })`, anexo "Centro de Seleção" →
  `abrir('rh')`. Não importa nada de `src/map/` além de `districts.ts`.
- `relatorio.ts`: `export function tituloDoRelatorio(s: TodaySession): string` — concluída →
  `'Relatório do expediente: concluído ✓'`; senão `'Expediente em andamento: faltam N itens'` (1 → `'falta 1 item'`).
  `Relatorio.tsx` embrulha `ResumoDaSessao` (A4) com `todaySession(p, hoje, false, cases, { trilha: true })`, mais
  `expedienteDeHoje` e a linha de carreira.
- `roteiro.ts`: `export interface Roteiro { id: IdPromocao; titulo: string; novoCargo: string; cartoesTecnicos: string[];
  comportamental: string; anuncio: string }`; `export const ROTEIROS: Record<IdPromocao, Roteiro>`. `promocao-1`:
  `novoCargo: 'Analista de Dados Júnior'`, `cartoesTecnicos: ['sql-tipos-join', 'sql-left-join-where',
  'sql-where-having', 'sql-count']`, `comportamental: 'por-que-dados'`, `anuncio: 'O Portal de Dados abre em breve:
  lá você vai pedir acesso a dados e validar cargas.'`. `promocao-2`: `'Analista de Dados Pleno'`,
  `['est-media-mediana', 'py-groupby', 'py-merge']`, `'aprender-rapido'`, `'Novas responsabilidades em breve.'`.
- Promoção (cerimônia, sem reprovação): mostra o que você domina por andar, as perguntas (`cartaoTecnico(id).pergunta.pt`
  e a comportamental `pt`), botão "Guardar as perguntas na minha revisão e concluir" →
  `update((p) => concluirPromocao(p, id, roteiro.cartoesTecnicos, new Date()))`, depois o novo cargo e o anúncio. Sem
  promoção pendente: "Nenhuma conversa marcada agora."

- [ ] **Step 1: testes que falham:** `'sem progresso: andar 1 aberto, 2 trancado com o que falta, 3 trancado, 4 a 13 em
  obras'`; `'D1 dominado e d1-15 resolvido: andar 2 abre'`; `'consolidado segue consolidatedDistricts'`;
  `'tituloDoRelatorio: concluído, faltam 3 itens, falta 1 item'`; `'roteiros: cartões e pergunta existem no conteúdo e
  somam de 3 a 5 perguntas'` (`cartoesTecnicos()` e `perguntasComportamentais()`); `'promocao-1 anuncia o Portal'`.
- [ ] **Step 2–4:** FAIL → implementar → PASS, typecheck, build.
- [ ] **Step 5:** commit — "AuroraOS: Prédio por andares, relatório do expediente e conversa de promoção".

## Onda C

### Task C1: integração, e2e completo, fumaça do app empacotado e CLAUDE.md
**Files:** Create `tests/os/integracao.test.ts`. Modify `tests/e2e/os.cjs`, `desktop/teste-fumaca.cjs`,
`scripts/screenshot.cjs`, `CLAUDE.md`.

- [ ] **Step 1: testes de integração (Vitest):** `'todo TipoJanela tem src/os/apps/<tipo>.tsx e nada além'` (`fs`);
  `'promoções vistas sobrevivem a exportar e importar'` (`codigoDeProgresso` → `importarProgresso` mantém
  `promocoesVistas` e a promoção não volta a ficar pendente); `'nenhum arquivo de src/os importa src/map/CityMap,
  CityScene ou phaser'` (texto dos fontes).
- [ ] **Step 2: e2e `tests/e2e/os.cjs`** (1280×720 e de novo em 1920×1080):
  - Correio: `#/caso/d1-01` (pela ponte) abre o caso dentro de `[data-janela="correio"]`, cartão de conceito, consulta
    digitada, "Caso resolvido"; "Próximo caso →" abre o d1-02 na mesma janela; `#/caso/d2-14` com progresso semeado
    mostra as 2 etapas.
  - Terminal: `SELECT count(*) AS n FROM transacoes` com Ctrl+Enter dentro do editor → "1 linha" e a janela continua
    `os-encaixe-max`; erro de sintaxe aparece em `role=alert`; divisor por teclado muda `aria-valuenow`; com 18
    colunas (`SELECT c.*, t.* FROM clientes c JOIN contas t ON t.cliente_id = c.id`) a tabela rola na horizontal e a 1ª coluna fica visível.
  - Arquivos: `clientes` mostra 6 linhas de prévia e o dicionário; Manual abre `left-join` e volta ao índice.
  - Agenda com revisão vencida semeada mostra a revisão; RH: Centro → "Sala de Testes" (link `#/selecao/testes`) fica
    na mesma janela.
  - Prédio com progresso semeado (D1 e D2 dominados, chefes resolvidos): andar 3 aberto; "Ir para o andar 3" abre o
    Correio na pasta do andar.
  - Promoção: progresso com D3 dominado e `d3-18` resolvido → aviso → conversa → concluir → recarregar: sem aviso,
    `tec:sql-count` na revisão, crachá "Analista de Dados Júnior", selo `PORTAL DE DADOS`.
  - Crachá: "Gerar código" → contexto novo → login → importar → registros presentes.
  - Ação principal visível: para cada janela maximizada em 1280×720, o botão principal (Correio: "Entregar resposta";
    Terminal: "▶ Executar"; Arquivos: "Abrir no Terminal"; Promoção: "Guardar…") tem `boundingBox` dentro da área
    acima da barra sem rolar a página; o Correio encaixado à esquerda (Ctrl+F7) também.
  - Erro isolado: `page.route('**/terminal-*.js', r => r.abort())` → abrir Terminal mostra "Esta janela teve um
    problema…" e o Correio ainda abre.
  - Screenshots (com `SHOTS`): login, mesa Corporativo e Retrô, cada janela.
- [ ] **Step 3: fumaça do app empacotado** — `desktop/teste-fumaca.cjs` passa ao fluxo do AuroraOS: login com nome,
  `#/caso/d1-01` resolvido no Correio, selo TREINAMENTO, "Copiar código" no crachá e
  `app.evaluate(({ clipboard }) => clipboard.readText())` começa com `DD1.`; a segunda abertura entra direto no crachá
  com o mesmo nome e o d1-01 resolvido; continuam as asserções da A1 (origem, CSP, só `eh`, nada de rede).
  Verificar: `npm run desktop && npm run desktop:fumaca`.
- [ ] **Step 4:** `scripts/screenshot.cjs` também fotografa `#/os` em 1280×720 e 1920×1080; CLAUDE.md: comandos
  (`npm run desktop`, `npm run desktop:fumaca`, `os.cjs` no e2e), estrutura `src/os/` e `desktop/`, regra "janela nova
  = `src/os/apps/<tipo>.tsx`", ponte de rotas, `promocoesVistas`, transferência `DD1.`, `CORES_FIXAS` (cor fixa nova
  no CSS do site pede substituta), workflow do desktop.
- [ ] **Step 5:** `npx vitest run && npm run typecheck && npm run build && npm run e2e` verde; commit — "AuroraOS:
  integração, e2e no navegador e no app empacotado, CLAUDE.md". O coordenador empurra e confere o workflow nos dois
  runners (artifacts com AppImage, .deb, .exe e .zip; fumaça verde no Windows resolvendo o d1-01).

### Task C2: revisão do branch inteiro
Agente só leitura percorre o Review Focus (os 5 itens primeiro, com `bash scripts/screenshot.sh` e o app empacotado
sob xvfb), confere contraste visível das telas reaproveitadas no Corporativo, roda `npx vitest run`, `npm run build`,
`npm run e2e` e `npm run desktop:fumaca`, e lista os achados por gravidade; um agente corrige os importantes.

## Decisões tomadas neste plano (para a revisão do usuário)
- `desktop/` é um pacote npm próprio (Electron e electron-builder não entram no `npm ci` do site/Netlify); o Playwright
  fica no `desktop/package.json` para a fumaça rodar no CI.
- O caso é resolvido **dentro do Correio** (a `CaseScreen` inteira no painel de leitura); o Terminal é exploração
  livre. "Abrir o caso no Terminal" (foto 06) fica para depois.
- Uma janela por tipo (abrir de novo foca e troca os params); sem arrastar livre.
- Atalhos na família Ctrl+F* (Ctrl+F6 alternar, Ctrl+F4 fechar, Ctrl+F7/F8 encaixar, Ctrl+F10 maximizar) e F6 para a
  barra, para não brigar com o editor, com o GNOME nem com o Windows; os botões da barra de título fazem o mesmo.
- Fases 4–6 já têm cargo e selo calculáveis (distritos 6, 10 e 12), mas só as fases 1–3 são alcançáveis com o
  conteúdo de hoje; selos `TREINAMENTO`, `HOMOLOGAÇÃO`, `PORTAL DE DADOS`, `PRODUÇÃO SOMENTE LEITURA`.
- Expediente = itens da Sessão de hoje feitos + minutos de resposta do dia; nunca cobra tempo.
- Login sem senha; perfil local só com nome, tema e data (não sincroniza).
- A "revisão da pessoa sênior" da fase 2 continua sendo a `explicacao` do caso, sem rótulo novo.

## Riscos
- Fuse `EnableNodeCliInspectArguments` fica ligada porque o Playwright `_electron` depende dela; desligar quebra a
  fumaça. Integridade do asar só vale no Windows (no Linux o Electron ignora).
- Ubuntu 24.04 restringe user namespaces (AppArmor): o AppImage pode exigir `--no-sandbox`; o `.deb` do
  electron-builder costuma instalar o `chrome-sandbox` com SUID. O CI desliga a restrição só para a fumaça. Conferir na
  primeira execução do workflow e registrar no CLAUDE.md.
- `electronFuses` no electron-builder 26 não foi conferido em documentação aqui (alternativa: `afterPack` com
  `@electron/fuses`).
- Cores fixas do site no tema Corporativo claro: o inventário (`CORES_FIXAS`) cobre o CSS, não estilos inline nem o
  tema do CodeMirror (que fica escuro de propósito).
- O Windows só sai do runner do GitHub (o wine falha aqui): o primeiro .exe e a fumaça no Windows só são vistos na C1,
  depois do push.
