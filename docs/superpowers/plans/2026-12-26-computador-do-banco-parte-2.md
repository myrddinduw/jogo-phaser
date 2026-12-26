# Computador do banco (AuroraOS), Parte 2 — Portal de Dados e missões de dados — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> Executado por agentes (um por task, em worktrees isoladas sobre o branch `computador-banco`, a partir de b354dd8),
> coordenado numa sessão. TDD em cada task: teste primeiro, ver falhar pelo motivo certo, implementar o mínimo, ver passar.

**Goal:** A primeira promoção abre de verdade o Portal de Dados: uma trilha própria de 5 missões de dados (pedido de
acesso, painel que caiu, coluna renomeada, validar a carga, conciliação), com etapas de SQL ou de escolha, jogável no
site, no celular (etapas de escolha no modo leve) e no AuroraOS (janelas Portal de Dados, Pipeline e Servidor), sobre
tabelas novas do Aurora com prefixo de camada.

**Architecture:** A missão é um `Case` (tipo `investigacao`, `distrito: 0`, id `m-NN`) lido de `content/missoes/*.yaml`
por `parseMissao` e carregado à parte (`allMissoes`): não entra em `allCases()`, então domínio, desbloqueio, Sessão de
hoje e revisão espaçada não mudam. A única mudança de formato é a etapa `escolha` (`schema.ts`, `etapas.ts`); a
`CaseScreen` joga as duas espécies de etapa. O Aurora ganha 9 tabelas no fim (`plantarMissoes`, sorteio próprio), e as
janelas novas do AuroraOS são apresentação: o Portal é catálogo + chamados, o Pipeline é a esteira das etapas com a
`CaseScreen` embaixo, o Servidor é o Terminal com o selo do ambiente e as tabelas por camada.

**Tech Stack:** React 19, Vite 8, TS, Vitest (node, sem DOM), DuckDB-WASM (eh), CodeMirror, Playwright 1.63 (`chromium` e
`_electron`), Electron 45.8.2 (sem mudança), GitHub Actions (sem mudança de passos).

**Spec:** `docs/superpowers/specs/2026-12-26-computador-do-banco-design.md` (§6 fase 3, §7 missões, §5 fotos 14, 15 e
16 em `docs/superpowers/specs/img/auroraos/`). Modelo de formato: `docs/superpowers/plans/2026-12-26-computador-do-banco-parte-1.md`.
Pesquisa: `docs/superpowers/research/2026-12-26-dados-num-banco.md` (§1.3 camadas, §1.5 pedido de acesso, §1.7
mascaramento, §1.8 regras de qualidade e conciliação, §4 rotinas). Fora desta parte: D4–D7, pandas, estatística, ML,
Supabase no app, atualização automática, assinatura de código.

## Global Constraints
- Celular e site continuam como estão: `npm run e2e` (smoke, trilha, os) verde sem afrouxar asserção antiga; o modo
  leve não baixa `.wasm` nem carrega DuckDB, editor, Phaser ou o pacote do AuroraOS, também nas telas de missão.
- **Aurora só cresce**: as 10 tabelas de hoje (D1–D3) ficam byte a byte iguais nas sementes 1 e 2 (hash novo em
  `tests/aurora.test.ts`); as 9 tabelas novas vêm depois, com sorteio próprio, e todo nome começa por um prefixo de
  `CAMADAS` (`bruta_`, `tratada_`, `analitica_`, `controle_`). Nada de esquema com ponto: guarda, runner e
  portabilidade não mudam.
- **Missões são trilha própria**: sem nivelamento, sem chefe, sem a regra de 3 casos por conceito, fora de
  `allCases()`, fora da revisão espaçada (`ehIdDeMissao`) e da Sessão de hoje como item; conceitos só de cartões que já
  existem (`content/conceitos/d1–d3.yaml`).
- SQL das missões = SQL dos distritos 1–3: sem subconsulta, CTE, `SELECT *`, vírgula no FROM, USING, NATURAL, RIGHT,
  FULL, SEMI/ANTI; JOIN sempre com `ON` e apelidos; `ORDER BY` com desempate; nada que `portabilityNotes` marque.
- **Fatos**: nenhum número de norma, artigo, resolução ou prazo em texto de missão, catálogo ou janela (pode citar
  "LGPD" pelo nome e descrever a prática: mínimo necessário, finalidade, dado pessoal só com justificativa, conciliar
  antes de enviar). O teste de missões recusa `art.`, `artigo`, `resolução`, `circular`, `lei nº`.
- Todo número de história, pergunta, pista, opção e explicação de missão bate com a semente 1 e tem linha em
  `tests/missoes-lote1.test.ts` ou `tests/missoes-lote2.test.ts`; padrão plantado conferido nas sementes 1 e 2; etapa de
  SQL com anti-decoreba (cópia VALUES da base A falha na B).
- Desbloqueio único: `missoesAbertas(p, cases)` (fase da carreira ≥ 3, isto é, D3 dominado + d3-18 resolvido). Vale
  no site, no celular e no AuroraOS, **sem depender da conversa de promoção**.
- Texto em pt-BR, "você", sem flexão de gênero; remetentes são áreas/equipes, nunca pessoas com nome; números com
  vírgula decimal no texto.
- Opções embaralhadas com `ordemDasOpcoes` (as etapas de escolha entram como conjunto em `tests/embaralhamento.test.ts`);
  nos e2e, tocar nas opções pelo texto.
- Janela nova = `src/os/apps/<tipo>.tsx` + `TIPOS_JANELA` + `APPS` + ícone; CSS próprio `os-<tipo>-…` só com as
  variáveis de `variaveisDoTema`; cor fixa nova em `src/ui/*.css` precisa de substituta em `CORES_FIXAS`.
- Componentes React sem teste unitário (Vitest sem DOM): toda decisão vira função pura testada; a tela é conferida no
  e2e (C1).
- Antes do commit: `npx vitest run` (timeout 300 s) e `npm run typecheck`; quem mexe em `src/ui` ou `src/os` também
  `npm run build`. Commits em português com as linhas de coautoria da sessão; sem push (o coordenador integra a onda,
  empurra e confere o CI). Sem `node_modules`: `ln -s /home/user/jogo-phaser/node_modules node_modules` (nunca em commit).

## Review Focus
Cinco situações que o desenho não detalha e que podem morder quem joga; cada uma tem teste na task dona:
1. **Errar duas vezes uma etapa de escolha no meio da missão** (a `ChoiceChallenge` revela a resposta). Esperado: a
   missão **não** fica resolvida nem perde o progresso; a resposta e a explicação aparecem, conta como erro e a etapa
   seguinte abre. Só na última etapa a revelação encerra (1 ★, como nos casos de escolha). Testes: A1
   (`desfechoDaEntrega`), C1 (e2e no Pipeline).
2. **Sair no meio e voltar por outro caminho** (fechar o Pipeline, abrir pelo Correio, pelo Portal ou por `#/missao/…`;
   recarregar). Esperado: volta na etapa em que parou, com as dicas abertas, e a esteira mostra a mesma etapa. Testes:
   A1 (`ouvirEtapas`), B5 (`esteiraDaMissao`), C1 (e2e fecha e reabre).
3. **Celular com missão que mistura SQL e escolha.** Esperado: a lista marca "📌 para o computador", a missão mostra o
   aviso sem baixar `.wasm`; a missão só de escolha joga inteira no modo leve. Testes: A1 (`isMobileFriendly`,
   `resumoDasMissoes`), C1 (e2e celular confere os `.wasm` baixados).
4. **Progresso com missões indo e vindo** (exportar/importar `DD1.`, mesclar com outro aparelho, progresso antigo sem
   missões, recarregar com missões resolvidas). Esperado: registro e estrelas da missão sobrevivem; nenhuma missão
   aparece na revisão, na Agenda ou na Sessão de hoje como revisão (nem pela migração `migrarRevisoes`). Testes: A3
   (`recordResult`, `migrarRevisoes`), C1 (integração exporta e importa).
