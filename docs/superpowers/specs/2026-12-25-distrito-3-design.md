# Projeto 4: Distrito 3, Câmara de Compensação (JOINs) — design

Data: 2026-12-25 · Status: proposta para aprovação. Fonte: Prompt 12 e seções 2.1 e 6 do pacote
`2026-12-20-detetive-aprofundamento.md` (D3: `inner-join`, `left-join`, `anti-join`, `cardinalidade`, `chaves`,
`self-join`; armadilhas JOIN que duplica soma, NOT IN com NULL, filtro no WHERE que transforma LEFT em INNER;
negócio: clientes sem cartão, contas órfãs, conciliação; chefe: conciliação de duas fontes que não batem); design
geral em `2026-12-20-detetive-de-dados-design.md` (linhas 77 e 226–227). Formato e rigor: o spec do Distrito 2.

## Objetivo
Ensinar JOIN no nível que os processos seletivos cobram: ligar tabelas pela chave certa, saber quantas linhas
saem (1:1, 1:N, N:N), não perder linhas sem par (LEFT), achar quem não tem par (anti-join), comparar uma tabela
com ela mesma (self-join) e conciliar duas fontes. Mesmo padrão do D1 e do D2: cartão de conceito antes do primeiro
caso, PRIMM dentro de cada conceito, nivelamento, variantes na revisão.

**Pronto quando:** 18 casos do D3 jogáveis e testados nas sementes 1 e 2, 6 cartões e o nivelamento do D3, Aurora
ampliado com `estabelecimentos`, `cartoes_transacoes` e `liquidacoes` sem mudar nenhum número do D1 nem do D2
(hash das 7 tabelas atuais), mini-tabela dupla nos prever-saida, cartões e nivelamento, D3 abrindo no mapa pela
regra existente, `npm test`, `npm run build` e `npm run e2e` passando.

**Fora deste distrito:** os "casos espelho" em pandas (design, linha 247; Prompt 12, item 3) dependem do Pyodide,
que ainda não está integrado. Ficam para quando ele existir; nenhum caso do D3 cita Python.

## Regras que valem para tudo
- Texto da tela com "você", sem flexão de gênero; comentários de código falam de "quem joga". Números nos textos
  para quem joga com vírgula decimal (R$ 2.167,10; 22,6%); consultas e opções de prever-saida como o DuckDB escreve.
- Textos curtos (celular): história ≤ 4 frases, pergunta ≤ 2 frases, pistas só com colunas que a consulta oficial
  mostra ou usa.
- **Consultas oficiais do D3:** JOIN explícito com `ON` (nada de vírgula no FROM, `USING`, `NATURAL`, `RIGHT`,
  `FULL`, `SEMI`/`ANTI`, `ASOF`, `POSITIONAL`); todas as colunas com o apelido da tabela quando há mais de uma;
  nada de `SELECT *` com JOIN; sem subconsulta nem CTE (D5). Exceção única: a `consulta_errada` do d3-12 tem
  `NOT IN (SELECT …)`, porque a armadilha é ela. Regras do D2 continuam (portáveis, sem alias no WHERE/HAVING,
  desempate total em `ORDER BY` com `LIMIT`).
- Área (`area`) obrigatória: `cartoes`, `transacoes`, `produtos`, `cadastro` ou `fraude`.
- Anti-decoreba só em consulta com `GROUP BY` (a cópia decorada de uma consulta com JOIN e sem GROUP BY daria
  "Ambiguous reference" no `id`; a A4 ajusta o teste para usar o caminho VALUES sempre que houver JOIN, ver §9).

## 1. Comportamento conferido (DuckDB v1.5.4)
`duckdb.org` e `postgresql.org` **não abrem** na rede da nuvem. Tudo da coluna "DuckDB" foi **conferido no DuckDB
local** (o mesmo WASM do jogo, em Node, `tests/node/duckNode.ts`) em 25/12/2026, com mini-tabelas
(`a_mini(k, x) = (1,a) (NULL,b) (2,c)`, `b_mini(k, y) = (1,p) (1,q) (NULL,r) (3,s)`). A coluna "outros bancos" vem
do conhecimento do modelo: **não conferida em doc**.

