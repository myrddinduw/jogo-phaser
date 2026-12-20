#!/usr/bin/env bash
# Setup do ambiente de nuvem do Claude Code (o mesmo texto fica salvo no ambiente).
# Roda a partir da pasta que contém os repositórios.
set -euo pipefail
if [ -d jogo-phaser ]; then
  (cd jogo-phaser && npm ci --no-audit --no-fund)
fi
