# Detetive de Dados — Design

Data: 2026-12-20 · Status: aprovado; emendado em 20/12 com o pacote `2026-12-20-detetive-aprofundamento.md`

## 1. Intenção e porquê

Quem joga quer se tornar **cientista de dados pleno numa instituição financeira**. Já tem SQL em nível intermediário,
Python de iniciante (emenda 28/12: os distritos 8 e 9 são curso completo desde a base, não nivelamento) e cursa
Estatística (emenda 20/12). Sessões curtas e focadas.

**Direção nova (20/12):** o jogo também prepara para as seleções de estágio em andamento (entrevistas de janeiro a
março de 2027): teste de raciocínio cronometrado, estudo de caso, entrevista comportamental e técnica (SQL, Excel,
Power BI, estatística). Por isso a **Trilha de Seleção** é o Projeto 2, antes do Distrito 2 (seção 10).

Textos da tela falam com quem joga por **"você"**, sem flexão de gênero. O jogo é a ferramenta de estudo principal: ensina, do básico ao nível pleno,
tudo o que essa vaga exige, com **muitos enigmas e treino de raciocínio lógico**, usando dados e problemas
de banco reais (fraude, crédito, risco, cobrança, marketing, atendimento).

Ela estuda **no computador** (editor de código completo) e **no celular** (versão leve), alternando entre os dois,
então o progresso precisa sincronizar sozinho.

Sucesso = ela termina cada etapa conseguindo resolver, sem ajuda, problemas parecidos com os de uma entrevista e do
dia a dia de um banco, e sai com projetos de portfólio.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**
- Ensinar com profundidade: explicação curta → prática → enigma → revisão espaçada do que errou.
- Treinar raciocínio, não só sintaxe: dedução, prever saída, achar erro, dados sujos, lógica pura.
- Código de verdade: SQL (e depois Python) roda no navegador sobre dados de banco realistas.
- Funcionar em computador e celular, com progresso sincronizado por login de e-mail.
- Conteúdo fácil de ampliar: um caso novo é um arquivo, sem mexer no código.

**Não-objetivos (por agora)**
- Multijogador, ranking público, loja, monetização.
- Tutor de IA dentro do jogo.
- Substituir experiência profissional — o jogo dá conhecimento e portfólio.

**Anti-objetivos (seria fracasso mesmo funcionando)**
- Respostas que se acertam por tentativa e erro ou decorando, sem entender.
- "Jogo" que atrasa o estudo: animação longa, cliques demais até chegar no exercício.
- Conteúdo errado: todo caso tem a resposta oficial testada automaticamente.
- Ensinar SQL que só funciona no jogo: o dialeto ensinado deve valer em bancos reais (SQL padrão; diferenças de
  Oracle/SQL Server/PostgreSQL são comentadas quando aparecem).

## 3. Restrições

- Site estático (sem servidor próprio). Abre em navegador de computador e de celular.
- Tudo de código roda no navegador: DuckDB-WASM (SQL) e, a partir da etapa de Python, Pyodide.
- Celular: tela pequena e teclado ruim para código → versão leve não exige digitar código longo.
- Progresso no Supabase (plano gratuito), login por link mágico de e-mail. Precisa funcionar **offline** e sincronizar
  quando voltar a internet; o progresso local nunca se perde.
- Sem segredos no código: a chave pública (anon) do Supabase é pública por natureza; as regras de acesso (RLS)
  garantem que cada pessoa só leia/escreva o próprio progresso.
- Dados 100% sintéticos (gerados por script com semente fixa), sem dados reais de pessoas.
- Textos em português do Brasil.

## 4. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **1. Site com editor + Phaser só no mapa** (escolhida) | Editor de verdade, bom no celular; Phaser onde é jogo; casos como arquivos | Mais peças no começo |
| 2. Tudo dentro do Phaser | Mais "cara de jogo" | Digitar código em canvas é ruim (copiar/colar, teclado do celular) |
| 3. JupyterLite (notebooks) | Ambiente completo de trabalho | Quase sem jogo, sem correção automática, pesado no celular |

