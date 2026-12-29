#!/usr/bin/env bash
# Serve the static editor. No application server is required beyond any static file host.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-8080}"
cd "$ROOT/web"
echo "Open http://127.0.0.1:${PORT}/"
python3 -m http.server "$PORT"
