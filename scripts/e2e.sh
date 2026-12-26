#!/usr/bin/env bash
# Builda, sobe o preview e roda os testes de ponta a ponta (smoke, Trilha de Seleção e AuroraOS). O preview é derrubado no
# fim, também em falha ou interrupção (scripts/preview.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/preview.sh
npm run build >/dev/null
subir_preview
node tests/e2e/smoke.cjs
node tests/e2e/trilha.cjs
node tests/e2e/os.cjs
