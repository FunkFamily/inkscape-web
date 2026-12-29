#!/usr/bin/env bash
# Start the MCP server. The token comes from the environment or a token file.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [[ -z "${MCP_TOKEN:-}" && -z "${MCP_TOKEN_FILE:-}" ]]; then
  echo "Set MCP_TOKEN to a private token before starting. Do not put the token in git." >&2
  exit 1
fi
cd "$ROOT/mcp"
if [[ ! -d node_modules ]]; then
  npm install
fi
exec node src/server.js
