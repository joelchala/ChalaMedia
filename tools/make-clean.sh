#!/usr/bin/env bash
# Limpia las salidas generadas: dist/build y store/paquetes.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist/build store/paquetes
echo "✔ dist/build y store/paquetes limpiados"
