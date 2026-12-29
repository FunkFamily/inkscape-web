#!/usr/bin/env bash
# Compare web live path effects with desktop Inkscape 1.5.
# The shared export harness on PR #14 used Inkscape 1.5-dev (5ebced1, 2026-11-26).
# Do not fall back to Ubuntu Inkscape 1.2.2.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

version_of() {
  "$1" --version 2>/dev/null | awk '/Inkscape/{line=$0} END{print line}'
}

if [[ -n "${INKSCAPE_BIN:-}" ]]; then
  ver="$(version_of "$INKSCAPE_BIN")"
  if [[ "$ver" != "Inkscape 1.5-dev (5ebced1, 2026-11-26)" ]]; then
    echo "INKSCAPE_BIN is not Inkscape 1.5-dev (5ebced1, 2026-11-26): ${ver:-unknown}" >&2
    exit 1
  fi
elif [[ -x /tmp/inkscape-15/squashfs-root/AppRun ]]; then
  export INKSCAPE_BIN=/tmp/inkscape-15/squashfs-root/AppRun
else
  echo "Desktop Inkscape 1.5 is required. Inkscape 1.2.2 results are not counted." >&2
  exit 1
fi

if [[ -z "${DISPLAY:-}" ]]; then
  export DISPLAY=:1
fi

ver="$(version_of "$INKSCAPE_BIN")"
if [[ "$ver" != "Inkscape 1.5-dev (5ebced1, 2026-11-26)" ]]; then
  echo "Inkscape 1.5-dev (5ebced1, 2026-11-26) is required, found: ${ver:-unknown}" >&2
  exit 1
fi
echo "Using $ver"
node tests/lpe/parity.mjs
