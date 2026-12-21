# Projeto 2: Trilha de Seleção (design)

Data: 2026-12-21 · Status: aprovado pela direção do pacote (Prompt 13 de
`2026-12-20-detetive-aprofundamento.md`), que é a fonte; este documento fixa as decisões de construção.

## Objetivo
Treinar, dentro do jogo, o que as seleções de estágio em dados cobram de janeiro a março de 2027: teste de
raciocínio cronometrado, estudo de caso, entrevista comportamental e entrevista técnica. Um prédio novo no mapa,
**Centro de Seleção**, aberto desde o início e fora da ordem dos distritos.

**Pronto quando:** simulado de 10 min jogável no computador e no celular, 8 cases completos e testados, banco de
histórias e cartões técnicos funcionando com revisão, tudo sincronizando, testes e e2e passando.

## Regras que valem para tudo
- Textos com "você", sem flexão de gênero. Dados 100% sintéticos, gerados por semente.
- Tudo funciona com toque e **no modo leve** (celular), exceto a etapa SQL dos cases, que fica para o computador
  (como as investigações). Nada novo pode puxar DuckDB, Phaser ou o editor no modo leve.
- Nenhuma figura externa: as figuras das matrizes são SVG gerado pelo próprio código.
- Lógica pura com testes Vitest antes (TDD); conteúdo conferido por teste.

## Rotas (hash)
`#/selecao` (Centro de Seleção) · `#/selecao/testes` · `#/selecao/simulado/10` e `/20` ·
`#/selecao/treino/<categoria>` · `#/selecao/cases` · `#/selecao/case/<id>` · `#/selecao/entrevista`.

## 1. Sala de Testes (src/aptidao/)
Tipos compartilhados em `src/aptidao/types.ts` (já no repositório; não mudar sem registrar no plano):
`CategoriaAptidao`, `Dificuldade`, `Questao`, `Gerador`. Um arquivo por categoria:
`sequencias.ts`, `matrizes.ts`, `porcentagem.ts`, `tabelas.ts`, `logica.ts`, `deducao.ts`, `velocidade.ts`,
cada um exportando `gerar: Gerador` (`(seed, dificuldade) => Questao`, determinístico). Registro em
`src/aptidao/index.ts` (`GERADORES`, `CATEGORIAS`, `ROTULOS`).
- Conteúdo de cada categoria: o do Prompt 13 (sequências aritméticas, geométricas, intercaladas, 2ª ordem,
  tipo Fibonacci; matrizes 3×3 com regras de forma, cor, quantidade e rotação; porcentagem em cadeia, p.p. × %,
  regra de três, juros simples e compostos curtos; tabela ou gráfico de barras; se-então, contrapositiva, negação
  de "todo"/"algum", Wason; dedução por eliminação com 3–4 pistas; velocidade: comparar listas de códigos).
- 4 ou 5 opções, distratores de erros típicos (somar porcentagens em cadeia, confundir p.p. com %, errar o
  passo da sequência…), sem opções repetidas; explicação que confere com a resposta. 1.000 sementes válidas.
- **Simulado** (`src/aptidao/simulado.ts`): 10 min/12 questões e 20 min/25 questões, dificuldade crescente,
  categorias misturadas, pode pular e voltar, cronômetro visível; ao zerar, entrega. Resultado: nota geral e por
  categoria, tempo médio por questão; cada categoria errada entra na revisão espaçada como item
  `apt:<categoria>` (a revisão gera uma questão nova da categoria, nunca a mesma semente).
- **Treino livre** por categoria e **treino do ponto fraco** (a categoria com pior acerto nos últimos 7 dias,
  pelos eventos).
- Eventos: `modo: 'aptidao'`, `caseId` = id da questão, `tipo` = categoria, `segundos` medidos.

## 2. Sala de Cases (content/cases/, src/selecao/)
- Formato em `src/selecao/cases.ts` (parse + validação), um YAML por case em `content/cases/`. Etapas, na ordem:
  1. `pedido` (múltipla escolha: qual é a pergunta de negócio), 2. `estrutura` (árvore de hipóteses certa,
  múltipla escolha), 3. `estimativa` (número com `faixa: [min, max]` aceita, estilo Fermi, com o raciocínio de
  referência), 4. `sql` (consulta no Aurora ou numa base do setor; `consulta_oficial` + `correcao`), 5.
  `indicadores` (escolher 2 a 3 de uma lista; conjunto certo + aceitáveis), 6. `recomendacao` (até 3 frases;
  autoavaliação por lista: respondeu a pergunta? tem número? tem próximo passo? tem risco?).
  Opções erradas com `por_que`. Um case resolve quando as etapas 1–5 estão certas e a 6 foi escrita e avaliada.
- 8 cases: telecom (churn de planos), banco (inadimplência por canal), seguros (sinistros fora do padrão),
  locação de carros (ocupação da frota), varejo/beleza (queda de vendas de uma loja), cimento (participação por
  região), energia (consumo e inadimplência), BI (montar um painel: escolher gráficos e indicadores; nesse a
  etapa 4 pode ser escolher o gráfico em vez de SQL).
- Bases do setor: `src/data/setores/<setor>.ts` → `Table[]` (mesmo tipo do Aurora), tabelas com prefixo do setor
  (`tel_`, `seg_`, `loc_`, `var_`, `cim_`, `ene_`, `bi_`; banco usa o Aurora), carregadas só quando o case pede.
  Padrões plantados e números conferidos por teste nas sementes 1 e 2; a etapa SQL é anti-decoreba (base B).
- Eventos: `modo: 'case'`, `caseId` = `<case>#<n>` por etapa.

## 3. Sala de Entrevista (content/entrevista/, src/selecao/)
- **Histórias STAR**: quem joga escreve (situação, tarefa, ação, resultado, tema, palavras-chave) a partir de
  modelos com perguntas-guia (projeto com dados públicos, hackathon, rotina de back-office com relatórios e
  fechamento diário, um erro que virou aprendizado). Guardadas em `Progress.historias` e sincronizadas
  (`hist:<id>` na tabela `progresso`; mesma regra de mescla: mais recente vence, apagar = marca `apagada`).
- **Perguntas comportamentais** sorteadas (conte sobre você, por que dados, conflito, erro, prazo apertado,
  equipe, por que esta empresa), cronômetro de 2 min, a história sugerida (por tema), autoavaliação (tem
  resultado com número? até 2 min? respondeu o perguntado?). Evento `modo: 'entrevista'`.
- **Cartões técnicos** com revisão espaçada (`tec:<id>` em `reviews`): SQL, Excel, Power BI, estatística, Python,
  conforme o Prompt 13. Formato: pergunta, resposta curta, exemplo, armadilha, `fonte` (nome da documentação
  oficial a conferir). A rede da nuvem não alcança a documentação da Microsoft: cada cartão de Excel/DAX fica com
  `conferido: false` até alguém conferir, e a tela mostra "resposta ainda não conferida na documentação".
- **Modo inglês** opcional: cada pergunta tem `en` além de `pt`.

## 4. Integração
- Mapa: prédio "Centro de Seleção" (`src/map/districts.ts` ganha um item especial, sem número de distrito).
- Sessão de hoje: +1 item da Trilha por dia (5–10 min): revisão `apt:`/`tec:` vencida, senão um treino do
  ponto fraco.
- Perfil: evolução por categoria de raciocínio (acerto e tempo médio por semana).
- Sync: `Progress` ganha `historias`; eventos e revisões novas usam o que já existe.

## Fora deste projeto
Pyodide, distritos novos, voz/gravação na entrevista, correção automática de texto livre (a recomendação e as
respostas são autoavaliadas).