| Comportamento | DuckDB local | Outros bancos (não conferido em doc) |
|---|---|---|
| `INNER JOIN … ON b.k = a.k` | `a,p · a,q`: só pares; NULL na chave nunca casa | igual (padrão) |
| `LEFT [OUTER] JOIN` | `a,p · a,q · b,NULL · c,NULL` | igual |
| `RIGHT JOIN` | `a,p · a,q · NULL,r · NULL,s` | igual (SQLite só ≥ 3.39); o jogo prefere reescrever como LEFT |
| `FULL [OUTER] JOIN` | 6 linhas: os pares e as sobras dos dois lados | Postgres e SQL Server sim; **MySQL não tem** (UNION de dois LEFT) |
| `CROSS JOIN` / vírgula sem WHERE | produto: 3 × 4 = 12 | igual |
| `JOIN` sem `ON` | erro de sintaxe ("syntax error at or near ")""; o `)` vem do invólucro `CREATE … AS (…)` do runner) | Postgres: erro; **MySQL aceita** e faz produto |
| `USING (k)` | uma coluna `k` só no resultado (`k, x, y`) | Postgres/MySQL sim; **SQL Server não tem** |
| `NATURAL JOIN` | casa por todas as colunas de mesmo nome (`k, x, y`) | Postgres/MySQL sim; SQL Server não; perigoso em todo banco (`id`, `status`) |
| `SELECT *` com JOIN e colunas repetidas | DuckDB renomeia: `k, x, k_1, y`; self-join: `nome, nome_1` | nomes repetidos ou erro, varia |
| Coluna sem apelido presente nas duas tabelas | Binder Error "Ambiguous reference to column name "k" (use: "a.k" or "b.k")" | erro em todos |
| `SEMI JOIN` / `ANTI JOIN` | funcionam; `ANTI` mantém a linha de chave NULL (`NULL,b · 2,c`), como NOT EXISTS | só DuckDB (Spark tem `LEFT SEMI/ANTI`) |
| `ASOF JOIN`, `POSITIONAL JOIN` | funcionam (ASOF escolhe um dos empates: não determinístico) | só DuckDB |
| `ON b.k IS NOT DISTINCT FROM a.k` | casa NULL com NULL (`b,r` entra) | Postgres sim; SQL Server 2022+; MySQL `<=>` |
| `7 NOT IN (1, 2, NULL)` | `NULL` (nenhuma linha passa no WHERE) | igual (lógica de três valores) |
| `7 IN (7, NULL)` · `7 NOT IN (7, NULL)` · `7 IN (1, NULL)` | `true` · `false` · `NULL` | igual |
| `x NOT IN (SELECT …)` com subconsulta vazia | `true` | igual |
| `NOT IN (SELECT gestor_id …)` com um gestor NULL | nenhuma linha; com `WHERE gestor_id IS NOT NULL`, LEFT … IS NULL ou NOT EXISTS → as linhas certas | igual |
| LEFT JOIN + filtro da direita no `WHERE` | vira INNER: `a,p` só; no `ON` → `a,p · b,NULL · c,NULL` | igual |
| LEFT JOIN + `COUNT(*)` × `COUNT(b.y)` | sem par: 1 × 0 | igual |
| `SUM(c.valor)` depois de JOIN 1:N | 350 (100 × 3 + 50) em vez de 150; `SUM(DISTINCT c.valor)` = 150 só por sorte (some valores iguais) | igual |
| Ordem das linhas sem ORDER BY | não garantida (o teste de base embaralhada já pega) | não garantida em nenhum banco |
| Produto acidental no Aurora ampliado | `cartoes_transacoes, liquidacoes` sem WHERE = 1.778.700 linhas: `COUNT(*)` em 28 ms, mas materializar e converter para texto (o que `runSelect` faz) **não terminou em 4 min** no Node | — |

Consequências: (a) `portability.ts` ganha `using`, `natural`, `semiAnti`, `fullJoin` e `asofPositional`; (b) a
armadilha do NOT IN é ensinada como achar-erro (d3-12) e lógica (d3-11), e o anti-join oficial é sempre
`LEFT JOIN … WHERE <chave da direita> IS NULL`; NOT EXISTS aparece só como "volta no D5"; (c) o runner ganha uma
trava de linhas e mensagens de erro próprias de JOIN (A4, §9), porque o produto acidental trava a tela.

## 2. Conceitos e ordem
Ids: `chaves` → `inner-join` → `cardinalidade` → `left-join` → `anti-join` → `self-join`.

| Conceito | Exige de antes | Por que nesta posição |
|---|---|---|
| `chaves` | D1 (WHERE) e D2 (`COUNT(DISTINCT)`, `GROUP BY … HAVING COUNT(*) > 1`) | primeiro saber qual coluna é única e qual aponta para outra; o d3-01 ainda é uma tabela só |
| `inner-join` | `chaves` | o JOIN mais simples; a chave decide o par |
| `cardinalidade` | `inner-join`, D2 (`SUM`, `COUNT(*)` × `COUNT(DISTINCT)`) | a duplicação acontece já no INNER; quem não entende 1:N erra todo o resto |
| `left-join` | `inner-join`, `cardinalidade`, D1 (NULL), D2 (`COUNT(col)`) | guardar quem não tem par; o NULL do lado direito e o filtro no ON × WHERE |
| `anti-join` | `left-join`, D1 (`IS NULL`, NOT IN e lógica de três valores) | é um LEFT com `IS NULL`; a armadilha do NOT IN fecha o gancho do d1-11 |
| `self-join` | `inner-join`, `chaves` | dois apelidos da mesma tabela; `a.id < b.id` para não repetir pares |

