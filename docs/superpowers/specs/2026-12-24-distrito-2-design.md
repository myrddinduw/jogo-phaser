# Projeto 3: Distrito 2, Tesouraria (GROUP BY) — design

Data: 2026-12-24 · Status: proposta para aprovação. Fonte: Prompt 12 e seções 2.1, 3, 4, 5 e 6 do pacote
`2026-12-20-detetive-aprofundamento.md`; design geral em `2026-12-20-detetive-de-dados-design.md`.

## Objetivo
Ensinar agregação no nível que os processos seletivos de jan–mar/2027 cobram (GROUP BY, HAVING, CASE,
COUNT(*) × COUNT(coluna) × COUNT(DISTINCT), taxa de conversão, média de médias), no padrão do Distrito 1:
cartão de conceito antes do primeiro caso, PRIMM dentro de cada conceito, nivelamento, variantes na revisão.

**Pronto quando:** 18 casos do D2 jogáveis e testados nas sementes 1 e 2, cartões e nivelamento do D2, Aurora
ampliado com `campanhas` e `ofertas` sem mudar nenhum número do D1, D2 abrindo no mapa pela regra existente,
`npm test`, `npm run build` e `npm run e2e` passando.

## Regras que valem para tudo
- Texto da tela com "você", sem flexão de gênero; comentários de código falam de "quem joga".
- **Sem JOIN no D2** (é o assunto do D3). Por isso `ofertas` carrega `segmento` e `canal` desnormalizados; nenhuma
  consulta oficial cita duas tabelas. Também sem subconsulta/CTE (D5) nas consultas oficiais.
- Consultas oficiais portáveis: sem `GROUP BY ALL`, `FILTER`, `count_if`, `//`, `::`; nada de alias no `HAVING`
  nem no `WHERE` (repita a expressão). `GROUP BY` por alias de `CASE` é aceito, com a nota de portabilidade na
  explicação (ver tabela abaixo). Desempate total em todo `ORDER BY` com `LIMIT`.
- Área (`area`) obrigatória em todo caso do D2: `marketing`, `produtos`, `cadastro`, `transacoes` ou `fraude`.

## 1. Comportamento conferido (DuckDB v1.5.4)
`duckdb.org` **não abriu** nesta sessão (o domínio está fora da rede permitida da nuvem). Tudo abaixo foi
**conferido no DuckDB local** (o mesmo WASM do jogo, em Node, `tests/node/duckNode.ts`, sementes 1 e 2) em
24/12/2026. Antes de publicar os cartões, a task A2 tenta de novo a doc oficial
(`/docs/stable/sql/query_syntax/groupby`, `…/having`, `…/filter`, `/docs/stable/sql/functions/aggregates`,
`/docs/stable/sql/expressions/case`) e troca "conferido no DuckDB local" por "conferido na doc" onde bater; se a
rede continuar fechada, fica como está (o teste roda cada exemplo no motor real de qualquer jeito).

