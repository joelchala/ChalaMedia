#!/usr/bin/env bash
# Wrapper Bash: compila ChalaMedia (requiere Node >= 22).
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/make-mv3.mjs "$@"
