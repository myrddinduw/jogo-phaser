#!/usr/bin/env bash
# Empacota o app desktop (Electron) a partir do build do site.
#   bash scripts/desktop.sh                 → Linux: AppImage e .deb (padrão)
#   bash scripts/desktop.sh --win nsis zip  → Windows: instalador NSIS e .zip (o NSIS precisa de wine fora do Windows)
# Saída em desktop/release/ (linux-unpacked/ ou win-unpacked/ com o executável usado pela fumaça).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$#" -eq 0 ]; then set -- --linux AppImage deb; fi

npm run build
rm -rf desktop/web
cp -r dist desktop/web
# O Chromium do Electron tem exceções do wasm: só o DuckDB "eh" vai no pacote (o "mvp" sai, -41 MB).
rm -f desktop/web/assets/duckdb-mvp-*.wasm

if [ ! -d desktop/node_modules/electron-builder ]; then
  npm ci --prefix desktop
fi

cd desktop
npx electron-builder "$@" --x64 --publish never