A jogadora escolheu a **abordagem 1**. A 3 pode voltar no fim, como etapa de "projeto de verdade".

## 5. Como funciona (o que ela vê e faz)

### 5.1 A cidade e o roteiro
Mapa da cidade (Phaser). Cada **distrito** é uma etapa do roteiro; fica bloqueado até a anterior estar dominada.
Cada distrito tem uma área do banco como cenário.

| # | Distrito | Conteúdo | Área do banco |
|---|---|---|---|
| 1 | Agência Central | SELECT, WHERE, ORDER BY, LIMIT, operadores, NULL e lógica de três valores, qualidade de dados | Atendimento / cadastro |
| 2 | Tesouraria | Agregações, GROUP BY, HAVING, CASE | Marketing / produtos |
| 3 | Câmara de Compensação | JOINs (todos os tipos), chaves, armadilha de linhas duplicadas | Transações / cartões |
| 4 | Arquivo Morto | Datas, textos, qualidade de dados, deduplicação | Cobrança |
| 5 | Subsolo | Subconsultas, CTEs, consultas encadeadas | Fraude |
| 6 | Torre de Risco | Funções de janela, coortes, safras, rolagem de atraso | Crédito / risco |
| 7 | Sala de Máquinas | Desempenho, índices, plano de execução, modelagem (normalização, estrela) | Engenharia de dados |
| 8 | Laboratório Python | Lógica de programação: variáveis, tipos, condições, laços, funções, estruturas | — |
| 9 | Mesa de Análise | pandas e NumPy: o que ela faz em SQL, agora em Python | Todas |
| 10 | Observatório | Estatística e probabilidade: distribuições, testes de hipótese, A/B, intervalos | Marketing / produtos |
| 11 | Galeria | Visualização e comunicação de resultados | Todas |
| 12 | Central de Modelos | ML: regressão, classificação, validação, métricas, variáveis, desbalanceamento, explicabilidade | Crédito (score), fraude, churn |
| 13 | Conselho | Projetos de portfólio, Git, boas práticas, noções de produção e regulação (LGPD, explicabilidade de crédito) | Todas |

O conteúdo detalhado de cada distrito será escrito como projeto próprio. Ordem de construção na seção 10;
conceitos por distrito na seção "Roteiro aprofundado".

**Ciclo de ensino de cada conceito (emenda 20/12, PRIMM):** cartão de conceito com exemplo resolvido → exemplo com
lacuna para prever → casos (prever, rodar, investigar, modificar, criar) → reflexão curta depois do acerto →
revisão espaçada **com variação** (outra base ou outra variante, nunca o mesmo item) em fila intercalada.
Confiança ("Chute / Acho que sim / Tenho certeza") antes de entregar previsões e enigmas; cada tentativa vai para
um registro de eventos exportável em CSV, que quem joga analisa nos Distritos 9 e 10.

### 5.2 Tipos de desafio
Cada caso usa um tipo:
- **Investigação** (computador): pergunta de negócio + pistas → ela escreve a consulta → o jogo confere o resultado.
- **Prever a saída** (computador e celular): mostra uma consulta e uma tabela pequena; ela escolhe/preenche o resultado antes de rodar.
- **Achar o erro** (computador; no celular, apontar a linha): consulta "de outro detetive" com resultado errado.
- **Dados sujos** (computador): achar e tratar o problema antes de responder.
- **Lógica pura** (computador e celular): enigma curto sem código (dedução, sequência, condições, tabela-verdade).
- **Montar peças** (celular): monta a consulta tocando em blocos (cláusulas, colunas, condições).

