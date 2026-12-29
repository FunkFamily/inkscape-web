#!/usr/bin/env bash
# Pen, pencil, calligraphy, and text checks against Inkscape 1.5-dev (5ebced1, 2026-11-26).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
if [[ -z "${INKSCAPE_BIN:-}" ]]; then
  if [[ -x /tmp/inkscape-15/Inkscape-5ebced1.AppImage ]]; then
    export INKSCAPE_BIN=/tmp/inkscape-15/Inkscape-5ebced1.AppImage
  fi
fi
if ! curl -sf -o /dev/null http://127.0.0.1:8080/; then
  echo "Start the editor first: bash scripts/serve.sh" >&2
  exit 1
fi
node "$ROOT/tests/pen-text/fit-compare.mjs"
node "$ROOT/tests/pen-text/browser-parity.mjs"
