#!/usr/bin/env bash
# Cross-compile GSL and double-conversion for the WASM engine build.
set -euo pipefail
PREFIX="${WASM_DEPS:-/tmp/wasm-deps/prefix}"
SRC="${WASM_DEPS_SRC:-/tmp/wasm-deps/src}"
mkdir -p "$SRC" "$PREFIX"

if ! command -v emcc >/dev/null 2>&1; then
  echo "emcc not found. Source the Emscripten environment first." >&2
  exit 1
fi

cd "$SRC"
if [[ ! -f gsl-2.7.1.tar.gz ]]; then
  wget -q https://ftp.gnu.org/gnu/gsl/gsl-2.7.1.tar.gz
fi
if [[ ! -d gsl-2.7.1 ]]; then
  tar xf gsl-2.7.1.tar.gz
fi
if [[ ! -f double-conversion-3.3.0.tar.gz ]]; then
  wget -q -O double-conversion-3.3.0.tar.gz https://github.com/google/double-conversion/archive/refs/tags/v3.3.0.tar.gz
fi
if [[ ! -d double-conversion-3.3.0 ]]; then
  tar xf double-conversion-3.3.0.tar.gz
fi

if [[ ! -f "$PREFIX/lib/libgsl.a" ]]; then
  cd "$SRC/gsl-2.7.1"
  emconfigure ./configure --prefix="$PREFIX" --disable-shared --enable-static --disable-dependency-tracking
  emmake make -j"$(nproc)"
  emmake make install
fi

if [[ ! -f "$PREFIX/lib/libdouble-conversion.a" ]]; then
  mkdir -p "$SRC/dc-build"
  cd "$SRC/dc-build"
  emcmake cmake "$SRC/double-conversion-3.3.0" -DCMAKE_INSTALL_PREFIX="$PREFIX" -DBUILD_SHARED_LIBS=OFF -DBUILD_TESTING=OFF
  emmake make -j"$(nproc)"
  emmake make install
fi

echo "WASM deps installed in $PREFIX"