### 5.3 Tela de caso (computador)
```
┌──────────────────────────────────────────────────────────────┐
│ Caso 1.4 — O cliente sem telefone          [Dica] [Tabelas] │
├───────────────────────┬──────────────────────────────────────┤
│ História + pergunta   │  Editor SQL (CodeMirror)            │
│ Pistas                │  SELECT ...                          │
│ Conceito do caso      │                                      │
│ (texto curto)         │  [Executar]  [Entregar resposta]     │
│                       ├──────────────────────────────────────┤
│                       │  Resultado (tabela) / mensagem       │
└───────────────────────┴──────────────────────────────────────┘
```
- **Executar** roda à vontade, sem penalidade. **Entregar** confere contra a resposta oficial.
- Ao errar, o jogo diz *o que* está diferente (linhas a mais/menos, coluna errada, ordem), nunca a resposta.
- **Dicas em 3 níveis**: direção → conceito → esqueleto da consulta. Usar dica reduz a nota do caso, não bloqueia.
- Depois de acertar: explicação da solução oficial e de uma alternativa, e o "porquê" de banco por trás.

### 5.4 Versão leve (celular)
Abre automaticamente em tela estreita (e pode ser escolhida no computador). Mostra a **revisão do dia**
(itens errados voltando em intervalos crescentes), enigmas de lógica pura, "prever a saída", "montar peças"
e leitura das explicações. Casos de investigação aparecem marcados "para o computador".

### 5.5 Domínio e revisão
- Cada caso ensina um ou mais **conceitos** (ex.: `null-logica`, `left-join`). O domínio de um conceito sobe ao acertar
  sem dica e cai ao errar.
- Um distrito se abre quando os conceitos do anterior passam do limite de domínio **e** o caso-chefe foi resolvido.
- Itens errados entram na **revisão espaçada** (1, 3, 7, 14, 30 dias).

### 5.6 Correção automática
- A consulta dela e a oficial rodam no mesmo banco. Compara-se o **conjunto de linhas** (ou a sequência, se o caso
  exigir ordem), ignorando nomes de colunas por padrão e com tolerância numérica configurável.
- **Anti-decoreba**: casos marcados como tal rodam também num segundo banco (outra semente). Só acerta quem acerta
  nos dois — uma consulta com valores "chumbados" falha.

### 5.7 Dados do banco fictício
Script gera, com semente fixa, um banco "Banco Aurora" com tabelas como `clientes`, `agencias`, `contas`,
`cartoes`, `transacoes`, `emprestimos`, `parcelas`, `campanhas`, `atendimentos`. Inclui de propósito: NULLs,
duplicatas, datas inconsistentes, padrões de fraude e de inadimplência plantados para os casos encontrarem.
O banco é gerado no build e carregado no DuckDB do navegador (arquivo Parquet ou SQL).

### 5.8 Formato de um caso
Um arquivo YAML por caso em `content/<distrito>/<caso>.yaml`: id, título, tipo, conceitos, história, pergunta,
pistas, dicas (3), consulta oficial, regras de correção (ordem, tolerância, anti-decoreba), explicação, alternativa.
Um teste automático roda **todas** as consultas oficiais e falha se alguma quebrar ou retornar vazio sem querer.
Tipos sem execução livre têm campos próprios: *prever a saída* e *lógica pura* trazem `opcoes` (ou resposta digitada
curta) e `resposta`; *montar peças* traz `pecas` e a ordem/combinação válida; *achar o erro* traz `consulta_errada` e a
`linha_do_erro`. No build, o resultado esperado desses casos é pré-calculado, então **o celular não precisa carregar o
DuckDB** para a versão leve.

### 5.10 Nivelamento
Como ela já sabe um pouco de SQL, o Distrito 1 começa com um **teste de nivelamento opcional** (~10 itens rápidos).
Conceitos que ela acerta entram como já dominados (casos ficam disponíveis, mas não obrigatórios). Nada é pulado
em silêncio: o mapa mostra o que foi validado pelo nivelamento.

### 5.11 Ritmo
Cada caso cabe em 5–15 minutos; itens do celular em 1–3 minutos. A tela inicial sugere a sessão do dia:
revisão pendente primeiro, depois o próximo caso.

### 5.9 Progresso e login
- Progresso salvo sempre localmente primeiro (IndexedDB/localStorage).
- Com login (link mágico por e-mail no Supabase), sincroniza: uma tabela `progresso` com uma linha por pessoa e
  caso, regra RLS "só o dono". Conflito: vence o registro mais recente por caso; domínio é recalculado a partir dos
  registros.
