#!/usr/bin/env bash
# Compile Potrace, Inkscape Trace Bitmap filters, SIOX, Autotrace, and
# libdepixelize to WebAssembly and a native helper.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
POTRACE="$ROOT/third_party/potrace/src"
TRACE="$ROOT/third_party/inkscape/src/trace"
AUTOTRACE="$ROOT/third_party/autotrace/src"
DEPIXEL="$ROOT/third_party/libdepixelize"
GEOM="$ROOT/third_party/lib2geom"
SHIMS="$ROOT/engine/shims"
OUT_WEB="$ROOT/web/engine"
OUT_NATIVE="$ROOT/build/trace"
WASM_DEPS="${WASM_DEPS:-/tmp/wasm-deps/prefix}"
mkdir -p "$OUT_WEB" "$OUT_NATIVE" "$OUT_NATIVE/autotrace" "$OUT_NATIVE/2geom" "$OUT_NATIVE/2geom-wasm"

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

GLIB_CFLAGS="$(pkg-config --cflags glib-2.0 gobject-2.0)"
GLIB_LIBS="$(pkg-config --libs glib-2.0 gobject-2.0)"

echo "Building native Autotrace 0.40..."
mkdir -p "$OUT_NATIVE/autotrace"
cat > "$OUT_NATIVE/autotrace/config.h" <<'EOF'
#ifndef AUTOTRACE_CONFIG_H
#define AUTOTRACE_CONFIG_H
#define HAVE_CONFIG_H 1
#define AUTOTRACE_VERSION "0.40.0"
#define AUTOTRACE_WEB "https://github.com/autotrace/autotrace"
#define PACKAGE "autotrace"
#define PACKAGE_NAME "autotrace"
#endif
EOF
mapfile -t AT_SRCS < <(find "$AUTOTRACE" -name '*.c' \
  ! -name 'main.c' ! -name 'autotrace-gobject.c' \
  ! -name 'input-magick.c' ! -name 'input-png.c' \
  ! -name 'output-pstoedit.c' | sort)
for f in "${AT_SRCS[@]}"; do
  "$NATIVE_CC" -O2 -std=c17 -DHAVE_CONFIG_H -I"$OUT_NATIVE/autotrace" -I"$AUTOTRACE" $GLIB_CFLAGS \
    -c "$f" -o "$OUT_NATIVE/autotrace/$(basename "$f" .c).o"