| Comportamento | Resultado no DuckDB local | Portável? |
|---|---|---|
| Coluna no SELECT fora do GROUP BY e fora de agregação | erro de Binder ("must appear in the GROUP BY clause") | sim (padrão; o MySQL antigo aceitava) |
| Agregação no WHERE | erro ("WHERE clause cannot contain aggregates") | sim |
| Ordem lógica | FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT | sim |
| Alias do SELECT no WHERE | **funciona** no DuckDB (`WHERE anual > …`); se o alias tem o nome de uma coluna, o WHERE usa a coluna | **não** (Postgres, SQL Server recusam) |
| Alias no HAVING (`HAVING n > 50`) | funciona | **não** no Postgres/SQL Server |
| Alias e posição no GROUP BY (`GROUP BY faixa`, `GROUP BY 1`) | funcionam | Postgres/MySQL sim; SQL Server/Oracle não |
| `GROUP BY ALL` | funciona | não (só DuckDB; já marcado em `portability.ts`) |
| NULL como grupo | todos os NULL formam **um** grupo | sim |
| COUNT(*) × COUNT(x) × COUNT(DISTINCT x) | `(1),(1),(NULL)` → 3, 2, 1 (DISTINCT e COUNT(x) ignoram NULL) | sim |
| `COUNT(DISTINCT a, b)` | erro | não existe no padrão (MySQL aceita) |
| SUM/AVG/MIN/MAX | ignoram NULL; grupo só com NULL → SUM e AVG NULL, COUNT 0; `COALESCE(SUM(x), 0)` | sim |
| Agregação sem GROUP BY em tabela vazia | 1 linha: `0, 0, NULL, NULL` | sim |
| Mesma consulta **com** GROUP BY em tabela vazia | nenhuma linha | sim |
| HAVING sem GROUP BY | vale para a tabela toda como um grupo | sim |
| `7 / 2` | `3.5` (DOUBLE); `7 // 2` = 3 | **não**: no Postgres/SQL Server inteiro / inteiro = 3 (divisão inteira) |
| `AVG` de inteiro ou DECIMAL | DOUBLE (`avg(2)` aparece como `2.0`) | tipo varia por banco |
| `SUM` de DECIMAL(12,2) | DECIMAL(38,2) | sim |
| `ROUND(2.5)` / `ROUND(13.125, 2)` | 3 / 13.13 | varia em DOUBLE |
| CASE | a primeira WHEN verdadeira vence; sem ELSE → NULL | sim |
| `FILTER (WHERE …)` em agregação | funciona | Postgres sim; SQL Server/MySQL não → use `SUM(CASE WHEN … THEN 1 ELSE 0 END)` |
| `count_if`, `any_value`, `median` | funcionam | não portáveis (`any_value` só em bancos recentes) |
| `ROLLUP` | funciona (linha de total com NULL) | sim, mas fora do D2 |
| Coluna BOOLEAN em `CASE WHEN aceita` | funciona | SQL Server não tem BOOLEAN (BIT, `= 1`) |

Consequências: (a) `portability.ts` ganha `filter` (`FILTER (WHERE`), `countIf` (`count_if(`) e `divInteira`
(`//`); alias no WHERE/HAVING não é detectável por regex com segurança, então vira armadilha nos cartões e na
explicação dos casos; (b) a armadilha "divisão inteira" do roteiro **não acontece no DuckDB**: ensinamos com
`100.0 * … / COUNT(*)` e com um caso de lógica "e no Postgres?"; (c) opções de prever-saida com AVG escrevem
`2.0`, não `2`.

## 2. Conceitos e ordem
Ids (são os do roteiro, seção 6): `agregacao` → `contagem-distinta` → `group-by` → `having` → `case-when` →
`media-de-medias`. Armadilhas de propósito: COUNT(*) × COUNT(col), coluna fora do grupo, GROUP BY a mais, WHERE ×
HAVING, CASE sem ELSE, média de médias (Simpson), divisão inteira em outros bancos, "contar linhas em vez de
clientes". Negócio: taxa de conversão de campanha, ticket médio, faixas de renda, deduplicação de disparos.

## 3. Ampliação do Banco Aurora (o esquema só cresce)
Tudo com sorteio próprio (`mulberry32(seed * 104729 + 23)`), gerado **depois** das tabelas atuais: nenhuma
linha, id ou número existente muda (o teste do D1 continua igual). Função `plantarD2(seed, …)` em
`src/data/aurora.ts`, comentada como `plantarAnomaliasD1`.

**`campanhas`** (8 linhas, fixas, só `custo` varia): `id INTEGER, nome VARCHAR, produto VARCHAR, data_inicio DATE,
data_fim DATE, custo DECIMAL(12,2)`. Produtos: cartao, emprestimo, seguro, investimento, consorcio, conta.
1 Cartão Aurora Mais · 2 Crédito Pessoal Fácil · 3 Seguro Residencial · 4 Investe Aurora · 5 Cartão Platinum ·
6 Consórcio Auto · 7 Portabilidade de Salário · 8 Pix Parcelado. Fica para o D3 juntar com `ofertas`.

