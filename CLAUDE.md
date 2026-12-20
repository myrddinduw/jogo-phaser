# Detetive de Dados

Jogo web para aprender SQL → Python → ciência de dados até o nível pleno, com casos de um banco fictício
(Banco Aurora). Design: `docs/superpowers/specs/2026-12-20-detetive-de-dados-design.md`.
A dona do projeto trabalha em sessões na nuvem e continua pelo celular: responda em **português**.

## Comandos
- `npm run dev` — servidor de desenvolvimento (porta 5173)
- `npm test` — testes (Vitest): lógica, motor SQL e **todo o conteúdo** (roda cada consulta oficial no DuckDB)
- `npm run typecheck` · `npm run build`
- `npm run e2e` — build + teste de ponta a ponta no Chromium (computador e celular)
- `bash scripts/screenshot.sh [pasta]` — screenshots de computador e celular

## Estrutura
- `src/app/` — roteador por hash (`#/caso/d1-03`), App, modo leve (`useMobile`)
- `src/data/` — gerador do Banco Aurora (semente 1 = treino, 2 = conferência anti-decoreba)
- `src/engine/` — guarda (só SELECT/WITH), execução (DuckDB-WASM, tudo vira texto) e comparação de resultados
- `src/content/` — formato dos casos (`schema.ts`) e carregamento dos YAML
- `src/progress/` — progresso, estrelas, revisão espaçada, domínio, sync com Supabase (opcional)
- `src/ui/` — telas React; `src/map/` — mapa da cidade (Phaser, carregado sob demanda)
- `content/d<N>/*.yaml` — casos; `content/nivelamento/*.yaml` — nivelamento
- `tests/node/duckNode.ts` — DuckDB em Node para testes

## Como criar um caso
1. Copie um YAML parecido em `content/d<N>/` (tipos: investigacao, prever-saida, achar-erro, dados-sujos, logica, montar-pecas).
2. Campos obrigatórios estão em `src/content/schema.ts`; sempre 3 dicas (direção → conceito → esqueleto).
3. `npm test` confere a consulta oficial nas duas bases, a opção certa de "prever a saída", as peças e a consulta errada.

## Regras
- Lógica nova com teste antes (TDD). Conteúdo novo sempre passa no `npm test`.
- Tudo precisa funcionar com toque. O modo leve não pode carregar DuckDB, Phaser nem o editor (o e2e confere).
- Antes de dizer que algo está pronto: `npm test && npm run build && npm run e2e`.
- Sessão na nuvem é efêmera: commit e push ao fim de cada etapa.
- Sem segredos no repositório. `VITE_SUPABASE_*` são públicas; a proteção é a RLS (`supabase/migrations/`).
- Dados 100% sintéticos. Assets só originais ou com licença livre (`public/assets/CREDITS.md`).
