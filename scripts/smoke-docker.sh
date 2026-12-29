#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Start the Compose stack, draw through MCP, and confirm the editor can load it.
# Never print the MCP token.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  cp .env.example .env
fi

# Keep the smoke ports off the defaults so a local stack can stay up.
export EDITOR_PORT="${SMOKE_EDITOR_PORT:-18080}"
export MCP_PORT="${SMOKE_MCP_PORT:-13333}"
if docker info >/dev/null 2>&1; then
  COMPOSE=(docker compose -p inkscape-web-smoke --env-file .env)
else
  COMPOSE=(sudo -E docker compose -p inkscape-web-smoke --env-file .env)
fi

cleanup() {
  "${COMPOSE[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Start from an empty volume so first-boot token generation always runs.
"${COMPOSE[@]}" down -v --remove-orphans >/dev/null 2>&1 || true
"${COMPOSE[@]}" up -d --build

echo "Waiting for editor and MCP healthchecks..."
for i in $(seq 1 60); do
  editor_ok=0
  mcp_ok=0
  curl -fsS "http://127.0.0.1:${EDITOR_PORT}/healthz" >/dev/null 2>&1 && editor_ok=1
  curl -fsS "http://127.0.0.1:${MCP_PORT}/health" >/dev/null 2>&1 && mcp_ok=1
  if [[ "$editor_ok" == 1 && "$mcp_ok" == 1 ]]; then
    break
  fi
  if [[ "$i" == 60 ]]; then
    echo "Healthchecks did not pass." >&2
    "${COMPOSE[@]}" ps >&2 || true
    "${COMPOSE[@]}" logs --no-color >&2 || true
    exit 1
  fi
  sleep 3
done

# Confirm first-boot token generation wrote a file and did not log the value.
TOKEN="$("${COMPOSE[@]}" exec -T mcp cat /data/mcp-token | tr -d '\r\n')"
if [[ -z "$TOKEN" ]]; then
  echo "MCP token file was empty." >&2
  exit 1
fi
if "${COMPOSE[@]}" logs --no-color mcp | grep -F -q -- "$TOKEN"; then
  echo "MCP token appeared in container logs." >&2
  exit 1
fi
if ! "${COMPOSE[@]}" logs --no-color mcp | grep -q "data volume"; then
  echo "MCP did not say where to find the generated token." >&2
  exit 1
fi

EDITOR_URL="http://127.0.0.1:${EDITOR_PORT}"
MCP_URL="http://127.0.0.1:${MCP_PORT}"
export EDITOR_URL MCP_URL TOKEN

node "$ROOT/scripts/smoke-docker.mjs"

echo "Docker smoke test passed."
