#!/usr/bin/env bash
# Builda, sobe o preview e tira um screenshot com o Chromium pré-instalado na nuvem.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build >/dev/null
npx vite preview --port 4173 --strictPort >/dev/null 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
sleep 2
node scripts/screenshot.cjs "${1:-screenshot.png}"
