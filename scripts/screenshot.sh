#!/usr/bin/env bash
# Builda, sobe o preview e tira screenshots (computador e celular). Uso: bash scripts/screenshot.sh [pasta]
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(realpath "${1:-.}")"
npm run build >/dev/null
npx vite preview --port 4173 --strictPort >/dev/null 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
sleep 2
node scripts/screenshot.cjs "$OUT"