Armadilhas de propósito: chave trocada (`co.id = c.id`), soma inflada por JOIN 1:N, contar compras em vez de
clientes, LEFT anulado no WHERE, `COUNT(*)` que dá 1 para quem não tem par, NOT IN com NULL, NULL na chave que
nunca casa, pares repetidos no self-join (`<>` em vez de `<`), conciliação que perde a compra sem liquidação.

## 3. Ampliação do Banco Aurora (o esquema só cresce)
**Só tabelas novas; nenhuma linha acrescentada às 7 atuais.** Assim o hash do SQL de `agencias` … `ofertas` fica
idêntico ao de hoje (semente 1 `a40f0b19…9e41`, semente 2 `fad8b59b…db4d`, valores completos no plano, A1), e
nenhum teste do D1, do D2 ou dos cases muda. Função `plantarD3(seed, cartoes)` em `src/data/aurora.ts`, chamada
depois de `plantarD2`, com `mulberry32(seed * 130363 + 31)`; só **lê** `cartoes`. `generateAurora` devolve
`[…as 7 de hoje, estabelecimentos, cartoes_transacoes, liquidacoes]`. Ponto de partida: o esboço
`/tmp/claude-0/s/620309817786/scratchpad/d3/gerador.ts` (pode ter sumido; este § basta, mas a ordem dos sorteios
abaixo é a do esboço e reproduz os números da tabela).

**`estabelecimentos`** (34, nomes e categorias fixos, só `cidade` sorteada entre as 12 cidades limpas):
`id INTEGER, nome VARCHAR, categoria VARCHAR, cidade VARCHAR`. Categorias: supermercado, restaurante, posto,
farmacia, vestuario, eletronicos, viagem, online (4 ou 5 cada). Nomes fictícios (Mercado Bom Dia, Cantina Bella,
Posto Rota 10, Drogaria Central, Eletro Mais, Hotel Mirante, Loja Virtual Clique…); **dois "Posto Estrela"** (ids
11 e 14, cidades diferentes) para o nivelamento mostrar que nome não é chave. Depois, 4–8 estabelecimentos (nunca
11 nem 14) ficam **sem nenhuma compra**.

**`cartoes_transacoes`** (compras no crédito; ~1.100–1.130): `id INTEGER, cartao_id INTEGER, estabelecimento_id
INTEGER, data_compra DATE (2024-01-01 a 2024-12-28), valor DECIMAL(12,2) (faixa por categoria), parcelas INTEGER
(1; ou 2–6 em ~45% das compras acima de R$ 300, sem a última parcela passar de 2024-12-31), status VARCHAR
(aprovada | negada; cartão bloqueado → negada; senão 4% negada)`. Ordem do sorteio: 1.000–1.200 compras comuns;
depois 5–9 aprovadas **distintas** recebem `estabelecimento_id = NULL` (compra no exterior); depois 3–6 compras
aprovadas de **cartões órfãos** (`cartao_id` = maior id de `cartoes` + 1…40, que não existe); depois 4–7
**cobranças em duplicidade** (cópia de uma aprovada com estabelecimento, mesmo cartão, estabelecimento, data e valor,
id novo).

**`liquidacoes`** (arquivo da bandeira, uma linha por parcela; ~1.600–1.800): `id INTEGER, transacao_id INTEGER,
parcela INTEGER, data_liquidacao DATE (compra + 1 + 30 × (parcela − 1) dias, nunca depois de 2024-12-31), valor
DECIMAL(12,2) (parcelas iguais em centavos, a última com o resto: a soma bate com a compra), status VARCHAR
(liquidada | cancelada)`. Toda aprovada (inclusive órfãs e duplicadas) tem suas parcelas; negadas não têm. Padrões,
escolhidos entre aprovadas "comuns" (com estabelecimento, não órfãs, não duplicadas nem origem de duplicada):
- **a1** 2–3 compras **sem nenhuma liquidação**;
- **a2** 1–3 compras parceladas com a **última parcela faltando**;
- **a3** 1–2 compras à vista cuja única liquidação está **cancelada**;
- **c** 3–6 compras com a parcela 1 **cancelada e reliquidada** (linha cancelada + linha liquidada 2 dias depois);
- **b** 2–4 liquidações de **compra que não existe** (`transacao_id` acima do último id, distintos).
`a1 + a2 + a3` fica entre 4 e 8 (é o resultado do chefe).

Quantidades definitivas (A1: `plantarD3` reproduz o esboço sorteio a sorteio; `tests/aurora.test.ts`, `describe('ampliação do Distrito 3')`, guarda os números exatos):