5. **Link direto antes da promoção** (`#/missao/m-03`, `#/missoes`, ícone do Portal) no site, no celular e no
   AuroraOS. Esperado: mostra o que falta para abrir o Portal (conceitos do D3 e o chefe), nunca a missão nem tela
   branca; id desconhecido diz "Missão não encontrada". Testes: A3 (`comoAbrirMissoes`), B3 (`estadoDaTelaDeMissao`),
   C1 (e2e site e AuroraOS sem progresso).

---

## Onda A (A1 a A4 em paralelo; donos de arquivos distintos)

Arquivos com dois donos na onda, em trechos diferentes (o coordenador junta; conflito, se houver, é de linha vizinha):
`src/os/arquivos/tabelas.ts` (A1 troca `consultasDoCaso`; A2 acrescenta a chave `4` de `TABELAS_POR_ANDAR`) e
`tests/os/arquivos.test.ts` (A1 só a fixture de etapas; A2 o resto) e `tests/os/ponte.test.ts` (A3 só o teste de
`APPS`; A4 acrescenta os testes de `acaoDaPonte`).

### Task A1: formato das missões (etapa de escolha), carregamento, rotas e resumo
**Files:** Modify `src/content/schema.ts`, `src/content/index.ts`, `src/ui/etapas.ts`, `src/ui/logic.ts` (só
`errosToleradosDoDesafio`), `src/app/router.ts`, `src/app/tituloTela.ts`, `src/os/arquivos/tabelas.ts` (só
`consultasDoCaso`), `tests/schema.test.ts`, `tests/etapas.test.ts`, `tests/uiLogic.test.ts`, `tests/router.test.ts`,
`tests/tituloTela.test.ts`, `tests/content.test.ts`, `tests/d2-lote3.test.ts`, `tests/d3-lote3.test.ts`,
`tests/os/arquivos.test.ts` (só a fixture de etapas). Create `src/progress/missoes.ts`, `tests/missoesResumo.test.ts`,
`content/missoes/.gitkeep`.

**Interfaces:**
- Produces (`schema.ts`):
  ```ts
  export interface EtapaSql { tipo: 'sql'; titulo?: string; pergunta: string; consultaOficial: string; correcao: CompareRules }
  export interface EtapaEscolha { tipo: 'escolha'; titulo?: string; pergunta: string; opcoes: string[]; resposta: number; porQue: PorQue; explicacao: string }
  export type Etapa = EtapaSql | EtapaEscolha;
  export const AMBIENTES = ['portal', 'homologacao'] as const;
  export type Ambiente = (typeof AMBIENTES)[number];
  export const ROTULO_AMBIENTE: Record<Ambiente, string> = { portal: 'PORTAL DE DADOS', homologacao: 'HOMOLOGAÇÃO' };
  export interface Missao { remetente: string; ambiente: Ambiente; chamado: string }
  // Case ganha: missao?: Missao
  export function parseMissao(text: string, file: string): Case;
  ```
  YAML da etapa: sem `tipo` (ou `tipo: sql`) é a etapa de hoje; `tipo: escolha` exige `pergunta`, `opcoes` (≥ 2,
  distintas), `resposta`, `explicacao` e aceita `por_que` (mesma regra de `parsePorQue`); `titulo` opcional em qualquer
  etapa, até 24 caracteres. Etapa de escolha só vale em caso com `chamado` (mensagem: `etapa N: etapa de escolha só vale
  em missão (content/missoes)`). `remetente`, `ambiente`, `chamado`: os três ou nenhum (`missão precisa de remetente,
  ambiente e chamado`); `ambiente` em `AMBIENTES`; `chamado` casa `/^CH-\d{4}$/`. `parseMissao` = `parseCase` mais:
  id `/^m-\d{2}$/`, `distrito: 0`, tipo `investigacao`, `missao` presente, 2 ou mais etapas, `area` escrita no YAML.
  `isMobileFriendly(c)` também é verdadeiro para investigação com etapas e todas `escolha`.
- `content/index.ts`: `allMissoes(): Case[]` (glob `/content/missoes/*.yaml`, `parseMissao`, ordenado por `ordem`;
  pasta vazia → `[]`), `missaoById(id: string): Case | undefined`. `allCases()` não muda (o glob `/content/d*/` já
  deixa `missoes/` de fora).
- `etapas.ts`:
  - `etapasDoCaso` devolve `{ tipo: 'sql', … }` no caso sem etapas.
  - `casoDaEtapa(c, i)`: etapa SQL como hoje; etapa de escolha devolve `{ ...c, id: \`${c.id}-e${i + 1}\`, tipo:
    'logica', pergunta, opcoes, resposta, porQue, pedirConfianca: false, tempoLimite: undefined }` (o id muda só para a
    semente do embaralhamento; a tela grava sempre no `c.id` original).
  - `desfechoDaEntrega(atual: number, total: number, e: { correto: boolean; revelado?: boolean }): { etapa: number;
    resolvido: boolean; avancou: boolean; gravar: 'nada' | 'erro' | 'acerto' | 'revelado' }` — errado: `erro`, fica;
    revelado antes da última: `erro` e avança; revelado na última: `revelado`, resolve; certo antes da última: `nada`,
    avança; certo na última: `acerto`, resolve. `avancarEtapa` continua exportada.
  - `consultasDasEtapas(c: Pick<Case, 'etapas'>): string[]` (só as etapas SQL).
  - `ouvirEtapas(id: string, fn: () => void): () => void` — chamada por `guardarEtapa` e `esquecerEtapa` daquele id
    (o Pipeline redesenha a esteira sem prop nova na `CaseScreen`).
- `logic.ts`: `errosToleradosDoDesafio` com etapas = `ENTREGAS_ERRADAS_TOLERADAS × (etapas SQL)`; só escolha → 0
  (d2-14 e d3-15 seguem com 4).
- `router.ts`: `Route` + `{ name: 'missoes' }` (`#/missoes`) e `{ name: 'missao'; id: string }` (`#/missao/<id>`);
  `rotaDoCaso(c: Pick<Case, 'id' | 'missao'>): Route` (missão → `missao`, senão `caso`). `tituloTela`: `'Missões de
  dados'` e `` `Missão ${id}` ``.
- `src/progress/missoes.ts`:
  ```ts
  export interface ResumoMissao { id: string; ordem: number; titulo: string; chamado: string; remetente: string; ambiente: Ambiente;
    etapas: number; estado: 'nova' | 'resolvida'; estrelas: 0 | 1 | 2 | 3; paraComputador: boolean }
  export function resumoDasMissoes(p: Progress, missoes: Case[], light: boolean): ResumoMissao[];   // por ordem; paraComputador = light && !isMobileFriendly
  export function proximaMissao(p: Progress, missoes: Case[], light: boolean): ResumoMissao | null; // 1ª nova e jogável no aparelho
  ```

