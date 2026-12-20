#!/usr/bin/env bash
# Build para publicar como página do claude.ai (limite de 32 MiB por arquivo):
# só o DuckDB "eh", com o .wasm em gzip (descompactado no navegador).
set -euo pipefail
cd "$(dirname "$0")/.."
VITE_WASM_GZ=1 npm run build
rm -f dist/assets/duckdb-mvp-*.wasm
for f in dist/assets/duckdb-eh-*.wasm; do gzip -9 -c "$f" > "$f.tmp" && mv "$f.tmp" "$f"; done
du -sh dist