| | Semente 1 | Semente 2 |
|---|---|---|
| estabelecimentos / sem compra | 34 / 6 (ids 1, 13, 16, 17, 20, 33) | 34 / 7 (5, 7, 15, 18, 28, 31, 33) |
| cartoes_transacoes (comuns + órfãs + duplicadas) | 1.100 (1.092 + 3 + 5) | 1.127 (1.117 + 3 + 7) |
| aprovadas / negadas / parceladas | 990 / 110 / 255 | 1.056 / 71 / 277 |
| estabelecimento NULL | 7 | 7 |
| órfãs (ids) | 3 (1093–1095; cartões 326, 338, 333) | 3 (1118–1120) |
| duplicadas (original → cópia) | 5 (392→1099, 457→1096, 513→1097, 713→1098, 759→1100) | 7 |
| liquidacoes / compras distintas | 1.617 / 991 | 1.792 / 1.057 |
| a1 / a2 / a3 / c / b | 3 (41, 862, 863) / 1 (389) / 2 (568, 594) / 4 / 4 | 2 (230, 339) / 2 (347, 1013) / 1 (526) / 3 / 3 |
| `cartoes` (já existe) | 323 (36 clientes sem cartão) | 322 (29) |

Testes de quantidade (A1, `tests/aurora.test.ts`, `describe('ampliação do Distrito 3')`): hash das 7 tabelas;
esquema das 3 novas; nº exato por semente de sem-compra, NULL, órfãs, duplicadas, a1/a2/a3, b; soma das parcelas
de cada compra comum = valor; nenhuma liquidação depois de 2024-12-31 nem compra depois de 2024-12-28; o resultado
do chefe tem 4–8 linhas e cada armadilha dá outro resultado (§4).

## 4. Casos (18; ordem = número)
Distribuição: 8 investigação (uma em 2 etapas), 2 prever-saida, **3 achar-erro**, 2 dados-sujos, **2 lógica**
(90 s, ≥ 2 variantes), 1 montar-peças; todo caso com `reflexao`. Diferença do D2 (3 lógica, 2 achar-erro), de
propósito: as três armadilhas do roteiro (chave trocada, LEFT anulado, NOT IN com NULL) são erros de consulta que
rodam e dão número plausível; o formato que treina isso é achar-erro. O enigma de dedução ("zebra") da tabela de
enigmas fica para uma variante futura. Prever-saida, cartões e nivelamento usam **duas mini-tabelas**
(`tabela` + `tabela_2`, §9).

Números da semente 1 / semente 2 conferidos no DuckDB em Node com o esboço (§Conferido).