- [ ] **Step 1: testes que falham.**
  - `tests/schema.test.ts` (`describe('missões')`, fixtures em texto como as de hoje): `'etapa de escolha lida com
    opções, resposta, por_que e explicação'`; `'etapa sem tipo é SQL'`; `'escolha fora de missão é recusada'`
    (`toThrow(/só vale em missão/)`); `'escolha sem explicação, com opção repetida ou resposta fora das opções é
    recusada'`; `'título de etapa com mais de 24 caracteres é recusado'`; `'remetente sem chamado é recusado'`;
    `'parseMissao exige id m-NN, distrito 0, área no YAML e 2 etapas'`; `'ambiente fora da lista é recusado'`;
    `'ROTULO_AMBIENTE usa os selos de FASES'` (`portal` = selo da fase 3, `homologacao` = da fase 2);
    `'isMobileFriendly: missão só de escolha sim, missão com uma etapa SQL não'`.
  - `tests/etapas.test.ts`: `'casoDaEtapa de escolha vira logica sem confiança nem tempo, com id próprio'`;
    `'desfechoDaEntrega'` (as cinco linhas do bloco Interfaces); `'ouvirEtapas avisa ao guardar e ao esquecer só o id
    ouvido e para de avisar depois de desligar'`; `'consultasDasEtapas pula as escolhas'`.
  - `tests/uiLogic.test.ts`: `'tolerância: 2 por etapa SQL; etapas de escolha não somam'` (2 SQL + 1 escolha → 4; só
    escolha → 0; d2-14 → 4).
  - `tests/router.test.ts`: `#/missoes` e `#/missao/m-02` ida e volta; `rotaDoCaso` com e sem `missao`.
    `tests/tituloTela.test.ts`: os dois títulos.
  - `tests/missoesResumo.test.ts` (missões de fixture com `parseMissao`): `'resumo na ordem, com estado e estrelas do
    registro'`; `'no celular, missão com SQL fica paraComputador'`; `'proximaMissao pula resolvidas e, no celular, as
    de computador; null quando acabou'`; `'allMissoes com a pasta vazia devolve []'`.
- [ ] **Step 2:** `npx vitest run tests/schema.test.ts tests/etapas.test.ts tests/uiLogic.test.ts tests/router.test.ts
  tests/tituloTela.test.ts tests/missoesResumo.test.ts` — FAIL pelos motivos esperados.
- [ ] **Step 3: implementar.** Ajuste os usos de `e.consultaOficial` sobre a união (`consultasDasEtapas` ou filtro
  `tipo === 'sql'`) em `tabelas.ts`, `tests/content.test.ts`, `tests/d2-lote3.test.ts`, `tests/d3-lote3.test.ts` e na
  fixture de `tests/os/arquivos.test.ts` (`tipo: 'sql'`). A `CaseScreen` não muda aqui (B3).
- [ ] **Step 4:** `npx vitest run && npm run typecheck && npm run build` — PASS.
- [ ] **Step 5: commit** — "Missões: etapa de escolha, formato da missão, rotas e resumo".

### Task A2: tabelas novas do Aurora (camadas), dicionário e Arquivos
**Files:** Create `src/data/camadas.ts`, `tests/camadas.test.ts`. Modify `src/data/aurora.ts` (só acrescenta
`plantarMissoes` no fim e a chamada no `return`), `tests/aurora.test.ts`, `src/os/arquivos/dicionario.ts`,
`src/os/arquivos/tabelas.ts` (só a chave `4` de `TABELAS_POR_ANDAR`), `tests/os/arquivos.test.ts` (afirmações e
`andarDaTabela`).

**Interfaces:**
- Produces (`src/data/camadas.ts`):
  ```ts
  export type IdCamada = 'bruta' | 'tratada' | 'analitica' | 'controle';
  export interface Camada { id: IdCamada; prefixo: string; nome: string; medalhao: 'bronze' | 'prata' | 'ouro' | null; resumo: string }
  export const CAMADAS: readonly Camada[];          // nesta ordem:
  //  bruta_     'Bruta'      bronze 'Como chegou da fonte, sem tratamento.'
  //  tratada_   'Tratada'    prata  'Validada e padronizada.'
  //  analitica_ 'Analítica'  ouro   'Pronta para painel e relatório.'
  //  controle_  'Controle'   null   'Registro das cargas: o que rodou, quando e quantas linhas.'
  export function camadaDaTabela(nome: string): IdCamada | null; // null = tabela do banco de treinamento (sem prefixo)
  ```
- `aurora.ts`: `export const DATA_CARGA_PIX = '2024-12-16'`; `function plantarMissoes(seed: number, clientes: Table,
  contas: Table, compras: Table): Table[]` com `mulberry32(seed * 15485863 + 59)`, só lê as tabelas recebidas;
  `generateAurora` devolve as 10 de hoje e depois, nesta ordem, as 9 abaixo (colunas exatas; B1, B2, B4 dependem):

  | Tabela | Colunas | Conteúdo e padrões plantados |
  |---|---|---|
  | `tratada_clientes_contato` | `cliente_id INTEGER, segmento VARCHAR, uf VARCHAR, aceita_contato BOOLEAN` | um por cliente 1–294 (sem os duplicados), segmento por `SEGMENTO_LIMPO`, uf do cadastro, aceita com chance 0,6 |
  | `analitica_clientes_segmento` | `segmento VARCHAR, uf VARCHAR, clientes INTEGER, aceitam_contato INTEGER` | exatamente a contagem da anterior por segmento e uf (só grupos com cliente) |
  | `bruta_pix_carga` | `codigo_pix VARCHAR, conta_id INTEGER, data_movimento DATE, valor DECIMAL(12,2), canal VARCHAR` | arquivo da carga de `DATA_CARGA_PIX`: 380–460 linhas comuns (código `PIX-` + 6 caracteres sorteados, únicos; conta existente; data = `DATA_CARGA_PIX`; canal `app`/`internet`); em linhas distintas: 4–7 cópias idênticas de linhas comuns (uma delas copiada duas vezes), 3–5 com `data_movimento` = `2025-12-16`, 2–4 com `conta_id` acima do maior id de `contas` |
  | `analitica_pix_diario` | `data_referencia DATE, qtd_pix INTEGER, valor_total DECIMAL(12,2)` | 16 dias, 2024-12-01 a `DATA_CARGA_PIX`; `qtd_pix` = soma das `linhas` dos lotes `concluida` do dia em `controle_cargas` |
  | `controle_cargas` | `id INTEGER, tabela VARCHAR, data_referencia DATE, lote INTEGER, status VARCHAR, linhas INTEGER, data_carga DATE` | para `analitica_pix_diario`: lotes 1–5 por dia, `linhas` 1.900–2.100, `concluida`, `data_carga` = dia seguinte; em `DATA_CARGA_PIX`, 2 lotes sorteados `nao_executada` com 0 linhas; mais uma linha `tabela = 'bruta_pix_carga'`, lote 1, `parou_na_validacao`, `linhas` = total de `bruta_pix_carga` |
  | `bruta_recebimentos` | `id INTEGER, data_recebimento DATE, valor_bruto DECIMAL(12,2), tarifa DECIMAL(12,2), canal VARCHAR` | 250–350 recebimentos de 2024-12-01 a 2024-12-15 (`boleto`, `maquininha`, `pix_cobranca`), tarifa > 0 e < valor_bruto, em centavos (o layout antigo tinha só `valor`, já sem a tarifa) |
  | `bruta_razao_cartoes` | `id INTEGER, compra_id INTEGER, data_contabil DATE, tipo VARCHAR, valor DECIMAL(12,2)` | uma linha `compra` (data = `data_compra`, valor da compra) por compra `aprovada` de `cartoes_transacoes` em dezembro de 2024; depois 1–2 dessas compras ganham `estorno` em 2024-12-31 com valor negativo igual |
  | `tratada_parcelas` | `compra_id INTEGER, parcela INTEGER, valor DECIMAL(12,2)` | as mesmas compras, cada parcela = valor ÷ parcelas arredondado ao centavo (sem jogar o resto na última); estornos não entram |
  | `tratada_estornos` | `compra_id INTEGER, data_estorno DATE` | os estornos do razão, chegando à área em 2025-01-01 (dia seguinte) |

- `tabelas.ts`: `TABELAS_POR_ANDAR[4]` = as 9 tabelas, na ordem acima (abrem com `isDistrictUnlocked(4)`, a mesma
  regra das missões; B4 troca o rótulo do andar 4 por "Portal de Dados").

- [ ] **Step 1: travar o passado.** Com o código atual, antes de mexer, calcule
  `createHash('sha256').update(auroraToSql(generateAurora(s).slice(0, 10))).digest('hex')` para s = 1 e 2 e cole em
  `ANTES_MISSOES` no teste `'as 10 tabelas do D1–D3 não mudam com as missões (semente %i)'` (passa agora; continua
  passando no fim).