**`ofertas`** (~1.200–1.250 linhas): `id INTEGER, campanha_id INTEGER, cliente_id INTEGER, segmento VARCHAR (limpo:
varejo/alta_renda/private), canal VARCHAR (app, email, sms, agencia), data_oferta DATE (dentro da campanha),
aceita BOOLEAN, valor_contratado DECIMAL(12,2)`. No máximo uma oferta por cliente e campanha, salvo os duplicados.
Clientes 1–294 (não os cadastros duplicados).

Padrões plantados (valores definitivos da A1, 24/12, conferidos no DuckDB em Node; `ofertas` tem 1.203 linhas na
semente 1 e 1.240 na 2):

| Padrão | Para quê | Semente 1 | Semente 2 |
|---|---|---|---|
| Campanhas 1–4, 7, 8: 120–260 ofertas, conversão 2–15% | taxa por campanha, HAVING | taxas 7.1/9.5/4.1/10.3/–/–/14.4/5.7 | 11.2/7.0/2.3/8.0/–/–/14.9/5.0 |
| **Simpson** na campanha 5: agência converte mais em cada segmento e menos no total (mistura: app quase só alta_renda, agência quase só varejo) | d2-14, d2-15 | 146 ofertas (taxa 17.1); total agência 13.1% × app 22.6%; alta_renda 37.5 × 31.0; varejo 10.5 × 5.0 | 148 (16.2); 12.5 × 21.7; 37.5 × 30.0; 10.0 × 5.0 |
| Campanha 6 minúscula (10–14 ofertas, metade aceitas) | média de médias | 12 ofertas, 6 aceitas, 50.0% | 12, 6, 50.0% |
| Média das taxas × taxa geral | d2-12, d2-14 | 14.8 × 9.6 | 14.3 × 9.6 |
| Disparos duplicados (mesma campanha e cliente, linha copiada com id novo), 4–8, **fora das campanhas 5 e 6** | d2-05, d2-09 | 6 (campanhas 1, 2, 3, 7, 8, 8) | 7 (1, 1, 2, 2, 3, 7, 7) |
| Aceitas sem `valor_contratado` (~8%, "contrato pendente") | COUNT(*) × COUNT(col) | 116 aceitas, 110 com valor | 119, 108 |

**`transacoes`** (só acréscimo): 5–9 contas com **dois saques no mesmo dia na mesma cidade** (legítimos), valores
≤ R$ 1.000 (o teste "saques acima de R$ 1.000 são só os plantados" continua valendo), em dia sem outro saque da
conta, com ids depois do último (a numeração atual não muda), só de clientes com cidade limpa. Sem isso, `HAVING COUNT(*) > 1`
dava a mesma resposta que `COUNT(DISTINCT cidade) > 1` no chefe (conferido: ambos 6). Com eles (definitivo, A1):
14 × 6 (semente 1: 8 pares legítimos), 15 × 6 (semente 2: 9 pares). Outras quantidades da A1 para os lotes B:
d2-01 388 contas ativas (sem. 2: 399); d2-04 errada 27 linhas nas duas sementes; d2-10 faixas 74/139/83 + 4
inválidas (sem. 1); d2-13 193/87/20 (sem. 1), 205/66/29 (sem. 2); d2-17 com `>= 5` dá 115 e 127 linhas (calibrar N).

Testes de quantidade (A1, `tests/aurora.test.ts`, sementes 1 e 2): tabelas e colunas; 8 campanhas; inversão de
Simpson nas duas sementes (por segmento a agência vence, no total perde); campanha 6 com < 20 ofertas; nº exato de
duplicados por semente e todos fora das campanhas 5/6; aceitas sem valor > 0; COUNT(*)>1 ≠ COUNT(DISTINCT
cidade)>1 nos saques; e **todos os testes do D1 e dos cases sem mudança**.

