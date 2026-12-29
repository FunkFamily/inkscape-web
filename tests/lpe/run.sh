#!/usr/bin/env bash
# Compare web live path effects with desktop Inkscape.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
node tests/lpe/parity.mjs