- [ ] **Step 2: testes que falham** em `tests/aurora.test.ts` (`describe('missões de dados')`, sementes 1 a 5 onde há
  sorteio): `'as 9 tabelas novas vêm depois das 10 antigas, com as colunas da tabela do plano'`; `'tratada_clientes_contato
  tem um cliente de 1 a 294 com segmento limpo'`; `'analitica_clientes_segmento é a contagem por segmento e uf'`;
  `'bruta_pix_carga planta cópias idênticas, datas em 2025-12-16 e contas inexistentes em linhas distintas, nas
  faixas'`; `'analitica_pix_diario: 16 dias, qtd = soma dos lotes concluídos, o último cai de 35% a 45% contra a média
  dos 15 anteriores'`; `'controle_cargas: 5 lotes por dia, só DATA_CARGA_PIX com 2 nao_executada, e a linha
  parou_na_validacao com o total da carga'`; `'bruta_recebimentos: tarifa entre zero e o valor bruto, datas de 1 a 15 de
  dezembro'`; `'razão, parcelas e estornos: uma compra por aprovada de dezembro, pelo menos 3 compras com soma das
  parcelas diferente do valor, 1–2 estornos em 2024-12-31 que chegam em 2025-01-01'`. Em `tests/camadas.test.ts`:
  `'camadaDaTabela pelo prefixo; tabela sem prefixo é null'`; `'as 10 antigas não têm camada e toda tabela nova tem'`.
  Em `tests/os/arquivos.test.ts`: `andarDaTabela('controle_cargas')` = 4 e, em `afirmacoes`, uma consulta por padrão
  que o dicionário cita (repetido em `bruta_pix_carga`, `data_movimento > DATE '2024-12-16'`, conta sem par,
  `nao_executada`, estorno com `data_estorno > data_contabil`).
- [ ] **Step 3:** `npx vitest run tests/aurora.test.ts tests/camadas.test.ts tests/os/arquivos.test.ts` — FAIL.
- [ ] **Step 4: implementar** `plantarMissoes` (comentário de cabeçalho com os padrões, como o do `plantarD3`), as 9
  entradas do `DICIONARIO` (sem algarismo; `PK` só em `id`, `FK` em `*_id`: `cliente_id` → clientes, `conta_id` →
  contas, `compra_id` → cartoes_transacoes; a descrição de `bruta_recebimentos` diz que o layout antigo trazia `valor`,
  o valor já sem a tarifa) e a chave `4`.
- [ ] **Step 5:** `npx vitest run` inteiro (quem mexe no Aurora roda tudo) e `npm run typecheck` — PASS.
- [ ] **Step 6: commit** — "Aurora: 9 tabelas das missões com prefixo de camada, sem mudar as antigas".

### Task A3: progresso, carreira e casca (missões fora da revisão, desbloqueio, janelas registradas)
**Files:** Modify `src/progress/model.ts`, `src/progress/carreira.ts`, `src/progress/desbloqueio.ts`,
`src/os/janelas/tipos.ts`, `src/os/apps.ts`, `src/os/icones.tsx`, `src/os/Mesa.tsx`, `src/os/AuroraOS.tsx`,
`tests/progress.test.ts`, `tests/carreira.test.ts`, `tests/os/ponte.test.ts` (só o teste de `APPS`). Create
`src/os/apps/portal.tsx`, `src/os/apps/pipeline.tsx`, `src/os/apps/servidor.tsx` (marcadores), `tests/os/mesa.test.ts`.

**Interfaces:**
- `model.ts`: `export const ehIdDeMissao = (id: string): boolean => /^m-\d{2}$/.test(id)`; `recordResult` grava o
  registro da missão mas não cria item de revisão; `migrarRevisoes` pula ids de missão.
- `desbloqueio.ts`: `textoComoAbrir(info: ComoAbrir, alvo?: { nome: string; feminino: boolean }): string` — sem `alvo`,
  igual a hoje.
- `carreira.ts`: `missoesAbertas(p: Progress, cases: Case[]): boolean` (= `faseDaCarreira ≥ 3`);
  `comoAbrirMissoes(p, cases): { aberto: boolean; texto: string; fracao: number }` a partir de
  `comoAbrirDistrito(4, …)` e `textoComoAbrir(info, { nome: 'Portal de Dados', feminino: false })`; aberto →
  `'O Portal de Dados está aberto.'`.
- `tipos.ts`: `TIPOS_JANELA` + `'portal', 'pipeline', 'servidor'`; `ParamsJanela.missao?: string`.
- `apps.ts`: `DefApp.soComMissoes?: true`; `portal: { titulo: 'Portal de Dados', icone: '🗄️', naMesa: true, encaixe:
  'max', soComMissoes: true }`, `pipeline: { titulo: 'Pipeline', icone: '🔀', … }`, `servidor: { titulo: 'Servidor de
  dados', icone: '🖧', … }`; `appsDaMesa(missoes: boolean): TipoJanela[]` (os `naMesa`, sem os `soComMissoes` quando
  `missoes` é falso, na ordem de `TIPOS_JANELA`).
- `icones.tsx`: traços próprios para `portal` (cilindro), `pipeline` (três nós ligados) e `servidor` (dois gabinetes).
- `Mesa`: prop `tipos: TipoJanela[]` no lugar de `DA_MESA`; `AuroraOS` passa
  `appsDaMesa(missoesAbertas(progress, cases))`.
- Marcadores `apps/portal|pipeline|servidor.tsx`: `export default` com `PropsConteudoJanela` mostrando
  `<div className="os-janela-aviso"><p><strong>Esta janela abre com o Portal de Dados.</strong></p></div>` (B4 e B5
  trocam pelo conteúdo).

- [ ] **Step 1: testes que falham.** `tests/progress.test.ts`: `'missão resolvida grava estrelas e não entra na
  revisão'`; `'migrarRevisoes não cria revisão para missão resolvida'`; `'erro com Tenho certeza em missão não cria
  armadilha'`. `tests/carreira.test.ts`: `'missoesAbertas: falso sem o D3; verdadeiro com D3 dominado e d3-18, sem
  ver a promoção'`; `'comoAbrirMissoes: textos dos três casos'` (conceitos faltando + chefe; só o chefe; só conceitos)
  com `'Para abrir o Portal de Dados: …'` e o aberto; `'textoComoAbrir sem alvo continua igual'`.
  `tests/os/mesa.test.ts`: `'sem missões a mesa não mostra Portal, Pipeline e Servidor; com missões mostra, na ordem'`;
  `'nivelamento e promocao nunca vão para a mesa'`. `tests/os/ponte.test.ts`: o teste de `APPS` com os 3 novos.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** `npx vitest run && npm run typecheck && npm run build`
  PASS (o teste de integração exige um arquivo por tipo: os marcadores cumprem).
- [ ] **Step 5: commit** — "Missões fora da revisão, desbloqueio do Portal e janelas novas registradas".

### Task A4: pendências da Parte 1 (Voltar do navegador, rolagem, actions por SHA)
**Files:** Modify `src/os/ponteDeRotas.ts` (só `acaoDaPonte`), `src/os/usePonteDeRotas.ts`, `tests/os/ponte.test.ts`
(testes novos de `acaoDaPonte`), `tests/os/rolagem.test.ts`, `.github/workflows/desktop.yml`, `tests/desktop.test.ts`.

**Interfaces:**
- `acaoDaPonte(hash: string, comeco: boolean, evento: 'hashchange' | 'popstate' = 'hashchange'): AcaoDaPonte | null` —
  novo: `popstate` com `#/os` (Voltar entre duas entradas `#/os`, que não dispara `hashchange`) → `{ tipo: 'sessao' }`;
  `popstate` com outro hash → `null` (o `hashchange` daquele hash já atende). `usePonteDeRotas` escuta também
  `popstate` e chama `acaoDaPonte(location.hash, false, 'popstate')`.
