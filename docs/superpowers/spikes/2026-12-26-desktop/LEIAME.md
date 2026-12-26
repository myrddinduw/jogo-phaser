# Spike da versão instalada (26/12/2026) — descartável, guardado como referência

Arquivos copiados do spike que passou (não fazem parte do build):
- `main.cjs` — processo principal do Electron 45.8.2: protocolo `app://detetive/`, contextIsolation, sandbox, CSP por cabeçalho, links externos no navegador, corretor ortográfico desligado.
- `teste.cjs` — teste com Playwright `_electron` sob xvfb (abre o mapa, resolve o d1-01, confere o localStorage entre execuções).
- `electron-package.json` — configuração do electron-builder usada (AppImage, deb, nsis, zip).
- `desktop-release.yml` — exemplo de workflow do GitHub Actions (ubuntu-latest + windows-latest). Não está em `.github/`.
- `transferencia.ts` + `transferencia.test.ts` — protótipo de exportar/importar progresso (arquivo .json e código `DD1.`).

Medidas e conclusões: seção 4 e 8 de `docs/superpowers/specs/2026-12-26-computador-do-banco-design.md`.
