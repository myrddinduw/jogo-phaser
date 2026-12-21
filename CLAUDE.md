# Detetive de Dados

Jogo web para aprender SQL → Python → ciência de dados até o nível pleno, com casos de um banco fictício
(Banco Aurora). Design: `docs/superpowers/specs/2026-12-20-detetive-de-dados-design.md`.
Quem mantém o projeto trabalha em sessões na nuvem e continua pelo celular: responda em **português**.

## Comandos
- `npm run dev` — servidor de desenvolvimento (porta 5173)
- `npm test` — testes (Vitest): lógica, motor SQL e **todo o conteúdo** (roda cada consulta oficial no DuckDB)
- `npm run typecheck` · `npm run build`
- `npm run e2e` — build + teste de ponta a ponta no Chromium (computador e celular; `tests/e2e/smoke.cjs`)
- `bash scripts/screenshot.sh [pasta]` — screenshots de computador e celular
- `bash scripts/build-artifact.sh` — build para publicar como página do claude.ai (só o DuckDB "eh", com o `.wasm` em gzip,
  descompactado no navegador, para caber no limite de 32 MiB por arquivo)

## Estrutura
- `src/app/` — roteador por hash (`#/caso/d1-03`), App, modo leve (`useMobile`)
- `src/data/` — gerador do Banco Aurora (semente 1 = treino, 2 = conferência anti-decoreba)
- `src/engine/` — guarda (só SELECT/WITH), execução (DuckDB-WASM, tudo vira texto) e comparação de resultados
- `src/content/` — formato dos casos (`schema.ts`) e carregamento dos YAML
- `src/progress/` — progresso, estrelas, revisão espaçada, domínio, sync com Supabase (opcional)
- `src/ui/` — telas React; `src/map/` — mapa da cidade (Phaser, carregado sob demanda)
- `content/d<N>/*.yaml` — casos; `content/conceitos/d<N>.yaml` — cartões de conceito; `content/nivelamento/d<N>.yaml` — nivelamento
- `tests/node/duckNode.ts` — DuckDB em Node para testes

## Como criar um caso
1. Copie um YAML parecido em `content/d<N>/` (nome `NN-titulo-curto.yaml`; tipos: investigacao, prever-saida,
   achar-erro, dados-sujos, logica, montar-pecas). O formato completo e as mensagens de erro estão em
   `src/content/schema.ts` (`parseCase`).
2. Campos de todo caso: `id` (`d<N>-NN`), `distrito`, `ordem`, `titulo`, `tipo`, `conceitos` (ids de cartões de
   conceito), `historia`, `pergunta`, `dicas` (sempre 3: direção → conceito → esqueleto), `explicacao`.
   Opcionais: `pistas`, `alternativa`, `chefe: true`, `reflexao` (pergunta de autoexplicação depois do acerto;
   todo caso do D1 tem), `dificuldade` (1–3), `minutos`, `area` (obrigatória do Distrito 2 em diante; lista em
   `AREAS`), `permite_duckdb: true` (sintaxe só do DuckDB; a `explicacao` precisa citar a diferença).
3. Campos por tipo:
   - investigacao / dados-sujos: `consulta_oficial`; `correcao` (`ordem`, `tolerancia`, `nomes_colunas`,
     `anti_decoreba`); `permite_vazio: true` se o resultado certo pode ser vazio; investigacao pode ter `etapas`
     (cada uma com `pergunta`, `consulta_oficial`, `correcao`).
   - achar-erro: `consulta_errada`, `linha_do_erro` (1 = primeira) e `consulta_oficial`.
   - prever-saida: `tabela` (nome terminado em `_mini`), `consulta`, `opcoes`, `resposta` (índice, 0 = primeira).
   - logica: `opcoes`, `resposta`; `tempo_limite` (segundos; no D1 os de lógica têm 90).
   - prever-saida e logica: `por_que` (explicação de cada opção errada, pela posição), `variantes` (usadas na
     revisão; em logica cada variante tem a própria `pergunta`), `pedir_confianca` (padrão true nesses tipos).
   - montar-pecas: `pecas`, `resposta_pecas` e `consulta_oficial`.