- Workflow: `uses:` fixado por SHA com a versão em comentário. Conferidos em 26/12 com `git ls-remote
  https://github.com/actions/<repo> refs/tags/v4` (tags leves, apontam para o commit): `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4 (v4.4.0)`,
  `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4 (v4.4.0)`,
  `actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4 (v4.6.2)`. Rode o mesmo comando de novo antes
  de colar; se algum SHA mudou ou o comando falhar, use o que ele devolver ou deixe aquela linha como está e diga no
  commit (nada de SHA chutado).

- [ ] **Step 1: testes que falham.** `tests/os/ponte.test.ts`: `'Voltar do navegador entre duas entradas #/os mostra a
  Sessão de hoje'`; `'popstate com hash de janela não age (o hashchange já atendeu)'`; os testes antigos continuam.
  `tests/os/rolagem.test.ts` (`window` falso: `{ scrollTo: espião, document: { querySelectorAll } }`): `'pedido de topo
  zera as áreas marcadas da janela ativa e chama o scrollTo original'`; `'rolar para outro lugar só repassa'`;
  `'desfazer devolve o scrollTo original; desfazer duas vezes não quebra'`. `tests/desktop.test.ts`: `'workflow do
  desktop: actions fixadas por SHA de 40 caracteres'` (todo `uses:` casa `/@[0-9a-f]{40}\b/`).
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** `npx vitest run tests/os tests/desktop.test.ts && npm
  run typecheck` PASS.
- [ ] **Step 5: commit** — "AuroraOS: Voltar do navegador mostra a Sessão de hoje; teste da rolagem; actions por SHA".

## Onda B (depois de A1–A4 integradas; B1 a B5 em paralelo)

O coordenador junta B1 antes de B2 (o teste geral de B1 cobre as missões que existirem; a contagem exata de 5 fica em
B2). B3, B4 e B5 não dependem do conteúdo para compilar; a tela com missões de verdade é conferida em C1.

### Task B1: missões m-01 a m-03 e testes gerais de missão
**Files:** Create `content/missoes/01-pedido-de-acesso.yaml`, `content/missoes/02-painel-que-caiu.yaml`,
`content/missoes/03-coluna-renomeada.yaml`, `tests/missoes.test.ts`, `tests/missoes-lote1.test.ts`,
`tests/node/decoreba.ts`. Modify `tests/content.test.ts` (passa a importar `copiaDecorada` de `tests/node/decoreba.ts`),
`tests/embaralhamento.test.ts` (conjunto "etapas de escolha das missões"), `content/missoes/.gitkeep` (apagar).

**Interfaces:**
- Consumes: `parseMissao`, `allMissoes`, `consultasDasEtapas`, `casoDaEtapa` (A1); as 9 tabelas e `DATA_CARGA_PIX`
  (A2); `createNodeRunner` (`tests/node/duckNode.ts`).
- Produces: `tests/node/decoreba.ts` — `copiaDecorada(sql: string, a: { columns: string[]; rows: (string | null)[][] }):
  string` (o corpo de hoje do `content.test.ts`, recebendo a consulta em vez do caso); B2 usa.
- Conteúdo (os números saem da semente 1 e vão para o lote; textos curtos: história até 5 frases, pergunta até 2):

  | id · arquivo | área · remetente · ambiente · chamado | conceitos | etapas (titulo: espécie) | o que ensina |
  |---|---|---|---|---|
  | m-01 · pedido de acesso | marketing · "Marketing · Campanhas" · portal · CH-1201 | select-colunas | "Resposta ao pedido": escolha · "Tabela certa": escolha · "Colunas do pedido": escolha | Marketing pede CPF aberto, nome e telefone para uma campanha: negar o CPF e pedir só o necessário; `analitica_clientes_segmento` (ouro) para dimensionar, `tratada_clientes_contato` com `cliente_id` e só quem `aceita_contato` para enviar; camada bruta não é para relatório. Toda missão só de escolha: joga no celular |
  | m-02 · painel que caiu | transacoes · "Produtos · Pix" · portal · CH-1202 | group-by, where-filtros | "Lotes por dia": SQL (por `data_referencia`, lotes `concluida` e soma de linhas em `controle_cargas` da `analitica_pix_diario`) · "Lotes que faltaram": SQL (lote, status e `data_carga` dos não concluídos de `DATA_CARGA_PIX`, por lote) · "Resposta à área": escolha | o painel caiu cerca de N% (número da semente 1) porque 2 lotes da madrugada não rodaram: não houve queda real; pedir o reprocessamento e avisar que o dia está incompleto |
  | m-03 · coluna renomeada | engenharia · "Tesouraria · Recebimentos" · homologacao · CH-1203 | group-by, agregacao | "Consulta nova": SQL (total líquido por `data_recebimento` com `SUM(valor_bruto - tarifa)`, por dia) · "Para não quebrar de novo": escolha | a consulta antiga (`SUM(valor)`, citada numa pista em uma linha) quebrou porque a fonte trocou `valor` por `valor_bruto` e `tarifa`; trocar só o nome dá o bruto, não o líquido; combinar com a área dona o formato da tabela e um teste que avisa antes da carga quando uma coluna some ou muda |

- [ ] **Step 1: testes gerais que falham** (`tests/missoes.test.ts`, valem para toda missão de `allMissoes()`):
  - formato: `'tem missões'` (≥ 1); `'ids m-NN únicos, ordem = número do id e do arquivo, chamados únicos'`; `'todo conceito tem cartão'`;
    `'toda etapa tem título; pelo menos uma missão só de escolha (celular)'`; `'escolha: opções distintas e por_que de
    cada opção errada'`.
  - SQL (bases A, B e A embaralhada, como em `content.test.ts`): `'%s etapa %i roda nas sementes 1 e 2 com linhas'`;
    `'%s etapa %i: resultado estável com outra ordem física'`; `'%s etapa %i: cópia decorada passa na A e falha na B'`;
    `'%s etapa %i: só SQL dos distritos 1–3'` (regex `proibido` do `d3-lote3` + `\bwith\b` + `select\s+\*`; todo JOIN
    com `ON`) e `portabilityNotes(sql, { ignorar: ['limit'] })` vazio.
  - texto: `'nenhum texto cita norma, artigo ou prazo'` (`/\b(art\.|artigo|resolu[çc][ãa]o|circular|lei n)/i` em
    história, pergunta, pistas, dicas, etapas, opções, por_que e explicações); `'texto sem flexão de gênero'` (regex do
    `d3-lote3`); `'tabelas com prefixo de camada citadas no texto existem no Aurora'`.
- [ ] **Step 2:** `npx vitest run tests/missoes.test.ts` — falha por falta de missões ("tem missões" espera ≥ 1).
- [ ] **Step 3: escrever os 3 YAML** e `tests/missoes-lote1.test.ts` (padrão do `d3-lote*.test.ts`): cada número dos
  textos com a consulta que o confere na semente 1 (ex.: a queda do m-02 = `round(100 × (1 − qtd do último dia ÷ média
  dos 15 anteriores))`); `'m-02: os lotes não concluídos mudam entre as sementes 1 e 2'`; `'m-03: SUM(valor_bruto) dá
  outro resultado que a consulta oficial nas duas sementes'` e `'a consulta antiga da pista falha com coluna
  inexistente'` (`rejects.toThrow`); `'m-01: as tabelas e colunas das opções certas existem; cpf não existe em
  tratada_clientes_contato'`.
- [ ] **Step 4:** `npx vitest run` inteiro (embaralhamento incluso) e `npm run typecheck` — PASS.
- [ ] **Step 5: commit** — "Missões de dados: pedido de acesso, painel que caiu e coluna renomeada".

### Task B2: missões m-04 e m-05
**Files:** Create `content/missoes/04-validar-a-carga.yaml`, `content/missoes/05-conciliacao.yaml`,
`tests/missoes-lote2.test.ts`.

