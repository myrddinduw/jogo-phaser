#!/usr/bin/env bash
# Build para publicar como página do claude.ai (limite de 32 MiB por arquivo):
# só o DuckDB "eh", com o .wasm em gzip (descompactado no navegador).
set -euo pipefail
cd "$(dirname "$0")/.."
VITE_WASM_GZ=1 npm run build
rm -f dist/assets/duckdb-mvp-*.wasm
for f in dist/assets/duckdb-eh-*.wasm; do gzip -9 -c "$f" > "$f.tmp" && mv "$f.tmp" "$f"; done
# A hospedagem confere o começo de cada .js/.css/.html e recusa bytes de controle (exceto tab e quebra de linha).
# Bibliotecas têm alguns no meio do arquivo, que passam; por isso a checagem olha os primeiros 8 KB.
for f in dist/index.html dist/assets/*.js dist/assets/*.css; do
  if head -c 8192 "$f" | LC_ALL=C grep -qP '[\x00-\x08\x0B\x0C\x0E-\x1F]'; then
    echo "ERRO: $f tem byte de controle no começo; use String.fromCharCode no código em vez de '\\u0001'" >&2
    exit 1
  fi
done
du -sh dist
