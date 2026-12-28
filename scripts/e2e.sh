#!/usr/bin/env bash
# Builda e roda os testes de ponta a ponta. O smoke roda sobre scripts/servidor-netlify.cjs (dist/ com os cabeçalhos
# do netlify.toml, CSP inclusa, numa porta livre): qualquer violação de CSP derruba o teste. A Trilha e o AuroraOS rodam
# sobre o vite preview (porta 4173). Cada servidor é derrubado no fim, também em falha ou interrupção, só pelo PID
# que este script subiu (scripts/preview.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/preview.sh
npm run build >/dev/null

NETLIFY_PID=
parar_netlify() {
  if [ -n "$NETLIFY_PID" ] && kill -0 "$NETLIFY_PID" 2>/dev/null; then
    kill "$NETLIFY_PID" 2>/dev/null || true
    wait "$NETLIFY_PID" 2>/dev/null || true
  fi
  NETLIFY_PID=
}
trap parar_netlify EXIT
trap 'exit 130' INT; trap 'exit 143' TERM; trap 'exit 129' HUP
SAIDA_NETLIFY=$(mktemp)
node scripts/servidor-netlify.cjs dist 0 >"$SAIDA_NETLIFY" &
NETLIFY_PID=$!
for _ in $(seq 1 100); do
  if [ -s "$SAIDA_NETLIFY" ]; then break; fi
  if ! kill -0 "$NETLIFY_PID" 2>/dev/null; then echo "O servidor com os cabeçalhos do Netlify não subiu." >&2; exit 1; fi
  sleep 0.1
done
BASE_NETLIFY=$(head -n 1 "$SAIDA_NETLIFY")
rm -f "$SAIDA_NETLIFY"
echo "smoke sobre $BASE_NETLIFY (cabeçalhos do netlify.toml)"
E2E_BASE="$BASE_NETLIFY" node tests/e2e/smoke.cjs
parar_netlify
trap - EXIT

subir_preview
# A Trilha roda junto com o AuroraOS (navegadores separados, o mesmo preview) e imprime no fim; o smoke vai antes,
# sozinho, porque mede tempos (modo leve em até 3 s, trava do produto acidental).
TRILHA_LOG=$(mktemp)
node tests/e2e/trilha.cjs > "$TRILHA_LOG" 2>&1 &
TRILHA_PID=$!
os_rc=0; node tests/e2e/os.cjs || os_rc=$?
trilha_rc=0; wait "$TRILHA_PID" || trilha_rc=$?
echo "--- Trilha de Seleção (rodou junto com o AuroraOS) ---"
cat "$TRILHA_LOG"; rm -f "$TRILHA_LOG"
[ "$os_rc" -eq 0 ] && [ "$trilha_rc" -eq 0 ]