| id | título | tipo | conceitos | área | consulta oficial / padrão |
|---|---|---|---|---|---|
| d3-01 | Uma linha por quê? | investigacao | chaves | cartoes | `SELECT COUNT(*) AS linhas, COUNT(DISTINCT id) AS ids, COUNT(DISTINCT transacao_id) AS compras FROM liquidacoes` → 1617, 1617, 991 / 1792, 1792, 1057: `id` é a chave; `transacao_id` repete (parcelas) |
| d3-02 | De quem é este cartão? | prever-saida | inner-join, chaves | cartoes | `cartoes_mini(id, cliente_id)` (10,1) (11,1) (12,3) + `clientes_mini(id, nome)` (1,Ana) (2,Bia); `SELECT k.id, c.nome FROM cartoes_mini k JOIN clientes_mini c ON c.id = k.cliente_id ORDER BY k.id` → `10, Ana \| 11, Ana`; variantes: LEFT a partir de cartões → `10, Ana \| 11, Ana \| 12, NULL`; LEFT a partir de clientes (`ORDER BY c.nome, k.id`) → `Ana, 10 \| Ana, 11 \| Bia, NULL` |
| d3-03 | Onde o cartão foi usado | investigacao | inner-join, chaves | cartoes | `SELECT e.categoria, COUNT(*) AS compras, SUM(t.valor) AS total FROM cartoes_transacoes t JOIN estabelecimentos e ON e.id = t.estabelecimento_id WHERE t.status = 'aprovada' GROUP BY e.categoria ORDER BY e.categoria` → 8 linhas, 983 compras (990 aprovadas − 7 sem estabelecimento: a explicação adianta o LEFT); eletronicos 150 / 444719.24, viagem 143 / 352888.91 |
| d3-04 | A chave trocada | achar-erro | chaves, inner-join | produtos | contas e saldo por segmento (`WHERE c.segmento IN ('varejo', 'alta_renda', 'private')`); errada `JOIN contas co ON co.id = c.id` roda e dá números plausíveis: 85 / 19 / 191 contas × certa `co.cliente_id = c.id`: 124 / 23 / 261 (saldo 4793329.78 / 986321.12 / 8858132.09) |
| d3-05 | Uma compra, três parcelas | prever-saida | cardinalidade, inner-join | cartoes | `compras_mini(id, valor)` (1,100) (2,50) (3,80) + `parcelas_mini(compra_id, parcela)` (1,1) (1,2) (1,3) (2,1); `SELECT COUNT(*), SUM(c.valor) FROM compras_mini c JOIN parcelas_mini p ON p.compra_id = c.id` → `4, 350`; variantes: LEFT → `5, 430`; `COUNT(DISTINCT c.id), COUNT(p.parcela)` com LEFT → `3, 4` |
| d3-06 | Compras ou clientes? | investigacao | cardinalidade, inner-join | cartoes | `SELECT e.categoria, COUNT(*) AS compras, COUNT(DISTINCT k.cliente_id) AS clientes FROM cartoes_transacoes t JOIN cartoes k ON k.id = t.cartao_id JOIN estabelecimentos e ON e.id = t.estabelecimento_id WHERE t.status = 'aprovada' GROUP BY e.categoria ORDER BY e.categoria` → eletronicos 149 compras / 108 clientes; 980 compras (as 3 órfãs somem no JOIN com `cartoes`: adianta o d3-13) |
| d3-07 | Quantas linhas saem? | logica | cardinalidade, left-join | cartoes | 300 clientes, 400 contas, toda conta de um cliente, todo cliente com ≥ 1 conta: `clientes JOIN contas` → 400 (opções 300, 400, 700, 120000); variantes: LEFT com 20 clientes sem conta e 400 contas → 420; Ana com 2 contas e 3 cartões em `clientes JOIN contas JOIN cartoes` → 6 linhas da Ana |
| d3-08 | Cartões por cliente, até zero | investigacao | left-join | cartoes | `SELECT c.id, c.nome, COUNT(k.id) AS cartoes FROM clientes c LEFT JOIN cartoes k ON k.cliente_id = c.id WHERE c.segmento = 'private' GROUP BY c.id, c.nome ORDER BY c.id` → 19 linhas, 2 com 0 (ids 62, 160) / 28 linhas; `COUNT(*)` daria 1 para os dois |
| d3-09 | O LEFT que virou INNER | achar-erro | left-join | cartoes | cartões **ativos** por cliente private, com zero; errada `WHERE c.segmento = 'private' AND k.status = 'ativo'` → 17 / 26 linhas × certa `LEFT JOIN cartoes k ON k.cliente_id = c.id AND k.status = 'ativo'` → 19 / 28 |
| d3-10 | Alta renda sem cartão | investigacao | anti-join, left-join | cartoes | `SELECT c.id, c.nome FROM clientes c LEFT JOIN cartoes k ON k.cliente_id = c.id WHERE c.segmento = 'alta_renda' AND k.id IS NULL ORDER BY c.id` → 4 (3, 113, 139, 196) / 6 |
| d3-11 | Três valores, de novo | logica | anti-join | cartoes | `SELECT 7 NOT IN (1, 2, NULL)` → `NULL` (opções true, false, NULL, erro); variantes `7 IN (1, NULL)` → NULL; `7 NOT IN (7, NULL)` → false |
| d3-12 | Estabelecimentos sem venda | achar-erro | anti-join | cartoes | errada `WHERE e.id NOT IN (SELECT estabelecimento_id FROM cartoes_transacoes)` → **0 linhas** (há 7 NULL); certa `LEFT JOIN cartoes_transacoes t ON t.estabelecimento_id = e.id WHERE t.id IS NULL ORDER BY e.id` → 6 / 7 |
| d3-13 | Cartões que ninguém emitiu | dados-sujos | anti-join, chaves | cartoes | `SELECT t.id, t.cartao_id, t.valor FROM cartoes_transacoes t LEFT JOIN cartoes k ON k.id = t.cartao_id WHERE k.id IS NULL ORDER BY t.id` → 3 / 3 (ids diferentes) |
| d3-14 | Os dois saques, lado a lado | investigacao | self-join | fraude | `SELECT a.conta_id, a.data_transacao, a.cidade AS cidade_1, b.cidade AS cidade_2 FROM transacoes a JOIN transacoes b ON b.conta_id = a.conta_id AND b.data_transacao = a.data_transacao AND b.cidade > a.cidade WHERE a.tipo = 'saque' AND b.tipo = 'saque' ORDER BY a.conta_id, a.data_transacao, a.cidade, b.cidade` → 6 / 6 (as contas do chefe do D2); `<>` → 12; sem o filtro de saque → 25 / 22 pares |
| d3-15 | Duas pontas soltas | investigacao (2 etapas) | anti-join, left-join | cartoes | etapa 1: aprovadas sem nenhuma liquidação (`LEFT JOIN liquidacoes l ON l.transacao_id = t.id WHERE t.status = 'aprovada' AND l.id IS NULL`) → 3 / 2; etapa 2: liquidações sem compra (`FROM liquidacoes l LEFT JOIN cartoes_transacoes t ON t.id = l.transacao_id WHERE t.id IS NULL`) → 4 / 3; explicação: FULL OUTER JOIN faz as duas de uma vez (7 / 5), mas o MySQL não tem |
| d3-16 | Cobrança em dobro | dados-sujos | self-join | cartoes | `SELECT t1.id AS original, t2.id AS copia, t1.cartao_id, t1.data_compra, t1.valor FROM cartoes_transacoes t1 JOIN cartoes_transacoes t2 ON t2.cartao_id = t1.cartao_id AND t2.estabelecimento_id = t1.estabelecimento_id AND t2.data_compra = t1.data_compra AND t2.valor = t1.valor AND t2.id > t1.id ORDER BY t1.id` → 5 / 7; `<>` → 10 / 14; só cartão e data → 6 / 8 (pega compras legítimas) |
| d3-17 | O mesmo CPF, dois cadastros | montar-pecas | self-join, chaves | cadastro | `SELECT a.id, b.id, a.cpf_mascarado FROM clientes a JOIN clientes b ON b.cpf_mascarado = a.cpf_mascarado AND b.id > a.id ORDER BY a.id` → 6 / 6 (fecha o d2-06 com os dois ids lado a lado); peças-isca `AND b.id <> a.id` (12 pares), `WHERE a.id = b.id`, `LEFT JOIN` |
| d3-18 | Conciliação de duas fontes que não batem | investigacao, **chefe** | left-join, cardinalidade, chaves | cartoes | ver abaixo |

