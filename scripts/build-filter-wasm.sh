#!/usr/bin/env bash
# Build the Cairo filter renderer used by the browser canvas.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PREFIX="${CAIRO_WASM_PREFIX:-/tmp/cairo-wasm/prefix}"
OUT="${ROOT}/web/engine"

if ! command -v em++ >/dev/null 2>&1; then
  echo "em++ not found. Source the Emscripten environment first." >&2
  exit 1
fi
if [[ ! -f "$PREFIX/lib/libcairo.a" || ! -f "$PREFIX/lib/libpixman-1.a" ]]; then
  echo "Cairo WASM libraries not found in $PREFIX." >&2
  exit 1
fi

mkdir -p "$OUT"
em++ -O2 -std=c++17 \
  -I"$PREFIX/include/cairo" -I"$PREFIX/include" -I"$PREFIX/include/pixman-1" \
  "$ROOT/engine/src/filter-cairo.cpp" \
  "$PREFIX/lib/libcairo.a" "$PREFIX/lib/libpixman-1.a" \
  -sMODULARIZE=1 -sEXPORT_NAME=InkscapeFilter \
  -sEXPORTED_FUNCTIONS='["_ink_filter_render","_ink_filter_x","_ink_filter_y","_ink_filter_w","_ink_filter_h","_ink_filter_pixels","_malloc","_free"]' \
  -sEXPORTED_RUNTIME_METHODS='["ccall","cwrap","UTF8ToString","stringToUTF8","lengthBytesUTF8","HEAPU8"]' \
  -sALLOW_MEMORY_GROWTH=1 \
  -sENVIRONMENT=web,worker,node \
  -sFILESYSTEM=0 \
  -o "$OUT/inkscape-filter.js"

echo "Wrote $OUT/inkscape-filter.js and wasm"