4. Testes que precisam passar (`npm test`, ~1 min): `tests/schema.test.ts` (formato), `tests/content.test.ts`
   (consulta oficial roda nas bases A e B e dá resultado estável com outra ordem física das linhas, então ORDER BY
   com LIMIT precisa de desempate; a consulta errada dá resultado diferente; a opção certa de prever-saida e de cada
   variante é a saída real no DuckDB; as peças formam a consulta oficial; nenhuma sintaxe não portável sem
   `permite_duckdb`; cada conceito do distrito em pelo menos 3 casos e com cartão; mini-tabelas em `_mini`).
5. Números da história e da explicação ("são 19 clientes private") precisam bater com a base de treino
   (semente 1). Confira com o DuckDB em Node, num teste em `tests/content.test.ts` (fica como proteção se o
   gerador mudar):
   ```ts
   const A = await createNodeRunner(1); // de './node/duckNode'; semente 2 = base B
   const r = await A.run("SELECT count(*) AS n FROM clientes WHERE segmento = 'private'");
   expect(r.rows[0][0]).toBe('19'); // os valores voltam como texto
   ```
   Se o caso usa um padrão plantado nos dados, confira também a base B, onde as quantidades mudam.

## Como criar um cartão de conceito
1. Os cartões ficam em `content/conceitos/d<N>.yaml` (`distrito` + lista `cartoes`); formato comentado em
   `src/content/concepts.ts`. O `id` do cartão é o mesmo texto usado em `conceitos` dos casos.
2. Campos: `titulo`, `resumo` (no máximo 4 frases), `exemplo_resolvido` (`consulta`, `tabela_mini` com nome em
   `_mini`, `resultado` no mesmo texto das opções de prever-saida, como `"1, Ana | 2, NULL"`, e `comentario`),
   `exemplo_lacuna` (`consulta_com_lacuna` com exatamente uma lacuna `___`, `opcoes`, `resposta`) e `armadilha`.
3. O cartão abre sozinho antes do primeiro caso que usa o conceito (botão "Entendi, ir para o caso") e depois fica
   no botão "📘 Conceito". `npm test` (`tests/concepts.test.ts` e `tests/content.test.ts`) roda o exemplo resolvido
   e a lacuna preenchida com a opção certa no DuckDB e exige cartão para todo conceito citado nos casos.

## Como criar o nivelamento de um distrito
1. Um arquivo por distrito: `content/nivelamento/d<N>.yaml` com `distrito`, `nome` e `itens` (formato em
   `src/content/schema.ts`, `parsePlacement`).
2. Cada item tem `id` único, `tipo` (prever-saida, achar-erro ou logica), `conceitos`, `pergunta` e `explicacao`.
   prever-saida: `tabela` (`_mini`) + `consulta` + `opcoes` + `resposta`; logica: `opcoes` + `resposta`;
   achar-erro: `consulta_errada`, `linha_do_erro` e `consulta_certa` (as linhas viram as opções).
3. Cubra cada conceito do distrito (2 ou mais itens nos conceitos mais traiçoeiros). Um conceito só vira dominado
   com todos os seus itens certos e nenhum com confiança "Chute".
4. `tests/placement.test.ts` confere o formato e roda cada resposta no DuckDB; acrescente lá os testes do novo
   distrito seguindo os do Distrito 1.

## Regras
- Lógica nova com teste antes (TDD). Conteúdo novo sempre passa no `npm test`.
- Tudo precisa funcionar com toque. O modo leve não pode baixar nenhum `.wasm` nem carregar DuckDB, Phaser ou o editor, e precisa ficar
  interativo em até 3 s no servidor local (o e2e confere e imprime o tempo).
- Antes de dizer que algo está pronto: `npm test && npm run build && npm run e2e`.
- Sessão na nuvem é efêmera: commit e push ao fim de cada etapa.
- Sem segredos no repositório. `VITE_SUPABASE_*` são públicas; a proteção é a RLS (`supabase/migrations/`).
- Dados 100% sintéticos. Assets só originais ou com licença livre (`public/assets/CREDITS.md`).
