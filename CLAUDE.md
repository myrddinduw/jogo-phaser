# Jogo Phaser

Jogo 2D para navegador (desktop e celular) com **Phaser 4 + Vite + TypeScript**.
A dona do projeto trabalha em sessões na nuvem do Claude Code e continua pelo celular: responda em **português**.

## Comandos
- `npm run dev` — servidor de desenvolvimento (porta 5173, `--host`)
- `npm test` — testes (Vitest) da lógica em `src/logic`
- `npm run typecheck` — checagem de tipos
- `npm run build` — typecheck + build de produção em `dist/`
- `bash scripts/screenshot.sh` — builda, abre o jogo no Chromium headless e salva `screenshot.png` (verificação visual)

## Estrutura
- `src/main.ts` — configuração do `Phaser.Game` (escala FIT 960x540, física arcade)
- `src/scenes/` — cenas do Phaser (uma classe por arquivo)
- `src/logic/` — regras do jogo em TypeScript puro, **sem importar Phaser**, sempre com testes em `tests/`
- `public/assets/` — imagens, sons e fontes (servidos na raiz)
- `docs/` — design do jogo e planos

## Regras
- Lógica nova vai em `src/logic` com teste antes (TDD); cenas só orquestram.
- Todo controle precisa funcionar com **toque** (celular) além de teclado/mouse.
- Antes de dizer que algo está pronto: `npm test && npm run build` e, se mexeu em visual, `bash scripts/screenshot.sh`.
- Sessão na nuvem é efêmera: faça commit e push ao fim de cada etapa.
- Variáveis públicas usam prefixo `VITE_` (ver `.env.example`). Nunca coloque segredos no código ou em `.env` commitado.
- Use só assets originais ou com licença livre (registre a origem em `public/assets/CREDITS.md`).