Cobertura (≥ 3 casos): chaves 7 (01, 02, 03, 04, 13, 17, 18) · inner-join 5 (02–06) · cardinalidade 4 (05, 06, 07,
18) · left-join 6 (07, 08, 09, 10, 15, 18) · anti-join 5 (10–13, 15) · self-join 3 (14, 16, 17). PRIMM: prever
(02, 05) → rodar (03, 06) → investigar (01, 08, 10) → modificar (achar-erro 04, 09, 12) → criar (13–18).

**Chefe d3-18** (`anti_decoreba: true`, `ordem: true`, dificuldade 3, 15 min):
```sql
SELECT t.id, t.valor, COALESCE(SUM(l.valor), 0) AS liquidado
FROM cartoes_transacoes t
LEFT JOIN liquidacoes l ON l.transacao_id = t.id AND l.status = 'liquidada'
WHERE t.status = 'aprovada'
GROUP BY t.id, t.valor
HAVING COALESCE(SUM(l.valor), 0) <> t.valor
ORDER BY t.id
```
Semente 1: 6 linhas — 41 (221.52 × 0.00), 389 (4318.99 × 3239.22, parcela faltando), 568 (2307.45 × 0.00, só
cancelada), 594 (162.60 × 0.00, só cancelada), 862 e 863 (sem liquidação). Semente 2: 5 linhas — 230, 339, 347,
526, 1013. Copiar ids falha. Armadilhas, cada uma com resultado diferente (sem. 1 / sem. 2):
- filtro `l.status = 'liquidada'` no **WHERE** (LEFT vira INNER) → 1 / 2 (só a parcela faltando);
- `INNER JOIN` → 1 / 2; sem `COALESCE` no HAVING (`NULL <> x` não é verdadeiro) → 1 / 2;
- `HAVING … <> SUM(t.valor)` (**soma inflada**: o valor da compra conta uma vez por parcela) → 235 / 267;
- sem filtro de status da liquidação (a cancelada conta como paga) → 8 / 7;
- sem `t.status = 'aprovada'` (negadas entram) → 116 / 76.
A explicação cita as três primeiras famílias (WHERE/INNER, soma inflada, status); a `reflexao` pergunta por que o
filtro da liquidação vai no `ON` e o da compra no `WHERE`. Usa `GROUP BY`, então a cópia decorada é o VALUES.

## 5. Cartões de conceito (`content/conceitos/d3.yaml`, 6 cartões)
Formato do D1/D2 (resumo ≤ 4 frases, exemplo resolvido, lacuna única, armadilha); cartões com JOIN usam
`tabela_mini` + `tabela_mini_2`.
- `chaves`: chave primária é única; chave estrangeira aponta para ela; confira com `GROUP BY id HAVING COUNT(*) > 1`
  (mini com um id repetido). Armadilha: ligar por texto (nome, cidade) perde e duplica linhas — os dois "Posto
  Estrela".
- `inner-join`: só os pares que casam; quem não tem par some, e NULL na chave nunca casa. Exemplo: cartões ×
  clientes; lacuna no `ON`. Armadilha: o JOIN some com linhas sem avisar (compare COUNT antes e depois).
- `cardinalidade`: 1:1, 1:N, N:N; depois de 1:N, cada linha do lado "1" aparece N vezes, e `SUM` dela multiplica
  (`4, 350`). Lacuna `COUNT(___ c.id)`. Armadilha: `SUM(DISTINCT valor)` só acerta por sorte (some valores iguais).
