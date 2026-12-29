#!/usr/bin/env bash
# Build a native engine binary for local tests. Not required to open the editor.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${ROOT}/build/native"
mkdir -p "$OUT/2geom" "$OUT/obj"

if [[ ! -f "$OUT/lib2geom.a" ]]; then
  echo "Compiling lib2geom..."
  mapfile -t GEOM_SRCS < <(find "$ROOT/third_party/lib2geom/src/2geom" -name '*.cpp' ! -name 'doxygen.cpp' ! -path '*/orphan-code/*' | sort)
  for f in "${GEOM_SRCS[@]}"; do
    g++ -std=c++20 -O2 -DGPL_TAINT -DHAVE_GSL \
      -I"$ROOT/third_party/lib2geom/include" \
      -I"$ROOT/third_party/lib2geom/src/2geom" \
      -c "$f" -o "$OUT/2geom/$(basename "$f" .cpp).o"
  done
  ar rcs "$OUT/lib2geom.a" "$OUT"/2geom/*.o
fi

INCLUDES=(
  -I"$ROOT/engine/shims"
  -I"$ROOT/engine/include"
  -I"$ROOT/engine/src"
  -I"$ROOT/third_party/lib2geom/include"
  -I"$ROOT/third_party/inkscape/src"
  -I"$ROOT/third_party/inkscape/src/livarot"
  -I"$ROOT/third_party/inkscape/src/path"
)

SRCS=(
  "$ROOT/engine/src/xml.cpp"
  "$ROOT/engine/src/shapes.cpp"
  "$ROOT/engine/src/engine.cpp"
  "$ROOT/third_party/inkscape/src/path/path-boolop.cpp"
  "$ROOT/third_party/inkscape/src/svg/stringstream.cpp"
  "$ROOT/third_party/inkscape/src/svg/strip-trailing-zeros.cpp"
  "$ROOT/third_party/inkscape/src/util/numeric/precision.cpp"
)
for f in "$ROOT"/third_party/inkscape/src/livarot/*.cpp; do
  SRCS+=("$f")
done

echo "Compiling engine..."
OBJS=()
for f in "${SRCS[@]}"; do
  obj="$OUT/obj/$(basename "$f" .cpp).o"
  extra=()
  if [[ "$(basename "$f")" == "path-boolop.cpp" ]]; then
    extra=(-include glib.h)
  fi
  g++ -std=c++20 -O2 -DINKSCAPE_UNIT_TEST "${extra[@]}" "${INCLUDES[@]}" -c "$f" -o "$obj"
  OBJS+=("$obj")
done

g++ -std=c++20 -O2 "${OBJS[@]}" "$OUT/lib2geom.a" -lgsl -lgslcblas -ldouble-conversion -lm \
  -o "$OUT/engine-test-lib.o" 2>/dev/null || true

# Link a tiny smoke test if present.
if [[ -f "$ROOT/engine/src/native_smoke.cpp" ]]; then
  g++ -std=c++20 -O2 -DINKSCAPE_UNIT_TEST "${INCLUDES[@]}" \
    "$ROOT/engine/src/native_smoke.cpp" "${OBJS[@]}" "$OUT/lib2geom.a" \
    -lgsl -lgslcblas -ldouble-conversion -lm -o "$OUT/engine-smoke"
  echo "Built $OUT/engine-smoke"
fi
if [[ -f "$ROOT/engine/src/scene_smoke.cpp" ]]; then
  g++ -std=c++20 -O2 -DINKSCAPE_UNIT_TEST "${INCLUDES[@]}" \
    "$ROOT/engine/src/scene_smoke.cpp" "${OBJS[@]}" "$OUT/lib2geom.a" \
    -lgsl -lgslcblas -ldouble-conversion -lm -o "$OUT/scene-smoke"
  echo "Built $OUT/scene-smoke"
fi