## 4. Casos (18; ordem = número)
Distribuição: 8 investigação, 2 prever-saida, 2 achar-erro, 2 dados-sujos, 3 lógica (90 s, ≥2 variantes),
1 montar-peças; todo caso com `reflexao`. Números das histórias conferidos na semente 1 (CLAUDE.md, passo 5).

| id | título | tipo | conceitos | área | padrão / consulta |
|---|---|---|---|---|---|
| d2-01 | O tamanho do cofre | investigacao | agregacao | produtos | `COUNT(*), SUM(saldo)` de contas ativas (388 contas na sem. 1) |
| d2-02 | Quem conta o quê | prever-saida | agregacao, contagem-distinta | produtos | mini com NULL e repetido: `COUNT(*), COUNT(x), COUNT(DISTINCT x)` |
| d2-03 | Ofertas por campanha | investigacao | group-by, agregacao | marketing | `campanha_id, COUNT(*)` por campanha |
| d2-04 | O grupo que se partiu | achar-erro | group-by | marketing | errada `GROUP BY campanha_id, canal` (27 linhas) × certa (8) |
| d2-05 | Clientes, não disparos | investigacao | contagem-distinta, group-by | marketing | `COUNT(*)` × `COUNT(DISTINCT cliente_id)` por campanha (duplicados) |
| d2-06 | O CPF que aparece duas vezes | dados-sujos | having, contagem-distinta, group-by | cadastro | `GROUP BY cpf_mascarado HAVING COUNT(*) > 1` (6; fecha o gancho do D1) |
| d2-07 | Antes ou depois do grupo | prever-saida | having, agregacao | marketing | mini: WHERE filtra linhas, HAVING filtra grupos |
| d2-08 | Campanhas que valem a pena | investigacao | having, case-when, agregacao | marketing | taxa > 10% **e** ≥ 100 ofertas (exclui a 6); sem. 1 → 4, 5, 7; sem. 2 → 1, 5, 7 |
| d2-09 | O filtro que não achou ninguém | achar-erro | having, group-by | marketing | errada agrupa também por `id` → 0 linhas; certa acha os disparos duplicados |
| d2-10 | Faixas de renda | investigacao | case-when, agregacao, group-by | produtos | CASE com faixa "inválida" para renda < 0 (4) e ELSE; sem ELSE apareceria NULL |
| d2-11 | A taxa de conversão | investigacao | case-when, agregacao, group-by | marketing | `100.0 * SUM(CASE WHEN aceita THEN 1 ELSE 0 END) / COUNT(*)`, `ROUND(…, 1)` |
| d2-12 | Média das médias | logica | media-de-medias, agregacao | marketing | 13 ofertas a 54% + 400 a 5%: a taxa geral é ~6,5%, não ~29% |
| d2-13 | Segmentos que viram um só | dados-sujos | case-when, group-by | cadastro | CASE junta 'Varejo','VAREJO','alta renda','privado'… → 193/87/20 |
| d2-14 | O canal que parecia pior | investigacao (2 etapas) | media-de-medias, case-when, group-by | marketing | Simpson da campanha 5: por canal, depois por segmento e canal |
| d2-15 | Duas agências, uma conta | logica | media-de-medias | marketing | enigma de Simpson com números abstratos (aprovação por segmento) |
| d2-16 | Conta de guardanapo | logica | agregacao | transacoes | Fermi: PIX/dia de uma agência média; escolher a ordem de grandeza plausível |
| d2-17 | Cliente de todas as campanhas | montar-pecas | contagem-distinta, having, group-by | marketing | `COUNT(DISTINCT campanha_id) >= N` (N a calibrar para 10–30 linhas), peça-isca `WHERE COUNT…` e `COUNT(*)` |
| d2-18 | Dois saques no mesmo dia em cidades diferentes | investigacao, **chefe** | group-by, having, contagem-distinta, agregacao | fraude | ver abaixo |

