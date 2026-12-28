# Sobe e derruba o `vite preview` (porta 4173) para o e2e e os screenshots. Uso: `source scripts/preview.sh` e
# `subir_preview`. O vite roda direto pelo node (sem npx nem sh no meio), então o PID guardado é o do próprio
# servidor e o kill derruba o servidor, não só um processo intermediário. Só esse PID é derrubado: um servidor de
# outra pessoa na 4173 nunca é tocado (o script para com aviso).
# PREVIEW_PORTA=<porta> no ambiente troca a porta (agentes em paralelo); os testes seguem pelo E2E_BASE exportado.
PREVIEW_PORTA=${PREVIEW_PORTA:-4173}
export E2E_BASE="http://localhost:$PREVIEW_PORTA/"
PREVIEW_PID=

parar_preview() {
  if [ -n "$PREVIEW_PID" ] && kill -0 "$PREVIEW_PID" 2>/dev/null; then
    kill "$PREVIEW_PID" 2>/dev/null || true
    wait "$PREVIEW_PID" 2>/dev/null || true
  fi
  PREVIEW_PID=
}

subir_preview() {
  if curl -s -o /dev/null "http://localhost:$PREVIEW_PORTA/"; then
    echo "A porta $PREVIEW_PORTA já está ocupada por outro processo; ele não será derrubado." >&2
    echo "Desligue-o ou rode os testes contra ele com E2E_BASE=http://localhost:$PREVIEW_PORTA/ node tests/e2e/smoke.cjs." >&2
    return 1
  fi
  node node_modules/vite/bin/vite.js preview --port "$PREVIEW_PORTA" --strictPort >/dev/null 2>&1 &
  PREVIEW_PID=$!
  trap parar_preview EXIT
  # Interrupção (Ctrl+C, timeout): sai pelo EXIT, que derruba o servidor.
  trap 'exit 130' INT; trap 'exit 143' TERM; trap 'exit 129' HUP
  for _ in $(seq 1 100); do
    if ! kill -0 "$PREVIEW_PID" 2>/dev/null; then echo "O vite preview não subiu." >&2; return 1; fi
    if curl -s -o /dev/null "http://localhost:$PREVIEW_PORTA/"; then return 0; fi
    sleep 0.1
  done
  echo "O vite preview não respondeu em 10 s." >&2
  return 1
}
