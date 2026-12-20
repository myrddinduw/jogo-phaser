#!/usr/bin/env bash
# Builda, sobe o preview e roda o teste de ponta a ponta.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build >/dev/null
npx vite preview --port 4173 --strictPort >/dev/null 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
sleep 2
node tests/e2e/smoke.cjs
