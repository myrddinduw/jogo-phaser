# Detetive de Dados — Projeto 1 (base + Distrito 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jogo web jogável de ponta a ponta no Distrito 1 (Agência Central), com editor SQL real, correção automática, versão leve no celular, revisão espaçada e sincronização pronta para o Supabase.

**Architecture:** App React (Vite + TS) com roteamento por hash; Phaser só no mapa (carregado sob demanda). SQL roda no DuckDB-WASM (navegador) — o mesmo motor roda em Node nos testes. O Banco Aurora é gerado em TS por semente (A = 1, B = 2) e carregado como SQL. Casos são YAML em `content/`. Progresso local primeiro; Supabase opcional via variáveis `VITE_SUPABASE_*`.

**Tech Stack:** React 19, Phaser 4.3, Vite 8, TypeScript, CodeMirror 6 + `@codemirror/lang-sql`, `@duckdb/duckdb-wasm` 1.33.1-dev57.0, `yaml`, `@supabase/supabase-js` 2, Vitest, Playwright (pré-instalado).

**Spec:** `docs/superpowers/specs/2026-12-20-detetive-de-dados-design.md` + emendas em `docs/superpowers/specs/2026-12-20-detetive-aprofundamento.md`

**Depois deste projeto (emenda 20/12):** Projeto 2 = Trilha de Seleção (Prompt 13 do pacote), depois Distrito 2, Distrito 3 e Planilhas/Power BI.

## Global Constraints

- Textos da interface e dos casos em português do Brasil.
- Site estático; nada de servidor próprio. Sem segredos no repositório.
- Jogo funciona sem login; Supabase só liga com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- Versão leve (largura < 700px ou escolhida) não carrega DuckDB nem Phaser.
- Dados 100% sintéticos, semente fixa. Bases A (semente 1) e B (semente 2).
- Dicas: exatamente 3 por caso. Domínio: 3 acertos sem dica em casos diferentes (ou nivelamento). Revisão: intervalos 1, 3, 7, 14, 30 dias.
- Só uma instrução `SELECT`/`WITH` por envio; qualquer outra coisa recebe mensagem educativa.
- Toda consulta oficial e toda resposta de múltipla escolha conferida por teste automático.

## Review Focus

1. Consulta da jogadora com `;` final, comentários `--`, maiúsculas/minúsculas misturadas → deve rodar normalmente.
2. Resultado com NULLs, datas e decimais → comparação e exibição corretas (NULL ≠ "NULL" texto; 10.50 = 10.5).
3. Consulta que tenta `DROP`/`DELETE`/`CREATE` ou duas instruções → recusada sem alterar o banco.
4. Progresso de dois aparelhos com o mesmo caso → vence o registro mais recente, nada se perde.
5. Celular sem internet / Supabase não configurado → jogo segue funcionando e salvando local.

---

## File Structure

```
src/main.tsx                 raiz React (substitui main.ts e scenes/BootScene.ts)
src/app/router.ts            parseRoute(hash) / routeToHash(route)
src/app/App.tsx              layout, rotas, modo leve
src/data/rng.ts              mulberry32(seed)
src/data/aurora.ts           generateAurora(seed): AuroraDb
src/data/toSql.ts            auroraToSql(db): string
src/engine/types.ts          QueryResult, Verdict, CompareRules
src/engine/guard.ts          checkUserSql(sql)
src/engine/compare.ts        compareResults(user, expected, rules)
src/engine/runner.ts         QueryRunner interface + runSelect(conn-like, sql)
src/engine/duckBrowser.ts    getBrowserRunner(variant)
src/content/schema.ts        Case types + parseCase(text, file)
src/content/index.ts         allCases(), casesOfDistrict(n), placementItems()
src/progress/model.ts        Progress, recordResult, reviewDue, mastery, unlocks
src/progress/store.ts        loadLocal/saveLocal
src/progress/sync.ts         mergeProgress, toRows/fromRows, supabase client
src/ui/*.tsx                 telas e componentes
src/map/CityScene.ts         cena Phaser do mapa
content/d1/*.yaml            15 casos do Distrito 1
content/nivelamento/d1.yaml  itens do nivelamento
supabase/migrations/001_progresso.sql
tests/node/duckNode.ts       runner Node para testes
netlify.toml
```

---

### Task 1: Casca React + roteador

