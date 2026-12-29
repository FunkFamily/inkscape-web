#!/usr/bin/env bash
# Capture desktop samples from Inkscape 1.5-dev (5ebced1, 2026-11-26) only.
set -euo pipefail
INK="${INKSCAPE_BIN:-/tmp/inkscape-15/Inkscape-5ebced1.AppImage}"
VERSION="$("$INK" --version 2>/dev/null | awk '/Inkscape/{line=$0} END{print line}')"
if [[ "$VERSION" != *"Inkscape 1.5-dev (5ebced1, 2026-11-26)"* ]]; then
  echo "Need Inkscape 1.5-dev (5ebced1, 2026-11-26). Got: $VERSION" >&2
  exit 1
fi
echo "$VERSION"
echo "GUI capture is manual. Committed fixtures live in tests/pen-text/fixtures/."
