#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Prepare the shared data volume and the MCP token. Never print the token.
set -eu

DATA_DIR="${MCP_DATA_DIR:-/data}"
TOKEN_FILE="${MCP_TOKEN_FILE:-$DATA_DIR/mcp-token}"
DOC_DIR="${MCP_DOCUMENT_DIR:-$DATA_DIR/documents}"

mkdir -p "$DOC_DIR"

if [ -n "${MCP_TOKEN:-}" ]; then
  :
elif [ -f "$TOKEN_FILE" ] && [ -s "$TOKEN_FILE" ]; then
  export MCP_TOKEN_FILE="$TOKEN_FILE"
else
  umask 077
  node -e "require('fs').writeFileSync(process.argv[1], require('crypto').randomBytes(32).toString('hex') + '\n', { mode: 0o600 })" "$TOKEN_FILE"
  export MCP_TOKEN_FILE="$TOKEN_FILE"
  echo "No MCP token was set. A token was written to the data volume at ${TOKEN_FILE}."
  echo "Read it with: docker compose exec mcp cat ${TOKEN_FILE}"
  echo "The token value is not printed in this log."
fi

export MCP_DOCUMENT_DIR="$DOC_DIR"
exec node src/server.js