**Files:** Create `src/main.tsx`, `src/app/router.ts`, `src/app/App.tsx`; Delete `src/main.ts`, `src/scenes/BootScene.ts`; Modify `index.html`, `vite.config.ts`, `package.json`; Test `tests/router.test.ts`

**Interfaces — Produces:** `type Route = {name:'inicio'} | {name:'caso', id:string} | {name:'revisao'} | {name:'nivelamento'} | {name:'perfil'}`; `parseRoute(hash: string): Route` (desconhecido → inicio); `routeToHash(r: Route): string`.

- [ ] Test: `parseRoute('#/caso/d1-03')` → `{name:'caso', id:'d1-03'}`; `parseRoute('')` e `parseRoute('#/xyz')` → inicio; `routeToHash(parseRoute(h)) === h` para `#/revisao`, `#/perfil`, `#/nivelamento`, `#/caso/d1-01`.
- [ ] Run, ver falhar; implementar; ver passar.
- [ ] Instalar `react react-dom @vitejs/plugin-react @types/react @types/react-dom`; `index.html` aponta para `src/main.tsx`, `<div id="root">`; tsconfig `jsx: react-jsx`.
- [ ] `npm test && npm run build`; commit.

### Task 2: Gerador do Banco Aurora

> **Emenda 20/12:** ver Task 2b (anomalias detectáveis só com WHERE).

**Files:** Create `src/data/rng.ts`, `src/data/aurora.ts`, `src/data/toSql.ts`; Test `tests/aurora.test.ts`

**Interfaces — Produces:** `mulberry32(seed:number): () => number`; `interface Table {name:string; columns:{name:string; type:'INTEGER'|'VARCHAR'|'DATE'|'DECIMAL(12,2)'|'BOOLEAN'}[]; rows:(string|number|boolean|null)[][]}`; `type AuroraDb = Table[]`; `generateAurora(seed:number): AuroraDb`; `auroraToSql(db): string` (CREATE TABLE + INSERT em lotes).

Tabelas e volume (semente muda valores, não o esquema): `agencias` (12), `clientes` (300: id, nome, cpf_mascarado, cidade, uf, data_nascimento, renda_mensal, telefone NULL em ~10%, email NULL em ~8%, segmento ∈ {varejo, alta_renda, private}, data_cadastro, agencia_id), `contas` (~420: id, cliente_id, tipo ∈ {corrente, poupanca}, saldo, status ∈ {ativa, bloqueada, encerrada}, data_abertura), `cartoes` (~350: id, cliente_id, bandeira, limite, status), `transacoes` (~6000: id, conta_id, data_hora como DATE, valor, tipo ∈ {pix, ted, saque, compra, deposito}, cidade, canal ∈ {app, agencia, caixa_eletronico, internet}).
Plantado: 6 clientes duplicados (mesmo cpf, ids diferentes), 4 renda_mensal negativas, 3 data_nascimento futuras, ≥5 contas com dois saques no mesmo dia em cidades diferentes.

- [ ] Test: mesma semente → `auroraToSql` idêntico; sementes 1 e 2 → diferentes; contagens dentro das faixas; anomalias plantadas presentes (contadas em JS).
- [ ] Implementar; passar; commit.

### Task 2b: Emendas no gerador e no motor (Emenda 20/12, Prompt 1)

**Files:** Modify `src/data/aurora.ts`, `src/engine/compare.ts`, `src/engine/types.ts`, `tests/node/duckNode.ts`, `src/engine/duckBrowser.ts`; Create `src/engine/lockdown.ts`, `src/engine/portability.ts`; Test `tests/aurora.test.ts`, `tests/compare.test.ts`, `tests/runner.test.ts`, `tests/portability.test.ts`, `tests/content.test.ts`