Cobertura (≥3 casos): agregacao 10 · group-by 11 · having 6 · case-when 5 · contagem-distinta 5 ·
media-de-medias 3. Números das linhas "sem. 1/sem. 2" são do esboço de viabilidade; A1 fixa os definitivos.

**Chefe d2-18** (`anti_decoreba: true`, `ordem: true`):
```sql
SELECT conta_id, data_transacao, COUNT(*) AS saques, COUNT(DISTINCT cidade) AS cidades
FROM transacoes
WHERE tipo = 'saque'
GROUP BY conta_id, data_transacao
HAVING COUNT(DISTINCT cidade) > 1
ORDER BY conta_id, data_transacao
```
Semente 1: 6 linhas (contas 8, 97, 115, 120, 133, 392); semente 2: 6 linhas (contas 3, 16, 106, 194, 216, 232) —
copiar ids falha. Armadilhas que dão resultado diferente (conferido na A1, sem. 1 / sem. 2): `COUNT(*) > 1` → 14 / 15
(pega os saques legítimos); sem `WHERE tipo = 'saque'` → 25 / 20 (PIX e compras em outra cidade); agrupar só por
`conta_id` → 38 / 36. A explicação
cita as três; a `reflexao` pergunta por que `COUNT(DISTINCT cidade)` e não `COUNT(*)`.

## 5. Cartões de conceito (`content/conceitos/d2.yaml`, 6 cartões)
Um por conceito, formato do D1 (resumo ≤ 4 frases, exemplo resolvido com `_mini`, lacuna única, armadilha):
`agregacao` (NULL ignorado; tabela vazia → 1 linha), `contagem-distinta` (3 COUNTs lado a lado), `group-by`
(regra "tudo no SELECT está no GROUP BY ou numa agregação"; ordem lógica), `having` (WHERE antes, HAVING depois;
repetir a agregação em vez do alias, por portabilidade), `case-when` (primeira WHEN vence; sem ELSE vira NULL;
`SUM(CASE…)` como contagem condicional, com FILTER citado como só de alguns bancos), `media-de-medias` (ponderar
pelo tamanho; Simpson). Resultados escritos no texto de `serializeRows` (AVG → `2.0`).

## 6. Nivelamento (`content/nivelamento/d2.yaml`, 12 itens)
2 por conceito, 3 em `having` e `media-de-medias` (os mais traiçoeiros) — total 12 a 14. Mistura de prever-saida
(mini-tabelas próprias, diferentes das dos casos), achar-erro (`consulta_certa` diferente da errada; linhas viram
opções) e logica. Itens-chave: COUNT(*) × COUNT(col) com NULL; agregação em tabela vazia com e sem GROUP BY;
WHERE × HAVING; CASE sem ELSE; média de médias.

## 7. Enigmas
- **Simpson** (d2-15, lógica, 90 s): "A agência Centro aprova mais crédito que a Norte em cada segmento e menos
  no total. Como?" — opções com a explicação da mistura; variantes com hospital/escola trocados por produtos do
  banco (2 variantes, números novos). O d2-14 é o mesmo fenômeno nos dados reais do Aurora.
- **Fermi** (d2-16, lógica, 90 s): estimar PIX por dia numa agência média (clientes ativos × fração que usa PIX ×
  PIX por dia) e escolher a ordem de grandeza; variantes: saques por dia num caixa eletrônico, ofertas por dia de
  uma campanha. Treina checagem de sanidade de um SUM/AVG.
- **Divisão inteira** fica como variante do d2-12 ("no Postgres, `SELECT 39 / 160` devolve?" → 0), com a nota
  de portabilidade.

