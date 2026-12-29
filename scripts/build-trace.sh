#!/usr/bin/env bash
# Compile Potrace and Inkscape Trace Bitmap filters to WebAssembly and a native helper.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
POTRACE="$ROOT/third_party/potrace/src"
TRACE="$ROOT/third_party/inkscape/src/trace"
SHIMS="$ROOT/engine/shims"
OUT_WEB="$ROOT/web/engine"
OUT_NATIVE="$ROOT/build/trace"
mkdir -p "$OUT_WEB" "$OUT_NATIVE"

INC=(
  -I"$SHIMS"
  -I"$POTRACE"
  -I"$TRACE"
  -DHAVE_INTTYPES_H
  -DVERSION=\"1.16\"
)

NATIVE_CC="${NATIVE_CC:-cc}"
NATIVE_CXX="${NATIVE_CXX:-g++}"
if ! "$NATIVE_CXX" -std=c++17 -x c++ -include cstdio -E - </dev/null >/dev/null 2>&1; then
  if command -v g++-13 >/dev/null 2>&1; then
    NATIVE_CXX=g++-13
  fi
fi

echo "Building native trace helper..."
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/curve.c" -o "$OUT_NATIVE/curve.o"
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/trace.c" -o "$OUT_NATIVE/trace.o"
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/decompose.c" -o "$OUT_NATIVE/decompose.o"
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/potracelib.c" -o "$OUT_NATIVE/potracelib.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$TRACE/imagemap.cpp" -o "$OUT_NATIVE/imagemap.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$TRACE/quantize.cpp" -o "$OUT_NATIVE/quantize.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/inkscape-filterset.cpp" -o "$OUT_NATIVE/filterset.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/ink-trace.cpp" -o "$OUT_NATIVE/ink-trace.o"
"$NATIVE_CXX" -std=c++17 -O2 -o "$OUT_NATIVE/ink-trace-native" \
  "$OUT_NATIVE/curve.o" "$OUT_NATIVE/trace.o" "$OUT_NATIVE/decompose.o" "$OUT_NATIVE/potracelib.o" \
  "$OUT_NATIVE/imagemap.o" "$OUT_NATIVE/quantize.o" "$OUT_NATIVE/filterset.o" "$OUT_NATIVE/ink-trace.o" -lm

if command -v em++ >/dev/null 2>&1; then
  echo "Building web/engine/potrace.js..."
  emcc -O2 "${INC[@]}" -c "$POTRACE/curve.c" -o "$OUT_NATIVE/curve.wasm.o"
  emcc -O2 "${INC[@]}" -c "$POTRACE/trace.c" -o "$OUT_NATIVE/trace.wasm.o"
  emcc -O2 "${INC[@]}" -c "$POTRACE/decompose.c" -o "$OUT_NATIVE/decompose.wasm.o"
  emcc -O2 "${INC[@]}" -c "$POTRACE/potracelib.c" -o "$OUT_NATIVE/potracelib.wasm.o"
  em++ -std=c++17 -O2 "${INC[@]}" -c "$TRACE/imagemap.cpp" -o "$OUT_NATIVE/imagemap.wasm.o"
  em++ -std=c++17 -O2 "${INC[@]}" -c "$TRACE/quantize.cpp" -o "$OUT_NATIVE/quantize.wasm.o"
  em++ -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/inkscape-filterset.cpp" -o "$OUT_NATIVE/filterset.wasm.o"
  em++ -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/ink-trace.cpp" -o "$OUT_NATIVE/ink-trace.wasm.o"
  em++ -O2 \
    "$OUT_NATIVE/curve.wasm.o" "$OUT_NATIVE/trace.wasm.o" "$OUT_NATIVE/decompose.wasm.o" "$OUT_NATIVE/potracelib.wasm.o" \
    "$OUT_NATIVE/imagemap.wasm.o" "$OUT_NATIVE/quantize.wasm.o" "$OUT_NATIVE/filterset.wasm.o" "$OUT_NATIVE/ink-trace.wasm.o" \
    -sMODULARIZE=1 -sEXPORT_NAME=InkPotrace \
    -sEXPORTED_FUNCTIONS='["_ink_trace_rgba","_malloc","_free"]' \
    -sEXPORTED_RUNTIME_METHODS='["ccall","cwrap","UTF8ToString","HEAPU8"]' \
    -sALLOW_MEMORY_GROWTH=1 \
    -sENVIRONMENT=web,worker,node \
    -sFILESYSTEM=0 \
    -o "$OUT_WEB/potrace.js"
  echo "Wrote $OUT_WEB/potrace.js and potrace.wasm"
else
  echo "em++ not found; native helper only." >&2
fi