**Interfaces:** Consumes `copiaDecorada` (`tests/node/decoreba.ts`, B1), A1, A2.

  | id · arquivo | área · remetente · ambiente · chamado | conceitos | etapas | o que ensina |
  |---|---|---|---|---|
  | m-04 · validar a carga | engenharia · "Engenharia de Dados · Cargas" · portal · CH-1204 | having, qualidade-dados, anti-join | "Duplicados": SQL (`codigo_pix` e vezes, `HAVING COUNT(*) > 1`, por código) · "Datas impossíveis": SQL (linhas com `data_movimento` depois de `DATA_CARGA_PIX`, por código) · "Órfãs": SQL (LEFT JOIN `contas` com `IS NULL`, por código) · "Regra da carga": escolha | a carga parou na validação (`controle_cargas`); cópia idêntica: manter uma; data impossível e conta inexistente: quarentena e aviso à área dona, sem apagar nem carregar |
  | m-05 · conciliação | cartoes · "Contabilidade · Fechamento" · portal · CH-1205 | having, inner-join, cardinalidade | "Centavos": SQL (razão `compra` JOIN parcelas, `GROUP BY r.compra_id, r.valor HAVING SUM(p.valor) <> r.valor`, por compra) · "Estorno": SQL (estornos do razão JOIN `tratada_estornos` com `data_estorno > data_contabil`) · "Correção": escolha | a soma de dezembro da área não bate com o razão: centavos do arredondamento das parcelas (o resto vai na última) e estorno que entrou no dia seguinte (conciliar pela data contábil) |

- [ ] **Step 1: teste que falha** em `tests/missoes-lote2.test.ts`: `'as missões são m-01 a m-05, nesta ordem'`.
- [ ] **Step 2:** FAIL → **Step 3:** escrever os YAML e os números (diferença total de dezembro = soma dos centavos +
  estornos, conferida na semente 1; `'m-04: as três listas são disjuntas e mudam entre as sementes'`; `'m-05: a
  diferença total é a soma das duas causas nas sementes 1 e 2'`).
- [ ] **Step 4:** `npx vitest run && npm run typecheck` PASS. **Step 5: commit** — "Missões de dados: validar a carga
  e conciliação".

### Task B3: tela de missão (CaseScreen) e seção de Missões no site e no celular
**Files:** Modify `src/ui/CaseScreen.tsx`, `src/ui/ChoiceChallenge.tsx`, `src/ui/Home.tsx`, `src/ui/SessaoDeHoje.tsx`,
`src/app/App.tsx`, `src/ui/styles.css` (só seções novas). Create `src/ui/missoes/MissoesScreen.tsx`,
`src/ui/missoes/MissaoScreen.tsx`, `src/ui/missoes/telaDeMissao.ts`, `tests/telaDeMissao.test.ts`.

**Interfaces:**
- Consumes: A1 (`casoDaEtapa`, `desfechoDaEntrega`, `missaoById`, `allMissoes`, `rotaDoCaso`, `resumoDasMissoes`,
  `proximaMissao`, `ROTULO_AMBIENTE`), A3 (`missoesAbertas`, `comoAbrirMissoes`).
- Produces: `telaDeMissao.ts` — `estadoDaTelaDeMissao(id: string, p: Progress, cases: Case[], missoes: Case[]):
  { tipo: 'missao'; missao: Case } | { tipo: 'trancada'; texto: string; fracao: number } | { tipo: 'desconhecida' }`
  (B5 reaproveita no Pipeline); `MissoesScreen({ light })` (`#/missoes`) e `MissaoScreen({ id, light })`
  (`#/missao/<id>`, embrulha `<CaseScreen key={id} id={id} light={light} />`).
- `CaseScreen`: procura `caseById(id) ?? missaoById(id)`. Com `c.missao`: cabeçalho `Missão {ordem} · {chamado} ·
  {remetente} · {ROTULO_AMBIENTE[ambiente]}`; "Missão resolvida!" no lugar de "Caso resolvido!"; sem cartão de conceito
  aberto antes (os botões 📘 ficam) e sem a linha de domínio; "Próxima missão →" para
  `routeToHash(rotaDoCaso(nextPlayableCase(c, allMissoes(), light)))`, e na última "Voltar às missões" (`#/missoes`);
  o "Próximo … para o celular" do aviso de computador também usa `rotaDoCaso`. Em etapas: decisão por
  `desfechoDaEntrega`; etapa de escolha joga `<ChoiceChallenge key={\`${c.id}-${etapa}-${tentativa}\`} c={cEtapa} …
  textoUltimaTentativa="Você tem mais uma tentativa. Se errar de novo, eu mostro a resposta e você segue para a próxima
  etapa." />`; o painel de etapa certa (ou revelada) mostra a opção certa e a `explicacao` da etapa; na tela final a
  "Solução oficial" lista as consultas das etapas SQL e, nas de escolha, "Decisão: <opção certa>"; revelação na última
  etapa usa `cEtapa.opcoes`/`porQue`. Casos de distrito: nada muda.
- `ChoiceChallenge`: prop opcional `textoUltimaTentativa?: string` (padrão = o texto de hoje).
- `Home`: seção "📨 Missões de dados" depois do Centro de Seleção: aberta → lista (`resumoDasMissoes`, chamado,
  remetente, estrelas, "📌 para o computador") com link `#/missao/<id>`; trancada e D3 aberto → `comoAbrirMissoes` com
  barra; antes disso, nada. `SessaoDeHoje`: com missões abertas e `proximaMissao`, uma linha "📨 Chamado aberto:
  {titulo} ({chamado})" com link `#/missao/<id>` (no AuroraOS a ponte leva ao Pipeline — B5).

- [ ] **Step 1: testes que falham** (`tests/telaDeMissao.test.ts`): `'sem progresso: trancada com o texto do Portal'`;
  `'id desconhecido: desconhecida'`; `'com o D3 dominado e d3-18: a missão, mesmo sem a promoção vista'`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run && npm run typecheck && npm run build` PASS; conferir à mão
  com `npm run dev` (fixture de progresso pelo console) que `#/missao/m-01` no modo leve não baixa `.wasm` (aba Rede).
- [ ] **Step 5: commit** — "Missões no site e no celular: seção própria, tela de missão e etapas de escolha".

### Task B4: AuroraOS — Portal de Dados, Servidor de dados e Arquivos
**Files:** Create `src/os/portal/catalogo.ts`, `src/os/portal/Portal.tsx`, `src/os/portal/portal.css`,
`src/os/servidor/Servidor.tsx`, `src/os/servidor/servidor.css`, `tests/os/portal.test.ts`. Modify
`src/os/apps/portal.tsx`, `src/os/apps/servidor.tsx` (trocam o marcador), `src/os/terminal/Terminal.tsx` (prop),
`src/os/terminal/rascunho.ts`, `tests/os/terminal.test.ts`, `src/os/arquivos/Arquivos.tsx`, `src/os/arquivos/tabelas.ts`
(`rotuloDoAndar`), `tests/os/arquivos.test.ts` (`rotuloDoAndar`).

**Interfaces:**
- Consumes: `CAMADAS`, `camadaDaTabela` (A2), `DICIONARIO` (A2), `missoesAbertas`, `comoAbrirMissoes`,
  `estadoDaCarreira` (A3), `resumoDasMissoes`, `allMissoes` (A1), `auroraSchema`.
