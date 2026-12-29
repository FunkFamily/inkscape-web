#!/usr/bin/env bash
# Serve the static editor. No application server is required beyond any static file host.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-8080}"
cd "$ROOT/web"
echo "Open http://127.0.0.1:${PORT}/"
python3 - "$PORT" <<'PY'
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1])

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".json": "application/json",
        ".zip": "application/zip",
        ".whl": "application/zip",
        ".py": "text/plain",
        ".inx": "application/xml",
        ".xsl": "application/xml",
    }

ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
PY