## 8. Variantes (revisão sem decoreba)
Investigação revisada roda na base B (já existe). Prever-saida e lógica: ≥ 2 variantes cada, com mini-tabelas
ou números novos; o teste já confere que a opção certa de cada variante é a saída real.

## 9. Integração no mapa
A regra existente não muda (`isDistrictUnlocked`): o D2 abre quando todos os conceitos dos casos do D1 estão
dominados e o chefe d1-15 foi resolvido; o nivelamento do D1 conta como domínio. O D2 já está em
`src/map/districts.ts` (Tesouraria, "Marketing e produtos", chefe dos dois saques); basta haver casos com
`distrito: 2`. Ajuste pequeno: o nivelamento hoje só abre o D1 (`PlacementScreen` com `distrito = 1` fixo e rota
`#/nivelamento` sem número) → rota `#/nivelamento/2` e link na seção do D2 da tela inicial. `portability.ts` ganha
as 3 notas novas.

## 10. Ponta a ponta (e2e)
Em `tests/e2e/smoke.cjs` (computador e celular): com progresso semeado no `localStorage` (D1 dominado e chefe
resolvido), o mapa mostra a Tesouraria aberta; sem esse progresso, trancada. Abrir `#/caso/d2-03`, ver o cartão
de `group-by` abrir sozinho, resolver com a consulta digitada; d2-02 (prever-saida) no celular, no modo leve, sem
baixar `.wasm`; `#/nivelamento/2` mostra o primeiro item.

## 11. Riscos
1. **Mudar números do D1 ao ampliar o Aurora** → sorteio separado, só acréscimo, ids novos no fim; rodar a suíte
   inteira antes do commit da A1.
2. **Consulta oficial que passa no DuckDB e falha num banco real** (alias no HAVING/WHERE, FILTER) → regra das
   consultas oficiais + notas novas em `portability.ts` + revisão (C2).
3. **Empate e arredondamento**: taxas com `ROUND(…, 1)` podem empatar; todo ORDER BY com desempate pela chave;
   comparação com a tolerância numérica que já existe.
4. **Simpson frágil** (os números mudam se o gerador de clientes mudar) → teste da inversão nas duas sementes,
   não de números fixos; números do texto conferidos num teste.
5. **Prever-saida com DOUBLE** (`2.0`, `33.333333333333336`) → mini-tabelas com resultados exatos ou ROUND.
6. **Tamanho**: +~1.250 linhas no Aurora; carga no navegador e build do artifact conferidos no e2e.

## Conferido
- **Task A2 (cartões e nivelamento do D2), 24/12/2026:** tentei de novo a doc oficial (`duckdb.org/docs/stable/sql/query_syntax/groupby`)
  e a rede seguiu fechada (proxy recusou `duckdb.org`, HTTP 403). As afirmações dos cartões
  (`content/conceitos/d2.yaml`) e do nivelamento (`content/nivelamento/d2.yaml`) ficam **conferidas no DuckDB local**
  (v1.5.4, `tests/node/duckNode.ts`), não na doc. O teste roda cada exemplo resolvido, cada opção da lacuna e cada resposta
  do nivelamento no motor; além disso conferi à mão: agregação sem linhas → `0, NULL, NULL, NULL, NULL`
  (COUNT, SUM, AVG, MIN, MAX); `HAVING n > 1` com alias funciona no DuckDB; `COUNT(UNIQUE x)` e `WHERE` depois do
  `GROUP BY` dão erro de sintaxe; `AVG(COALESCE(x, 0))` conta o NULL como 0; o grupo NULL sai no fim do `ORDER BY`.
  As notas sobre outros bancos (alias no HAVING recusado no Postgres/SQL Server, MySQL antigo aceitando coluna fora do
  GROUP BY, FILTER e count_if só em alguns bancos) vêm da tabela da seção 1, sem conferência na doc nesta sessão.