- Jogar sem login funciona; o login só adiciona a sincronização.

## 6. Primeiro projeto (o que será construído agora)

**Base do jogo + Distrito 1 (Agência Central)**:
1. Estrutura do site (Vite + TypeScript, React para as telas, Phaser para o mapa), rotas: mapa, caso, revisão, perfil.
2. Gerador do Banco Aurora (tabelas necessárias para o Distrito 1 e 2) + teste.
3. Motor de casos: leitura do YAML, execução no DuckDB-WASM, correção, dicas, explicação.
4. Tela de caso no computador com CodeMirror (SQL, autocompletar com nomes de tabelas/colunas) e visualizador de tabelas.
5. Versão leve do celular: revisão do dia, lógica pura, prever a saída, montar peças.
6. Domínio, revisão espaçada e desbloqueio de distritos.
7. Supabase: login por e-mail + sincronização (com o jogo funcionando sem login).
8. Mapa da cidade no Phaser (Distrito 1 aberto, os outros visíveis e trancados).
9. **Distrito 1 completo: ~15 casos** cobrindo todos os tipos de desafio + caso-chefe, e o teste de nivelamento.
10. Publicação num endereço acessível do celular.

Pronto quando: ela consegue jogar o Distrito 1 inteiro no computador, fazer a revisão no celular, e o progresso
aparece nos dois; todos os testes e o teste das consultas oficiais passam.

## 7. Decisões de como construir (chamadas do construtor, registradas)

- **React** para as telas (ecossistema e componentes de editor maduros); Phaser só no mapa.
- **CodeMirror 6** com `@codemirror/lang-sql` (leve e bom no celular).
- **DuckDB-WASM** como motor SQL (SQL moderno, funções de janela, Parquet). Carregado sob demanda, só quando um
  caso precisa executar código.
- **YAML** para os casos.
- **Vitest** para lógica e conteúdo; Playwright para um teste de ponta a ponta do fluxo principal.
- Hospedagem: serviço estático gratuito que publique a partir de repositório privado (Netlify, Vercel ou Cloudflare
  Pages) — escolha no plano.

- A cena provisória atual (`BootScene`) é substituída pelo mapa; o `CLAUDE.md` é atualizado com a nova estrutura.
- Limites de domínio (chamada do construtor, ajustável): conceito dominado com 3 acertos sem dica em casos diferentes.

## 8. O que fica para quem constrói decidir

Visual (cores, fontes, ilustrações — formas simples no começo), textos exatos dos casos, limites numéricos do domínio,
estrutura interna de pastas, e se o banco vai em Parquet ou script SQL.

## 9. Dependências da jogadora

- Criar uma conta no Supabase e um projeto; me passar a URL do projeto e a chave anon (pública).
  O endereço do projeto precisa ser liberado na rede do ambiente de nuvem.
- Criar conta no serviço de hospedagem escolhido e conectar o repositório.

## Roteiro aprofundado (emenda 20/12)

Cada distrito: 12 a 20 casos, todos os tipos de desafio, um caso-chefe, cada conceito em pelo menos 3 casos, cartões
de conceito, nivelamento próprio e variantes para revisão. Ordem PRIMM dentro de cada conceito.

1. **Agência Central** (atendimento e cadastro): `select-colunas`, `where-filtros`, `ordenacao-limite`, `null-logica`,
   `operadores-logicos`, `qualidade-dados`. IN, BETWEEN, LIKE, desempate no ORDER BY, AND/OR com parênteses,
   `IS NULL` × `= NULL`. Enigmas no formato de teste de seleção, com modo cronometrado. **Chefe: o cadastro fantasma.**
2. **Tesouraria** (marketing e produtos): `agregacao`, `group-by`, `having`, `case-when`, `contagem-distinta`,
   `media-de-medias`. Armadilhas: COUNT(*) × COUNT(col), WHERE × HAVING, média de médias, divisão inteira.
   **Chefe: dois saques no mesmo dia em cidades diferentes.**