- Produces (`catalogo.ts`):
  ```ts
  export type Classificacao = 'publica' | 'interna' | 'confidencial';
  export interface EntradaCatalogo { tabela: string; camada: IdCamada; dono: string; classificacao: Classificacao;
    atualizacao: string; origem: string[]; sensiveis: string[]; missao?: string }
  export const CATALOGO: Record<string, Omit<EntradaCatalogo, 'tabela' | 'camada'>>;  // uma entrada por tabela com camada
  export function catalogoPorCamada(): Record<IdCamada, EntradaCatalogo[]>;
  export function acessoDaTabela(e: EntradaCatalogo, p: Progress): 'leitura' | 'solicitar';  // confidencial com missão não resolvida → solicitar
  ```
  `tratada_clientes_contato`: confidencial, `missao: 'm-01'`, sensíveis `cliente_id`; demais: pública ou interna; `origem`
  em nomes do Aurora (ex.: `analitica_pix_diario` ← `controle_cargas`; `tratada_parcelas` ← `cartoes_transacoes`);
  `atualizacao` em texto sem algarismo ("diária, de madrugada"). O acesso é narrativa: o Servidor e o Terminal leem
  tudo.
- Portal (foto 14, sem copiar números dela): sem `missoesAbertas` → `comoAbrirMissoes().texto` com barra. Aberto:
  coluna das camadas (nome, medalhão, contagem, `resumo`) e "Chamados"; lista da camada (Tabela, Dono, Atualização,
  Classificação, Seu acesso); painel da tabela (descrição e colunas do `DICIONARIO`, linhagem `origem → tabela`, colunas
  sensíveis, botões "Abrir no Servidor" → `abrir('servidor', { tabela })` e, se `solicitar`, "Solicitar acesso" →
  `abrir('pipeline', { missao })`). "Chamados" lista `resumoDasMissoes` e abre `abrir('pipeline', { missao: id })`.
  Ação principal ("Abrir no Servidor") na barra da janela.
- Servidor (foto 16, sem cota nem bytes lidos): faixa com `estadoDaCarreira(...).selo` e "Servidor de dados · só
  consultas (SELECT e WITH): nada do que você roda altera tabelas. Dados fictícios."; `<Terminal {...props}
  chaveRascunho="detetive.os.servidor" />` e, ao lado, "Tabelas por camada" (`CAMADAS` na ordem, depois "Banco de
  treinamento"), cada tabela em `<details>` com as colunas; `params.tabela` abre a dela. Trancado como o Portal.
- `rascunho.ts`: `lerRascunho(kv, chave = CHAVE_RASCUNHO)`, `guardarRascunho(kv, sql, chave = CHAVE_RASCUNHO)`;
  `Terminal` ganha `chaveRascunho?: string`.
- `tabelas.ts`: `rotuloDoAndar(n: number): string` (`4` → `'Portal de Dados'`, senão `` `Andar ${n}` ``); Arquivos
  usa no título do grupo e no aviso de trancada ("Esta tabela abre com o Portal de Dados.").

- [ ] **Step 1: testes que falham** (`tests/os/portal.test.ts`): `'CATALOGO tem exatamente as tabelas com camada do
  Aurora'`; `'origem cita tabelas que existem; sensíveis são colunas da tabela'`; `'textos do catálogo sem algarismo e
  sem citar norma'`; `'catalogoPorCamada segue CAMADAS e não deixa tabela de fora'`; `'acessoDaTabela: solicitar até
  resolver a missão do pedido, depois leitura; pública sempre leitura'`. `tests/os/terminal.test.ts`: `'rascunho com
  chave própria não mistura com o do Terminal'`. `tests/os/arquivos.test.ts`: `'rotuloDoAndar'`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run && npm run typecheck && npm run build` PASS.
- [ ] **Step 5: commit** — "AuroraOS: Portal de Dados com catálogo por camada e Servidor de dados".

### Task B5: AuroraOS — Pipeline, chamados no Correio, promoção e ponte das rotas novas
**Files:** Create `src/os/pipeline/esteira.ts`, `src/os/pipeline/Pipeline.tsx`, `src/os/pipeline/pipeline.css`,
`src/os/correio/chamados.ts`, `tests/os/pipeline.test.ts`. Modify `src/os/apps/pipeline.tsx` (troca o marcador),
`src/os/correio/caixa.ts` (só o tipo `Pasta` e `filtrarPasta`), `src/os/correio/Correio.tsx`, `src/os/correio/correio.css`,
`src/os/promocao/roteiro.ts`, `src/os/promocao/Promocao.tsx`, `src/os/ponteDeRotas.ts` (só `pedidoDaRota`),
`tests/os/correio.test.ts`, `tests/os/promocao.test.ts`, `tests/os/ponte.test.ts` (rotas novas).

**Interfaces:**
- Consumes: A1 (`etapasDoCaso`, `etapaGuardada`, `ouvirEtapas`, `allMissoes`, `missaoById`, `resumoDasMissoes`,
  `ROTULO_AMBIENTE`), A3 (`missoesAbertas`), B3 (`estadoDaTelaDeMissao`, `CaseScreen` com missões — só em execução; a
  compilação não depende de B3).
- Produces:
  ```ts
  // esteira.ts
  export type EstadoCartao = 'feita' | 'atual' | 'pendente';
  export interface CartaoEsteira { n: number; titulo: string; especie: 'Consulta' | 'Decisão'; estado: EstadoCartao }
  export function esteiraDaMissao(m: Case, etapaAtual: number, resolvida: boolean): CartaoEsteira[];
  // chamados.ts
  export interface Chamado { missaoId: string; chamado: string; remetente: string; ambiente: Ambiente; assunto: string;
    previa: string; estado: 'novo' | 'resolvido'; estrelas: 0 | 1 | 2 | 3 }
  export function chamadosDoCorreio(p: Progress, missoes: Case[], abertas: boolean): Chamado[];  // [] trancado; prévia = primeiraFrase(historia)
  ```
  `Pasta` ganha `{ tipo: 'chamados' }` (`filtrarPasta` devolve `[]` de e-mails para ela).
- Pipeline (foto 15): sem `params.missao` → lista de chamados; com → `estadoDaTelaDeMissao` (trancada: texto; 
  desconhecida: "Missão não encontrada."); aberta: cabeçalho `{titulo} · {chamado} · {remetente}` com o selo do
  ambiente, a esteira (`esteiraDaMissao(m, etapaGuardada(m.id) ?? 0, !!records[m.id]?.solved)`, recalculada por
  `ouvirEtapas` e a cada mudança do progresso; missão já resolvida mostra "já resolvida: você pode jogar de novo") e
  embaixo `<CaseScreen key={m.id} id={m.id} light={false} />` numa área `data-rolagem-principal`.
- Correio: pasta "Chamados do Portal" (contagem de novos) só com missões abertas; `params.missao` mostra o chamado
  (remetente, `<chamado>@aurora.interno`, selo do ambiente, história) e o botão "Abrir no Pipeline →" →
  `abrir('pipeline', { missao })`. A missão não é jogada no Correio.
- `roteiro.ts`: `promocao-1.anuncio = 'O Portal de Dados abriu: lá você pede acesso a dados e atende os chamados das
  áreas.'`; `Promocao` mostra, no fim da `promocao-1`, o botão "Abrir o Portal de Dados" → `abrir('portal')`.
- `pedidoDaRota`: `missao` → `{ janela: 'pipeline', params: { missao: id } }`; `missoes` → `{ janela: 'portal',
  params: {} }`.

- [ ] **Step 1: testes que falham.** `tests/os/pipeline.test.ts`: `'esteira: etapas feitas, a atual e as pendentes,
  com título e espécie'`; `'missão resolvida: tudo feito'`; `'etapa guardada fora da faixa é ajustada'`.
  `tests/os/correio.test.ts`: `'chamados: vazio com missões trancadas; um por missão, com estado e estrelas'`;
  `'pasta chamados não lista e-mails de caso'`. `tests/os/promocao.test.ts`: `'promocao-1 anuncia o Portal aberto, sem
  "em breve"'`. `tests/os/ponte.test.ts`: `'#/missao/m-02 abre o Pipeline na missão; #/missoes abre o Portal'`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run && npm run typecheck && npm run build` PASS.
- [ ] **Step 5: commit** — "AuroraOS: Pipeline das missões, chamados no Correio e promoção que abre o Portal".

## Onda C

### Task C1: integração, e2e nos dois temas, fumaça do app e CLAUDE.md
**Files:** Modify `tests/os/integracao.test.ts`, `tests/e2e/smoke.cjs`, `tests/e2e/os.cjs`, `desktop/teste-fumaca.cjs`,
`scripts/screenshot.cjs`, `CLAUDE.md`.

- [ ] **Step 1: integração (Vitest):** `'missão resolvida sobrevive a exportar e importar e não vira revisão'`
  (`codigoDeProgresso` → `importarProgresso`; `reviews` sem `m-…`; `todaySession` e `reviewQueue` sem missões);
  `'todo link #/missao/<id> das telas aponta para missão que existe'` (ids de `allMissoes`); `'nenhum arquivo de src/os
  importa o mapa'` continua.