done
ar rcs "$OUT_NATIVE/libautotrace.a" "$OUT_NATIVE/autotrace"/*.o

echo "Building native lib2geom..."
mapfile -t GEOM_SRCS < <(find "$GEOM/src/2geom" -name '*.cpp' ! -name 'doxygen.cpp' ! -path '*/orphan-code/*' | sort)
for f in "${GEOM_SRCS[@]}"; do
  "$NATIVE_CXX" -std=c++20 -O2 -DHAVE_GSL \
    -I"$GEOM/include" -I"$GEOM/src/2geom" \
    -I/usr/include/glib-2.0 -I/usr/lib/x86_64-linux-gnu/glib-2.0/include \
    -c "$f" -o "$OUT_NATIVE/2geom/$(basename "$f" .cpp).o"
done
ar rcs "$OUT_NATIVE/lib2geom.a" "$OUT_NATIVE/2geom"/*.o

echo "Building native trace helper..."
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/curve.c" -o "$OUT_NATIVE/curve.o"
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/trace.c" -o "$OUT_NATIVE/trace.o"
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/decompose.c" -o "$OUT_NATIVE/decompose.o"
"$NATIVE_CC" -O2 "${INC[@]}" -c "$POTRACE/potracelib.c" -o "$OUT_NATIVE/potracelib.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$TRACE/imagemap.cpp" -o "$OUT_NATIVE/imagemap.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$TRACE/quantize.cpp" -o "$OUT_NATIVE/quantize.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/inkscape-filterset.cpp" -o "$OUT_NATIVE/filterset.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$TRACE/cielab.cpp" -o "$OUT_NATIVE/cielab.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$TRACE/siox.cpp" -o "$OUT_NATIVE/siox.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/ink-siox.cpp" -o "$OUT_NATIVE/ink-siox.o"
"$NATIVE_CXX" -std=c++20 -O2 \
  -I"$DEPIXEL/include" -I"$DEPIXEL/include/depixelize" -I"$DEPIXEL/src/depixelize" \
  -I"$GEOM/include" -I"$GEOM/src/2geom" \
  -c "$DEPIXEL/src/depixelize/depixelize.cpp" -o "$OUT_NATIVE/depixelize.o"
"$NATIVE_CXX" -std=c++20 -O2 \
  -I"$AUTOTRACE" -I"$OUT_NATIVE/autotrace" \
  -I"$DEPIXEL/include" -I"$GEOM/include" -I"$GEOM/src/2geom" \
  -I/usr/include/glib-2.0 -I/usr/lib/x86_64-linux-gnu/glib-2.0/include \
  -c "$ROOT/engine/src/ink-trace-modes.cpp" -o "$OUT_NATIVE/ink-trace-modes.o"
"$NATIVE_CXX" -std=c++17 -O2 "${INC[@]}" -c "$ROOT/engine/src/ink-trace.cpp" -o "$OUT_NATIVE/ink-trace.o"
"$NATIVE_CXX" -std=c++20 -O2 -o "$OUT_NATIVE/ink-trace-native" \
  "$OUT_NATIVE/curve.o" "$OUT_NATIVE/trace.o" "$OUT_NATIVE/decompose.o" "$OUT_NATIVE/potracelib.o" \
  "$OUT_NATIVE/imagemap.o" "$OUT_NATIVE/quantize.o" "$OUT_NATIVE/filterset.o" "$OUT_NATIVE/ink-trace.o" \
  "$OUT_NATIVE/cielab.o" "$OUT_NATIVE/siox.o" "$OUT_NATIVE/ink-siox.o" \
  "$OUT_NATIVE/depixelize.o" "$OUT_NATIVE/ink-trace-modes.o" \
  "$OUT_NATIVE/lib2geom.a" "$OUT_NATIVE/libautotrace.a" \
  $GLIB_LIBS -lgsl -lgslcblas -ldouble-conversion -lz -lm

if command -v em++ >/dev/null 2>&1; then
  if [[ ! -f "$WASM_DEPS/lib/libgsl.a" || ! -f "$WASM_DEPS/lib/libdouble-conversion.a" ]]; then
    echo "WASM GSL/double-conversion not found in $WASM_DEPS. Run scripts/build-wasm-deps.sh first." >&2
    exit 1
  fi
  echo "Building web/engine/potrace.js..."
  emcc -O2 "${INC[@]}" -c "$POTRACE/curve.c" -o "$OUT_NATIVE/curve.wasm.o"
  emcc -O2 "${INC[@]}" -c "$POTRACE/trace.c" -o "$OUT_NATIVE/trace.wasm.o"
  emcc -O2 "${INC[@]}" -c "$POTRACE/decompose.c" -o "$OUT_NATIVE/decompose.wasm.o"
  emcc -O2 "${INC[@]}" -c "$POTRACE/potracelib.c" -o "$OUT_NATIVE/potracelib.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$TRACE/imagemap.cpp" -o "$OUT_NATIVE/imagemap.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$TRACE/quantize.cpp" -o "$OUT_NATIVE/quantize.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$ROOT/engine/src/inkscape-filterset.cpp" -o "$OUT_NATIVE/filterset.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$ROOT/engine/src/ink-trace.cpp" -o "$OUT_NATIVE/ink-trace.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$TRACE/cielab.cpp" -o "$OUT_NATIVE/cielab.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$TRACE/siox.cpp" -o "$OUT_NATIVE/siox.wasm.o"
  em++ -std=c++17 -O2 -fwasm-exceptions "${INC[@]}" -c "$ROOT/engine/src/ink-siox.cpp" -o "$OUT_NATIVE/ink-siox.wasm.o"

  echo "Compiling lib2geom to WASM for pixel-art tracing..."
  GEOM_COMMON=(
    -std=c++20 -O2 -DHAVE_GSL
    -sUSE_BOOST_HEADERS=1
    -I"$GEOM/include" -I"$GEOM/src/2geom"
    -I"$WASM_DEPS/include"
  )
  for f in "${GEOM_SRCS[@]}"; do
    src="$f"
    if [[ "$(basename "$f")" == "geometric-intersection.cpp" && -f "$ROOT/engine/src/geometric-intersection-wasm.cpp" ]]; then
      src="$ROOT/engine/src/geometric-intersection-wasm.cpp"
    fi
    em++ -fwasm-exceptions "${GEOM_COMMON[@]}" -c "$src" -o "$OUT_NATIVE/2geom-wasm/$(basename "$f" .cpp).o"
  done
  emar rcs "$OUT_NATIVE/lib2geom-wasm.a" "$OUT_NATIVE/2geom-wasm"/*.o
  em++ -std=c++20 -O2 -fwasm-exceptions \
    -I"$DEPIXEL/include" -I"$DEPIXEL/include/depixelize" -I"$DEPIXEL/src/depixelize" \
    -I"$GEOM/include" -I"$GEOM/src/2geom" \
    -c "$DEPIXEL/src/depixelize/depixelize.cpp" -o "$OUT_NATIVE/depixelize.wasm.o"

  AUTOTRACE_WASM=0
  if [[ -f "$ROOT/build/trace/wasm-glib/libglib-2.0.a" ]]; then
    echo "Building Autotrace for WASM with the prepared GLib..."
    AUTOTRACE_WASM=1
  else
    echo "WASM GLib is not prepared; Autotrace and centreline stay native-only for now." >&2
  fi

  MODE_OBJS=(
    "$OUT_NATIVE/cielab.wasm.o" "$OUT_NATIVE/siox.wasm.o" "$OUT_NATIVE/ink-siox.wasm.o"
    "$OUT_NATIVE/depixelize.wasm.o"
  )
  if [[ "$AUTOTRACE_WASM" == 1 ]]; then
    mkdir -p "$OUT_NATIVE/autotrace-wasm"
    for f in "${AT_SRCS[@]}"; do
      emcc -O2 -std=c17 -DHAVE_CONFIG_H -I"$OUT_NATIVE/autotrace" -I"$AUTOTRACE" \
        -I"$ROOT/build/trace/wasm-glib/include" \
        -c "$f" -o "$OUT_NATIVE/autotrace-wasm/$(basename "$f" .c).o"
    done
    emar rcs "$OUT_NATIVE/libautotrace-wasm.a" "$OUT_NATIVE/autotrace-wasm"/*.o
    em++ -std=c++20 -O2 \
      -I"$AUTOTRACE" -I"$OUT_NATIVE/autotrace" \
      -I"$DEPIXEL/include" -I"$GEOM/include" -I"$GEOM/src/2geom" \
      -I"$ROOT/build/trace/wasm-glib/include" \
      -c "$ROOT/engine/src/ink-trace-modes.cpp" -o "$OUT_NATIVE/ink-trace-modes.wasm.o"
    MODE_OBJS+=("$OUT_NATIVE/ink-trace-modes.wasm.o" "$OUT_NATIVE/libautotrace-wasm.a" "$ROOT/build/trace/wasm-glib/libglib-2.0.a")
  else
    # Pixel-art still needs the modes object. Compile it without Autotrace if GLib is missing.
    echo "Skipping Autotrace WASM object." >&2
  fi

  EXPORTS='["_ink_trace_rgba","_ink_siox_rgba","_ink_trace_depixelize","_malloc","_free"]'
  if [[ "$AUTOTRACE_WASM" == 1 ]]; then
    EXPORTS='["_ink_trace_rgba","_ink_siox_rgba","_ink_trace_autotrace","_ink_trace_depixelize","_malloc","_free"]'
  else
    # Provide pixel-art even when Autotrace WASM is unavailable.
    em++ -std=c++20 -O2 -fwasm-exceptions -DINK_TRACE_NO_AUTOTRACE \
      -I"$DEPIXEL/include" -I"$GEOM/include" -I"$GEOM/src/2geom" \
      -c "$ROOT/engine/src/ink-trace-modes.cpp" -o "$OUT_NATIVE/ink-trace-modes.wasm.o"
    MODE_OBJS+=("$OUT_NATIVE/ink-trace-modes.wasm.o")
  fi

  em++ -O2 -fwasm-exceptions \
    "$OUT_NATIVE/curve.wasm.o" "$OUT_NATIVE/trace.wasm.o" "$OUT_NATIVE/decompose.wasm.o" "$OUT_NATIVE/potracelib.wasm.o" \
    "$OUT_NATIVE/imagemap.wasm.o" "$OUT_NATIVE/quantize.wasm.o" "$OUT_NATIVE/filterset.wasm.o" "$OUT_NATIVE/ink-trace.wasm.o" \
    "${MODE_OBJS[@]}" "$OUT_NATIVE/lib2geom-wasm.a" \
    "$WASM_DEPS/lib/libgsl.a" "$WASM_DEPS/lib/libgslcblas.a" "$WASM_DEPS/lib/libdouble-conversion.a" \
    -sMODULARIZE=1 -sEXPORT_NAME=InkPotrace \
    -sEXPORTED_FUNCTIONS="$EXPORTS" \
    -sEXPORTED_RUNTIME_METHODS='["ccall","cwrap","UTF8ToString","HEAPU8"]' \
    -sALLOW_MEMORY_GROWTH=1 \
    -sENVIRONMENT=web,worker,node \
    -sFILESYSTEM=0 \
    -o "$OUT_WEB/potrace.js"
  echo "Wrote $OUT_WEB/potrace.js and potrace.wasm"
else
  echo "em++ not found; native helper only." >&2
fi