3. **Câmara de Compensação** (transações e cartões): `inner-join`, `left-join`, `anti-join`, `cardinalidade`, `chaves`,
   `self-join`. Armadilhas: JOIN que duplica soma, NOT IN com NULL, filtro no WHERE que transforma LEFT em INNER.
   Chefe: conciliação de duas fontes que não batem.
4. **Arquivo Morto** (cobrança): `datas`, `textos`, `deduplicacao`, `padronizacao`, `faixas-de-atraso`. Chefe: fila de cobrança priorizada.
5. **Subsolo** (fraude): `subconsulta`, `cte`, `exists`, `consultas-encadeadas`, `regras-de-fraude`; enigma de taxa-base. Chefe: rede de contas laranja.
6. **Torre de Risco** (crédito e risco): `row-number`, `rank`, `lag-lead`, `janela-movel`, `safra`, `rolagem`,
   `over30-over90`, `percentis`; perda esperada PD × LGD × EAD (conceitual). Chefe: qual safra piorou e desde quando.
7. **Sala de Máquinas** (engenharia de dados): `plano-de-execucao`, `indices`, `normalizacao`, `esquema-estrela`,
   `granularidade`, noções de Spark. Chefe: redesenhar a tabela de transações para o painel diário.
8. **Laboratório Python**: `tipos`, `condicoes`, `lacos`, `funcoes`, `listas-dicionarios`, `compreensoes`, `excecoes`,
   `mutabilidade`. Chefe: motor de regras de aprovação em Python.
9. **Mesa de Análise** (pandas e NumPy): `filtrar`, `groupby`, `merge-validate`, `pivot`, `datas-pandas`, `rolling-shift`,
   `ausentes`, `vetorizacao`. Chefe: analisar o próprio registro de estudo exportado do jogo.
10. **Observatório** (estatística): `distribuicoes`, `media-mediana`, `bayes-taxa-base`, `amostragem-vies`,
    `teste-hipotese`, `intervalo-confianca`, `ab-test`, `simpson`, `sobrevivencia`. Chefe: o A/B da campanha de cartão que "deu certo".
11. **Galeria** (visualização e comunicação): `escolha-do-grafico`, `eixos-e-escala`, `mensagem-em-uma-frase`, `painel`. Chefe: uma página para a diretoria.
12. **Central de Modelos** (ML): `alvo-e-janelas`, `vazamento`, `out-of-time`, `logistica`, `arvores-boosting`, `auc-gini`,
    `ks`, `psi`, `iv-woe`, `calibracao`, `corte-por-custo`, `desbalanceamento`, `explicabilidade`, `monitoramento`. Chefe: score de crédito com relatório de validação.
13. **Conselho** (portfólio e regulação): `git`, `reprodutibilidade`, `lgpd-art-20`, `perda-esperada-4966`, `pld`,
    `nocoes-de-llm`, `entrevista-tecnica`. Chefe: projeto de portfólio publicado no GitHub.

A partir do Distrito 3, quando o Pyodide estiver integrado, cada distrito de SQL ganha 2 ou 3 casos espelho em pandas.
O esquema do Banco Aurora só cresce; cada distrito declara as tabelas que usa.

## 10. Ordem de construção (emenda 20/12)

1. **Projeto 1**: base + Distrito 1, com as emendas do pacote de aprofundamento.
2. **Projeto 2: Trilha de Seleção** (prédio "Centro de Seleção", aberto desde o início): Sala de Testes (raciocínio
   cronometrado com geradores por semente e simulados de 10 e 20 min), Sala de Cases (8 cases em etapas, um por setor
   das vagas) e Sala de Entrevista (histórias STAR, perguntas comportamentais com cronômetro, cartões técnicos de
   SQL, Excel, Power BI, estatística e Python, modo inglês opcional).
3. Distrito 2 (GROUP BY), Distrito 3 (JOINs) e um distrito curto de **Planilhas e Power BI** (prever o resultado de
   fórmulas e medidas DAX em tabelas pequenas, com a equivalência em SQL).
4. Depois, o resto do roteiro.

Detalhes de cada projeto: `docs/superpowers/specs/2026-12-20-detetive-aprofundamento.md` (Prompts 12 e 13).