- `left-join`: todas as linhas da esquerda, NULL onde não há par; `COUNT(coluna da direita)` dá 0. Armadilha:
  filtro da tabela da direita no WHERE transforma em INNER; ele vai no `ON`.
- `anti-join`: `LEFT JOIN … WHERE direita.chave IS NULL`. Armadilha: `NOT IN (SELECT …)` com um NULL na lista não
  devolve nada (`7 NOT IN (1, 2, NULL)` é NULL); NOT EXISTS (D5) e o `ANTI JOIN` do DuckDB não têm esse problema.
- `self-join`: a mesma tabela com dois apelidos; mini `func_mini(id, nome, gestor_id)` (1 Rita NULL, 2 Caio 1,
  3 Duda 1, 4 Enzo 2) → `Rita, NULL | Caio, Rita | Duda, Rita | Enzo, Caio` com LEFT. Armadilha: sem `a.id < b.id`
  cada par sai duas vezes, e sem condição de id cada linha casa com ela mesma.

## 6. Nivelamento (`content/nivelamento/d3.yaml`, 14 itens)
2 por conceito e 3 em `cardinalidade` e `anti-join` (os mais traiçoeiros). Mini-tabelas próprias (diferentes das
dos casos e dos cartões) e achar-erro no Aurora:
- chaves: lógica "qual coluna liga `cartoes` a `clientes`?"; achar-erro `JOIN agencias a ON a.cidade = c.cidade`
  (as 4 cidades sujas do D1 somem: 296 × 300 linhas nas duas sementes) × `a.id = c.agencia_id`.