- [ ] A. Anomalias: 5 segmentos fora do domínio ('Varejo', 'VAREJO', 'alta renda', 'Alta_Renda', 'privado'), 4 cidades sujas (' São Paulo', 'SAO PAULO', 'Curitiba ', 'rio de janeiro', UF certa), 3 UFs que não batem com a cidade, ≥3 poupanças negativas; em clientes diferentes dos já anômalos e nunca copiadas pelos duplicados; contagens exatas nas sementes 1 e 2.
- [ ] B. Travar o DuckDB depois de carregar: `enable_external_access=false`, `autoinstall_known_extensions=false`, `autoload_known_extensions=false`, `lock_configuration=true`; `read_csv('https://…')` recusado com "Aqui não dá para ler arquivos ou endereços de fora do Banco Aurora."; `SET threads = 1` falha.
- [ ] C. Resultado estável: Aurora com linhas em ordem física embaralhada dá o mesmo resultado para toda consulta oficial.
- [ ] D. `Verdict` ganha `extras {total, amostra≤5}`, `faltando`, `colunaSuspeita`; nunca linhas do esperado.
- [ ] E. `portabilityNotes(sql)`: QUALIFY, GROUP BY ALL, ILIKE, `::`, COLUMNS(, LIMIT; ignora strings e comentários.

### Task 3: Motor de consultas (guarda, execução, comparação)

> **Emenda 20/12:** ver Task 2b (DuckDB travado, diagnóstico sem revelar o esperado, avisos de portabilidade).

**Files:** Create `src/engine/types.ts`, `src/engine/guard.ts`, `src/engine/compare.ts`, `src/engine/runner.ts`, `tests/node/duckNode.ts`; Test `tests/guard.test.ts`, `tests/compare.test.ts`, `tests/runner.test.ts`

**Interfaces — Produces:**
- `interface QueryResult {columns:string[]; types:string[]; rows:(string|null)[][]}` — todo valor como texto (cast `VARCHAR` no DuckDB), NULL como `null`.
- `checkUserSql(sql): {ok:true; sql:string} | {ok:false; erro:string}` — remove comentários e `;` final; aceita só uma instrução iniciada por SELECT/WITH.
- `interface Conn { query(sql:string): Promise<QueryResult-like rows as objects> }` → `runSelect(exec:(sql:string)=>Promise<Record<string,unknown>[]>, sql:string): Promise<QueryResult>`: cria `TEMP TABLE _r AS <sql>`, lê `DESCRIBE _r`, depois `SELECT COLUMNS(*)::VARCHAR FROM _r`, derruba `_r`.
- `interface CompareRules {ordem:boolean; tolerancia:number; nomesColunas:boolean}`; `compareResults(user, expected, rules): {ok:boolean; problemas:string[]}` — mensagens: "Seu resultado tem N linhas; o esperado tem M.", "Número de colunas diferente…", "A ordem das linhas importa neste caso.", "Os nomes das colunas devem ser …", "Há linhas diferentes do esperado.".
- `createNodeRunner(seed): Promise<(sql)=>Promise<QueryResult>>` (teste, usa build node-blocking e Aurora).

- [ ] Tests (Review Focus 1–3): `checkUserSql('select 1;')` ok; `'-- c\nSELECT 1'` ok; `'DROP TABLE clientes'`, `'SELECT 1; SELECT 2'`, `'DELETE FROM x'` recusados; compare: ordem ignorada quando `ordem:false`; `'10.50'` vs `'10.5'` iguais com tolerância 0.001; `null` ≠ `'NULL'`; nomes de colunas ignorados por padrão; runner: `SELECT NULL AS a, DATE '2024-01-02' AS d, 10.50::DECIMAL(12,2) AS v` → `[[null,'2024-01-02','10.50']]`; após recusa, `SELECT count(*) FROM clientes` intacto.
- [ ] Implementar; passar; commit.

### Task 4: Formato de caso + validação do conteúdo

> **Emenda 20/12 (Prompt 2):** campos `area`, `dificuldade`, `minutos`, `reflexao`, `pedir_confianca`, `variantes`, `etapas`, `tempo_limite`, `por_que` nas opções; cartões de conceito em `content/conceitos/d1.yaml`; testes de cartões, variantes, resultado estável, nomes `_mini` e portabilidade. A tela de casos em etapas fica para o Projeto 2.

**Files:** Create `src/content/schema.ts`, `src/content/index.ts`; Test `tests/schema.test.ts`, `tests/content.test.ts`

**Interfaces — Produces:**
```ts
type Tipo = 'investigacao'|'prever-saida'|'achar-erro'|'dados-sujos'|'logica'|'montar-pecas';
interface Case { id; distrito:number; ordem:number; titulo; tipo:Tipo; conceitos:string[]; chefe:boolean;
  historia; pergunta; pistas:string[]; dicas:[string,string,string]; explicacao; alternativa?:string;
  consultaOficial?:string; correcao:CompareRules & {antiDecoreba:boolean};
  consultaErrada?:string; linhaDoErro?:number;               // achar-erro
  consulta?:string; tabela?:{nome:string; colunas:string[]; linhas:(string|number|null)[][]}; // prever-saida
  opcoes?:string[]; resposta?:number;                          // prever-saida, logica
  pecas?:string[]; respostaPecas?:number[] }                   // montar-pecas
parseCase(text:string, file:string): Case   // YAML snake_case → camelCase; lança Error('<file>: <motivo>')
allCases(): Case[]  // ordenado por distrito, ordem (import.meta.glob '/content/d*/*.yaml', ?raw, eager)
caseById(id): Case|undefined; casesOfDistrict(n): Case[]
interface PlacementItem {id; pergunta; opcoes:string[]; resposta:number; conceitos:string[]}
placementItems(distrito:number): PlacementItem[]
isMobileFriendly(c: Case): boolean  // prever-saida, logica, montar-pecas, achar-erro
```
Defaults de `correcao`: ordem false, tolerancia 0.001, nomes_colunas false, anti_decoreba false.

- [ ] Test schema: YAML sem `dicas` ou com 2 dicas → erro com nome do arquivo; tipo desconhecido → erro; investigação sem `consulta_oficial` → erro; prever-saida/logica com `resposta` fora de `opcoes` → erro.
- [ ] Test content (roda para cada caso): ids únicos; consulta oficial roda nas bases A e B e retorna ≥1 linha (exceto se `permite_vazio: true`); achar-erro: `consulta_errada` dá resultado diferente da oficial; prever-saida: rodar `consulta` sobre `tabela` (criada como TEMP) produz o texto de `opcoes[resposta]` (resultado serializado como `v1, v2 | v3, v4`); montar-pecas: `respostaPecas` unidas por espaço produzem o mesmo resultado que a oficial; cada conceito do distrito aparece em ≥3 casos.
- [ ] Implementar; passar (com 1 caso exemplo); commit.

### Task 5: Modelo de progresso

> **Emenda 20/12 (Prompt 3):** revisão com variante (`pickReviewVariant`), fila intercalada por conceito, registro de eventos (máx. 5.000) com `exportEventsCsv`, `calibration`.

**Files:** Create `src/progress/model.ts`; Test `tests/progress.test.ts`

**Interfaces — Produces:**
```ts
interface CaseRecord {caseId; solved:boolean; hintsUsed:number; wrongAttempts:number; solvedAt?:string; updatedAt:string}
interface ReviewItem {caseId; step:number; due:string /*YYYY-MM-DD*/; updatedAt:string}
interface Progress {records:Record<string,CaseRecord>; reviews:Record<string,ReviewItem>; placement:{concepts:string[]; updatedAt:string}|null}
emptyProgress(): Progress
recordResult(p, caseId, {correct:boolean; hintsUsed:number}, now:Date): Progress  // imutável
recordReview(p, caseId, correct:boolean, now:Date): Progress
dueReviews(p, today:string): string[]
stars(r?:CaseRecord): 0|1|2|3   // resolvido: 3 - min(dicas,2); não resolvido: 0
masteredConcepts(p, cases:Case[]): Set<string>
isDistrictUnlocked(n, p, cases): boolean   // 1 sempre; n>1: todos conceitos de n-1 dominados e chefe de n-1 resolvido
```
Regras: erro antes de acertar ou acerto com dica → cria revisão step 0, due = hoje+1. Revisão certa → step+1, due = hoje + [1,3,7,14,30][step]; após o último, remove. Revisão errada → step 0, due amanhã.

- [ ] Tests: cada regra acima com datas fixas; domínio só conta casos diferentes sem dica; nivelamento conta como domínio; desbloqueio do distrito 2.
- [ ] Implementar; passar; commit.

### Task 6: Armazenamento local + sincronização

> **Emenda 20/12 (Prompt 4):** `flowType: 'pkce'`; roteador ignora `?code=`; tabela `eventos` (só select/insert) sincronizada por união; revisão não regride passo em empate de data.

**Files:** Create `src/progress/store.ts`, `src/progress/sync.ts`, `supabase/migrations/001_progresso.sql`, `src/progress/useProgress.ts`; Test `tests/sync.test.ts`

**Interfaces — Produces:** `loadLocal(): Progress`, `saveLocal(p)` (chave `detetive.progress.v1`, JSON inválido → vazio); `mergeProgress(a,b): Progress` (por chave, `updatedAt` maior vence; união das chaves); `toRows(p, userId)` / `fromRows(rows)` com linhas `{user_id, item_id, data, updated_at}` (`item_id` = `rec:<id>`, `rev:<id>`, `placement`); `supabaseEnabled(): boolean`; `getSupabase()`; `pullAndMerge(local)`, `push(p)`; hook React `useProgress()` → `{progress, update(fn), syncStatus}`.
SQL: tabela `progresso(user_id uuid references auth.users, item_id text, data jsonb, updated_at timestamptz, primary key(user_id,item_id))`, RLS ligado, políticas select/insert/update/delete `auth.uid() = user_id`.

- [ ] Tests (Review Focus 4–5): merge mantém o mais recente por item e a união; `fromRows(toRows(p))` igual a p; `loadLocal` com JSON quebrado → vazio; sem variáveis, `supabaseEnabled()` false.
- [ ] Implementar; passar; commit.

### Task 7: DuckDB no navegador + tela de investigação

> **Emenda 20/12 (Prompt 5):** tempo máximo de 10 s com Cancelar (`cancelSent`), 500 linhas na tela com o total, diagnóstico do erro, notas de portabilidade, cartão de conceito antes do primeiro caso, reflexão após acerto, 5 linhas de exemplo por tabela, Ctrl/Cmd+Shift+Enter entrega.

**Files:** Create `src/engine/duckBrowser.ts`, `src/ui/SqlEditor.tsx`, `src/ui/ResultTable.tsx`, `src/ui/SchemaPanel.tsx`, `src/ui/HintPanel.tsx`, `src/ui/CaseScreen.tsx`, `src/ui/InvestigationChallenge.tsx`, `src/ui/styles.css`

**Interfaces — Consumes:** Tasks 2–6. **Produces:** `getBrowserRunner(seed:1|2): Promise<(sql)=>Promise<QueryResult>>` (bundles locais via `?url`, carga preguiçosa, cache por semente); `<CaseScreen id>` escolhe componente pelo tipo.

Comportamento: Executar (Ctrl/Cmd+Enter) mostra tabela ou erro do DuckDB traduzido no início ("Erro de sintaxe perto de …" mantendo a mensagem original); Entregar roda na base A (e B se anti-decoreba) e compara; acerto → estrelas, explicação, alternativa, botão "Próximo caso"; dicas reveladas uma a uma. Autocompletar com nomes de tabelas/colunas do Aurora. achar-erro e dados-sujos usam este mesmo componente (achar-erro começa com `consultaErrada` no editor).

- [ ] Implementar; `npm run build`; verificação no Playwright (Task 13 cobre o automatizado); commit.

### Task 8: Desafios de escolha e peças

> **Emenda 20/12 (Prompt 6):** confiança antes de confirmar; `por_que` das opções erradas; peças embaralhadas e "N peças no lugar certo"; linha corrigida no achar-erro leve; cronômetro reutilizável (`tempo_limite`).

**Files:** Create `src/ui/ChoiceChallenge.tsx` (prever-saida e logica), `src/ui/PiecesChallenge.tsx`, `src/ui/BugLineChallenge.tsx` (achar-erro no modo leve)

Mini-tabela de prever-saida exibida como tabela; peças tocáveis montam a consulta numa faixa e podem voltar; resposta conferida localmente (sem DuckDB). Mesma gravação de progresso que a Task 7.

- [ ] Implementar; build; commit.

### Task 9: Início, revisão e modo leve

> **Emenda 20/12 (Prompt 7):** Sessão de hoje de 15–20 min (até 3 revisões intercaladas + 1 caso + 1 enigma) com resumo; painel de evolução e exportar CSV no Perfil; revisão leve só com variantes leves.

**Files:** Create `src/ui/Home.tsx`, `src/ui/ReviewScreen.tsx`, `src/ui/ProfileScreen.tsx`, `src/app/useMobile.ts`

Início: "Sessão de hoje" (revisões pendentes → próximo caso não resolvido), lista de casos do distrito com estrelas, mapa (Task 11, só no modo completo). Modo leve: largura < 700px ou alternado no perfil (`localStorage` `detetive.modo`); casos não leves aparecem como "📌 para o computador". Revisão: fila de `dueReviews`, abre o caso no modo de revisão e chama `recordReview`. Perfil: estado da sincronização, login por link mágico (se habilitado), alternar modo, apagar progresso local (com confirmação).

- [ ] Implementar; build; commit.

### Task 10: Nivelamento

> **Emenda 20/12 (Prompt 8):** 10 itens (prever, achar a linha, lógica); domínio só com todos certos e sem "Chute"; formato por distrito. Cada distrito seguinte terá o seu `content/nivelamento/d<N>.yaml` (a tela pergunta "Quer testar se já domina o Distrito N?"); testes em `tests/placement.test.ts`.

**Files:** Create `src/ui/PlacementScreen.tsx`, `content/nivelamento/d1.yaml`

Uma pergunta por vez; ao final, conceitos com todas as perguntas certas viram `placement.concepts`; mostra o resultado e quais conceitos foram validados. Pode refazer.

- [ ] Test (em `tests/content.test.ts`): cada item tem resposta válida e conceitos existentes no Distrito 1.
- [ ] Implementar; build; commit.

### Task 11: Mapa da cidade (Phaser)

> **Emenda 20/12 (Prompt 9):** cada distrito com área e chefe; chefe do D1 = "O cadastro fantasma"; saques no mesmo dia vão para o D2.

**Files:** Create `src/map/CityScene.ts`, `src/map/CityMap.tsx`, `src/map/districts.ts`

`districts.ts`: os 13 distritos do spec (número, nome, tema, posição x/y no mapa 960×540). `CityMap` importa Phaser com `import()` dinâmico; distritos trancados em cinza com cadeado; clicar/tocar num aberto rola para a lista de casos. Destrava pelo `isDistrictUnlocked`.

- [ ] Test: `districts` tem 13 entradas, números 1–13 únicos, nomes iguais ao spec.
- [ ] Implementar; build; commit.

### Task 12: Conteúdo do Distrito 1

> **Emenda 20/12 (Prompt 10):** os 15 casos são reescritos conforme o pacote (gerente Rita; chefe "O cadastro fantasma"; d1-05 e d1-10 com `tempo_limite: 90` e variantes no formato de teste de seleção).

**Files:** Create `content/d1/01-…yaml` … `15-…yaml`

Conceitos (cada um em ≥3 casos): `select-colunas`, `where-filtros`, `ordenacao-limite`, `null-logica`, `operadores-logicos`, `qualidade-dados`. Distribuição de tipos: 6 investigação, 2 prever-saida, 2 achar-erro, 2 dados-sujos, 2 logica, 1 montar-pecas; o 15º (investigação, `chefe: true`, `anti_decoreba: true`) junta todos os conceitos: o cliente com dois saques no mesmo dia em cidades diferentes. História contínua: a detetive recém-chegada à Agência Central do Banco Aurora.

- [ ] `npm test` (teste de conteúdo cobre tudo); commit.

### Task 13: Ponta a ponta, publicação e documentação

> **Emenda 20/12 (Prompt 11):** e2e de cancelamento por tempo, read_csv recusado, diagnóstico sem linhas do esperado, reflexão salva, CSV exportado, rota com `?code=`; modo leve sem `.wasm`; CLAUDE.md com cartões e nivelamento.

**Files:** Create `tests/e2e/smoke.cjs`, `netlify.toml`, `docs/SETUP-CONTAS.md`; Modify `scripts/screenshot.sh`, `scripts/screenshot.cjs`, `CLAUDE.md`, `.env.example`, `package.json`

- [ ] E2E (Chromium headless sobre `vite preview`): abre caso d1-01, digita a consulta oficial, Entregar → texto "Caso resolvido"; recarrega → estrelas persistem; em 390×844 abre o início leve sem baixar arquivos `.wasm` (verificado por `page.on('request')`).
- [ ] Screenshots: computador (caso aberto) e celular (início).
- [ ] `netlify.toml` (build `npm run build`, publish `dist`); `.env.example` com `VITE_SUPABASE_URL=` e `VITE_SUPABASE_ANON_KEY=`; `docs/SETUP-CONTAS.md` com o passo a passo do Supabase (projeto, rodar a migração, URL de redirecionamento) e da hospedagem.
- [ ] `CLAUDE.md` atualizado (estrutura nova, como criar um caso).
- [ ] `npm test && npm run build && npm run e2e`; commit; push.