- [ ] **Step 2: e2e do site** (`smoke.cjs`; as respostas vêm dos YAML lidos com o pacote `yaml`: consultas oficiais
  digitadas no editor, opções tocadas pelo texto):
  - computador, progresso semeado na fase 3: Home mostra "Missões de dados" com 5 missões; `#/missao/m-02` resolve as
    2 etapas SQL e a decisão → "Missão resolvida!" → "Próxima missão →" abre o m-03; na decisão do m-04, errar duas
    vezes revela a resposta, a missão continua e não aparece resolvida (Review Focus 1).
  - sem progresso: `#/missoes` e `#/missao/m-03` mostram "Para abrir o Portal de Dados"; `#/missao/m-99` mostra
    "Missão não encontrada".
  - celular (modo leve): m-01 resolvido nas 3 decisões; m-02 com "📌 … para o computador"; nenhum `.wasm` baixado.
- [ ] **Step 3: e2e do AuroraOS** (`os.cjs`, combinações `corporativo-1280x720` e `retro-1280x720`; o resto em
  1920×1080 só no Corporativo):
  - sem promoção: a mesa não tem Portal, Pipeline nem Servidor; `#/missao/m-01` abre o Pipeline com o que falta.
  - promoção concluída → "Abrir o Portal de Dados" abre o Portal (troca a asserção antiga do anúncio).
  - Portal: camadas com contagem; `tratada_clientes_contato` com "Solicitar acesso" → Pipeline do m-01 → resolver →
    Portal mostra "leitura".
  - Correio: pasta "Chamados do Portal" → m-02 → "Abrir no Pipeline →" → esteira com 3 cartões, o 1º atual; resolver a
    etapa 1 → cartão 1 ✓; fechar o Pipeline (Ctrl+F4) e reabrir por `#/missao/m-02` → etapa 2 e esteira iguais
    (Review Focus 2); terminar.
  - Servidor: faixa com o selo, grupos por camada, `SELECT count(*) AS n FROM controle_cargas` com Ctrl+Enter → 1 linha.
  - Voltar do navegador: abrir o Correio por um link e `page.goBack()` → `#os-sessao` visível.
  - Portal, Pipeline e Servidor entram na auditoria de cada janela (texto cortado, contraste AA, link fora da ponte),
    maximizadas e em meia tela; ação principal visível em 1280×720 (Portal: "Abrir no Servidor"; Pipeline: "Entregar
    resposta" ou "Confirmar resposta"; Servidor: "▶ Executar").
- [ ] **Step 4: fumaça do app empacotado** (`teste-fumaca.cjs`): semeia o progresso da fase 3 com a promoção vista
  (`localStorage` e recarregar), abre `#/missao/m-01`, responde a etapa 1 pelo texto e vê "Etapa 1 de 3 certa"; as
  asserções da Parte 1 continuam. `npm run desktop && DETETIVE_SEM_SANDBOX=1 npm run desktop:fumaca`.
- [ ] **Step 5:** `scripts/screenshot.cjs` fotografa Portal, Pipeline (no meio do m-02) e Servidor nos dois temas.
  CLAUDE.md: seção "Como criar uma missão" (campos, etapa `escolha`, testes de lote, sem norma), tabelas das missões e
  `CAMADAS` na Estrutura, `missoesAbertas`, `ehIdDeMissao`, janelas novas, rotas `#/missoes` e `#/missao/<id>` na
  ponte, e2e novos.
- [ ] **Step 6:** `npx vitest run && npm run typecheck && npm run build && npm run e2e` verde; commit — "Missões de
  dados: integração, e2e no site, no celular e no AuroraOS, fumaça e CLAUDE.md". O coordenador empurra e confere o
  workflow nos dois runners (fumaça no Windows resolvendo a etapa 1 do m-01).

### Task C2: revisão do branch inteiro
Agente só leitura percorre o Review Focus (os 5 itens primeiro, com `bash scripts/screenshot.sh` e o app empacotado sob
xvfb), lê cada missão como quem joga (o número da história confere com o resultado da consulta? a decisão certa é
defensável e as erradas têm `por_que` que ensina?), confere que nenhum texto cita norma, roda `npx vitest run`,
`npm run build`, `npm run e2e` e `npm run desktop:fumaca`, e lista os achados por gravidade; um agente corrige os
importantes.

## Decisões tomadas neste plano (para a revisão do usuário)
- Missão = `Case` com `distrito: 0` e id `m-NN`, carregada à parte (`allMissoes`): tudo que conta domínio e abre distrito
  continua lendo só `allCases()`, sem filtro novo espalhado.
- Missões fora da revisão espaçada (`ehIdDeMissao` em `recordResult` e `migrarRevisoes`): os conceitos já são revisados
  pelos casos dos distritos; uma missão rejogada continua valendo para treinar.
- Etapa de escolha só em missão; cada uma tem `explicacao` (o "por que a certa é certa") além do `por_que` das erradas,
  e `titulo` curto para o cartão do Pipeline. Errar duas vezes revela, conta como erro e segue; na última etapa
  encerra com 1 ★, como nos casos de escolha. Tolerância de erros: 2 por etapa SQL, 0 por escolha.
- A missão é jogada **só no Pipeline** no AuroraOS; Correio e Portal mostram o chamado e levam até ele. A esteira lê a
  etapa guardada no aparelho (`ouvirEtapas`), sem estado próprio.
- Camadas `bruta_`/`tratada_`/`analitica_` (bronze/prata/ouro) e `controle_`; as tabelas antigas aparecem como
  "Banco de treinamento". Ambientes das missões: Portal de Dados (e Homologação no m-03, onde a consulta é corrigida).
- O acesso pedido no Portal é narrativa: o Servidor lê todas as tabelas (bloquear exigiria mudar o motor e a guarda).
- Ordem das missões pela dificuldade: pedido de acesso, painel que caiu, coluna renomeada, validar a carga, conciliação.
- Sessão de hoje não ganha item novo: mostra só a linha do próximo chamado aberto.
- Portal, Pipeline e Servidor só aparecem na mesa com as missões abertas (antes, o link direto mostra o que falta).

## Riscos
- `cartoes_transacoes` termina em 2024-12-28 e tem compras órfãs e duplicadas: elas entram no razão de dezembro como
  qualquer aprovada (conferir nas sementes que os números do m-05 continuam legíveis).
- A queda do painel depende de 2 lotes de 5 com tamanhos parecidos; o teste fixa 35% a 45% nas sementes 1 a 5, mas
  o texto do m-02 usa o número exato da semente 1.
- `import.meta.glob` com a pasta `content/missoes/` só com `.gitkeep` durante a Onda A: o teste de A1 cobre a lista
  vazia.
- Os SHAs das actions foram lidos por `git ls-remote` em 26/12; tag `v4` é leve e anda com o tempo (a A4 confere de
  novo; fixar pelo SHA congela a versão de propósito).
- A tela de missão herda a `CaseScreen` inteira; o e2e da C1 é a primeira vez que missões de verdade aparecem na tela
  (B3 e B5 só conferem lógica pura e o build).
