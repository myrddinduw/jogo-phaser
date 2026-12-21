# Trilha de Seleção (Projeto 2) Implementation Plan

> Executado por agentes (um por task, em worktrees isoladas), coordenado nesta sessão. TDD em cada task.

**Goal:** Centro de Seleção no jogo: Sala de Testes (raciocínio cronometrado), Sala de Cases (8 cases em etapas)
e Sala de Entrevista (histórias STAR, perguntas comportamentais, cartões técnicos com revisão).

**Architecture:** geradores puros por semente em `src/aptidao/`; cases e entrevista como conteúdo YAML validado
em `src/selecao/`; bases de setor como o Aurora (`src/data/setores/`); progresso reaproveita eventos e revisões
e ganha `historias`; telas React novas em `src/ui/selecao/`, carregadas sob demanda.

**Tech Stack:** o mesmo do Projeto 1 (React 19, Vite 8, TS, Vitest, DuckDB-WASM, Playwright no e2e).

**Spec:** `docs/superpowers/specs/2026-12-21-trilha-selecao-design.md` (fonte: Prompt 13 do pacote
`docs/superpowers/specs/2026-12-20-detetive-aprofundamento.md`).

## Global Constraints
- Textos com "você", sem flexão de gênero. Dados sintéticos por semente.
- Modo leve não carrega DuckDB, Phaser nem editor; a etapa SQL dos cases fica para o computador.
- `src/aptidao/types.ts` é o contrato da Sala de Testes. Eventos novos: `modo` 'aptidao' | 'case' | 'entrevista'.
- Revisões novas usam `reviews` com ids `apt:<categoria>` e `tec:<cartao>`.

## Review Focus
1. Gerador que, para alguma semente, produz opções repetidas ou resposta fora das opções (testar 1.000 sementes).
2. Simulado que perde o tempo ou as respostas ao trocar de questão, ao girar o celular ou ao recarregar.
3. Número de um case (estimativa, SQL) que não confere com a base gerada (testar sementes 1 e 2).
4. História STAR apagada que "ressuscita" depois do sync entre aparelhos.
5. Tela da Trilha que puxa DuckDB/Phaser/editor no modo leve.

## Onda A (paralela)
### Task A1: geradores de raciocínio (exceto matrizes)
Files: `src/aptidao/{sequencias,porcentagem,tabelas,logica,deducao,velocidade,index}.ts`, `tests/aptidao.test.ts`.
`index.ts` exporta `GERADORES: Partial<Record<CategoriaAptidao, Gerador>>`, `CATEGORIAS`, `ROTULOS` (a matriz é
registrada na junção). Testes: 1.000 sementes × 3 dificuldades por categoria → resposta entre as opções, opções
distintas (4 ou 5), explicação cita o valor certo, mesma semente = mesma questão, dificuldade maior = passos
maiores; casos conhecidos fixos por categoria (ex.: aumento de 10% e depois 10% = 21%, não 20%).
### Task A2: matrizes em SVG
Files: `src/aptidao/matrizes.ts`, `tests/matrizes.test.ts`. Grade 3×3 com a 9ª célula vazia; regras por linha
(forma, cor, quantidade, rotação; 1 regra na dificuldade 1, 2 na 2, 3 na 3); `figuraSvg` e `opcoesSvg` com
SVG válido (viewBox, sem script, sem href externo, cores com bom contraste e também padrões para daltonismo).
Testes: 1.000 sementes válidas; a opção certa é a única que satisfaz todas as regras; SVG sem `<script`/`href=`.
### Task A3: Sala de Cases — formato, bases de setor e 8 cases
Files: `src/selecao/cases.ts`, `src/data/setores/*.ts`, `content/cases/*.yaml`, `tests/cases.test.ts`,
`tests/node/duckNode.ts` (opção `extra: Table[]`). Testes: formato; cada etapa SQL roda nas sementes 1 e 2 e é
estável; números citados conferidos; faixa da estimativa contém o valor de referência; indicadores certos ⊂
opções; padrões plantados com contagem exata.
### Task A4: Sala de Entrevista — conteúdo e progresso
Files: `content/entrevista/{comportamentais,tecnicas,modelos-star}.yaml`, `src/selecao/entrevista.ts`,
`src/progress/{model,sync,store}.ts` (+ `historias`, modos de evento novos), `tests/entrevista.test.ts`,
`tests/sync.test.ts`. Testes: formato e textos pt/en; cartões com `fonte` e `conferido`; histórias sincronizam
(mais recente vence; apagada não volta; progresso antigo sem `historias` carrega).

## Onda B (depois da A)
### Task B1: telas da Sala de Testes + simulado
`src/aptidao/simulado.ts` (puro, testado: montar 12/25 com dificuldade crescente, pular/voltar, nota por
categoria, tempo médio, itens `apt:` para a revisão, ponto fraco dos últimos 7 dias) e telas em
`src/ui/selecao/` (simulado, treino livre, resultado), estado do simulado sobrevive a recarregar.
### Task B2: telas da Sala de Cases
Etapas na ordem, estimativa com faixa, SQL com o motor do Projeto 1 (runner com as tabelas do setor), indicadores,
recomendação com autoavaliação; modo leve mostra as etapas sem SQL e marca "termine no computador".
### Task B3: telas da Sala de Entrevista
Banco de histórias (criar, editar, apagar), pergunta sorteada com cronômetro de 2 min e história sugerida,
autoavaliação, cartões técnicos com revisão, alternância pt/en.
### Task B4: integração
Roteador (`#/selecao…`), prédio "Centro de Seleção" no mapa, Sessão de hoje (+1 item da Trilha), Perfil
(evolução por categoria por semana), revisão `apt:`/`tec:` na fila de revisão.

## Onda C
### Task C1: e2e da Trilha (simulado de 10 min no computador e no celular, um case completo, uma história
salva e um cartão revisado; modo leve sem arquivos pesados) + CLAUDE.md (como criar case, cartão técnico,
gerador). ### Task C2: revisão do branch inteiro (agente só leitura) e correção dos achados importantes.

## Pendências menores do Projeto 1 (entram se couberem, numa task própria)
Tolerância numérica por diferença; Cancelar durante o carregamento; aviso quando o link de login abre noutro
navegador; modo leve ao girar o celular; mais enigmas de lógica no D1.