- inner-join: prever com NULL na chave; prever quantas linhas quando um lado tem chaves sem par.
- cardinalidade: prever `COUNT(*)` depois de 1:N; prever N:N (2 × 3 = 6 linhas); lógica de limites ("A tem 10
  linhas, a chave de B é única: INNER sai entre 0 e 10; LEFT sai exatamente 10").
- left-join: prever LEFT com filtro da direita no WHERE; achar-erro em `clientes`/`contas` (private com contas
  bloqueadas: `co.status = 'bloqueada'` no WHERE → 0 linhas × no `ON` → 19 / 28).
- anti-join: prever `NOT IN` com NULL → `(nenhuma linha)`; prever LEFT … IS NULL; lógica "qual destas acha
  clientes sem cartão" (LEFT … IS NULL ✓; INNER + IS NULL; `= NULL`; NOT IN com coluna que tem NULL).
- self-join: prever gestor/funcionário; lógica "com `<>` em vez de `<`, quantos pares?" (o dobro).

## 7. Enigmas
- **Cardinalidade** (d3-07, 90 s): pergunta típica de entrevista ("quantas linhas sai deste JOIN?") com números
  redondos; treina sanidade antes de somar. Variantes com LEFT e com N:N.
- **Lógica de três valores** (d3-11, 90 s): `NOT IN` com NULL, a raiz da armadilha do d3-12; liga com o d1-11.
- Não entra: zebra/dedução (fica como ideia), Fermi (já no D2).

## 8. Variantes (revisão sem decoreba)
Investigação revisada roda na base B (já existe). Prever-saida e lógica: ≥ 2 variantes cada (tabela §4), cada
uma com resposta conferida no motor ou por `SELECT` de tabelas geradas no teste.

## 9. Integração
- **Desbloqueio:** a regra não muda (`isDistrictUnlocked` em `src/progress/model.ts`): o D3 abre quando todos os
  conceitos dos casos do D2 estão dominados (o nivelamento do D2 conta) e o chefe d2-18 foi resolvido. O D3 já está
  em `src/map/districts.ts` (Câmara de Compensação, "Transações e cartões", chefe da conciliação) e "Câmara de
  Compensação" já é feminino em `desbloqueio.ts`; basta haver casos com `distrito: 3`. `#/nivelamento/3` e o link
  na Home já funcionam com `placementOf(3)`.
- **Mini-tabela dupla:** `tabela_2` (YAML) → `tabela2?: MiniTabela` em caso, variante e item de nivelamento;
  `tabela_mini_2` → `tabelaMini2` no cartão; mesmo formato e `_mini` obrigatório. A tela mostra as duas (uma abaixo
  da outra no celular); os testes criam as duas antes de rodar. Modo leve continua sem DuckDB.
- **Runner:** trava de linhas (o `CREATE … _r` guarda no máximo `LIMITE_RESULTADO + 1 = 100001` linhas e
  `SELECT COUNT(*) FROM _r` confere; acima de `LIMITE_RESULTADO = 100000`, erro "Sua consulta gerou N linhas. Um JOIN
  sem a condição completa multiplica linhas: confira o ON.", com N contado até 10 milhões), e
  `translateDuckError` com dica para "Ambiguous reference" ("a coluna existe nas duas tabelas: escreva o apelido,
  como a.id") e para JOIN sem `ON`.
- **Teste anti-decoreba:** `copiaDecorada` usa o caminho VALUES quando a consulta tem JOIN (não só com GROUP BY).
- **`portability.ts`:** `using`, `natural`, `semiAnti`, `fullJoin`, `asofPositional`.

## 10. Ponta a ponta (e2e)
Em `tests/e2e/smoke.cjs` (computador e celular): com progresso semeado (D2 dominado e d2-18 resolvido) a Câmara de
Compensação aparece aberta; sem ele, trancada com "Para abrir a Câmara de Compensação". `#/caso/d3-03` abre o cartão
`inner-join` e resolve com a consulta digitada; `#/caso/d3-02` (prever-saida) no celular, modo leve, mostra as duas
mini-tabelas sem baixar `.wasm`; `#/caso/d3-15` em duas etapas; `#/nivelamento/3` mostra o primeiro item.

## 11. Riscos
1. **Mudar números antigos** → só tabelas novas, sorteio próprio, teste do hash das 7 tabelas.
2. **Produto acidental trava a tela** (1,8 milhão de linhas) → trava de linhas no runner + timeout que já existe;
   conferir no celular (Review Focus 1).
3. **Consulta só do DuckDB** (USING no SQL Server, FULL no MySQL, SEMI/ANTI) → regra das oficiais + teste + notas.
4. **Padrão que some numa semente** (chefe sem a parcela faltando, NULL que não aparece) → números exatos por
   semente no teste da A1 e `a1, a2, a3 ≥ 1`.
5. **Nomes de coluna repetidos** (`id`, `id_1`) → a correção compara por posição (já é assim sem `nomes_colunas`);
   nenhum caso do D3 usa `nomes_colunas`.
6. **Tamanho**: +~2.900 linhas (D2 pôs ~1.250); carga no navegador e build do artifact conferidos no e2e.

## Conferido
- **25/12/2026, DuckDB v1.5.4 em Node** (`tests/node/duckNode.ts`, `createNodeRunner(1)` e `(2)` com as 3 tabelas
  do esboço passadas em `extra`), scripts em `/tmp/claude-0/s/620309817786/scratchpad/d3/` (`gerador.ts`,
  `viab.test.ts`, `port.test.ts`, `explode.test.ts`; saídas `out1.txt`, `out2.txt`, `port.txt`, `explode.txt`):
  todas as consultas oficiais da §4 rodaram nas duas sementes com os números da tabela; as consultas erradas dos
  achar-erro rodam e diferem; as 6 armadilhas do chefe dão 1/2, 1/2, 1/2, 235/267, 8/7 e 116/76 linhas; as
  respostas dos prever-saida e das variantes (§4) e os exemplos dos cartões (`4, 350`; `5, 430`; `3, 4`; gestor;
  NOT IN) saíram como escritos; a tabela da §1 inteira.
- Hash do SQL das 7 tabelas atuais (base 2db1614): semente 1
  `a40f0b192efa8c665903dc4047384fd7cd7950a7b0c68b3902fb6442d6ff9e41`, semente 2
  `fad8b59b1b70c639979a2198c7583c37699b4ebd09df0fb9bac0a1411b3fdb4d` (transações 6005 nas duas; ofertas 1203 e
  1240).
- Contagens de apoio (semente 1): `clientes JOIN contas` 415 (= contas); `clientes JOIN cartoes` 323; LEFT 359 (36
  sem cartão); `clientes JOIN contas JOIN cartoes` 445; `transacoes` consigo mesma por conta 92.257 e por conta e dia
  6.289. `clientes JOIN agencias` por cidade 296 × por `agencia_id` 300 (sementes 1 e 2); LEFT de private com
  contas bloqueadas: filtro no WHERE 0 × no ON 19 / 28.
- **Não conferido em doc:** a coluna "outros bancos" da §1 e as notas de portabilidade (rede fechada para
  duckdb.org e postgresql.org; a A4 tentou de novo em 25/12/2026 e o proxy da sessão recusou as duas páginas com
  HTTP 403, então as 5 notas de `portability.ts` seguem marcadas "não conferido em doc").
- **Trava de linhas (A4), DuckDB v1.5.4 em Node:** antes, `transacoes × clientes` (1.801.500 linhas) passava 1,4 s
  no `CREATE` e a conversão para texto não terminava (teste morto em 300 s); `transacoes × transacoes` (36 milhões)
  estourava a memória (3,1 GiB) no próprio `CREATE`. Por isso a trava guarda no máximo `LIMITE_RESULTADO + 1` linhas
  já no `CREATE` (`SELECT * FROM (consulta) LIMIT 100001`) e, se passou, conta até 10 milhões sem materializar para
  dizer o total.
