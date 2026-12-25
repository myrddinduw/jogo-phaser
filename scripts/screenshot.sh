#!/usr/bin/env bash
# Builda, sobe o preview e tira screenshots (computador e celular). Uso: bash scripts/screenshot.sh [pasta]
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/preview.sh
OUT="$(realpath "${1:-.}")"
npm run build >/dev/null
subir_preview
node scripts/screenshot.cjs "$OUT"
