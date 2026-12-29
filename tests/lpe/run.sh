#!/usr/bin/env bash
# Compare web live path effects with desktop Inkscape.
# Prefer the current 1.5-dev AppImage when it is present.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
if [[ -z "${INKSCAPE_BIN:-}" && -x /tmp/inkscape-15/squashfs-root/AppRun ]]; then
  export INKSCAPE_BIN=/tmp/inkscape-15/squashfs-root/AppRun
fi
node tests/lpe/parity.mjs
