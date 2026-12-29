#!/usr/bin/env bash
# Compile lib2geom, livarot, and the drawing engine to WebAssembly.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${ROOT}/build/wasm"
WEB="${ROOT}/web/engine"
DEPS="${WASM_DEPS:-/tmp/wasm-deps/prefix}"
mkdir -p "$OUT/2geom" "$OUT/obj" "$WEB"

if ! command -v em++ >/dev/null 2>&1; then
  echo "em++ not found. Install Emscripten 7.0.5 and source emsdk_env.sh." >&2
  exit 1
fi

if [[ ! -f "$DEPS/lib/libgsl.a" || ! -f "$DEPS/lib/libdouble-conversion.a" ]]; then
  echo "WASM GSL/double-conversion not found in $DEPS. Run scripts/build-wasm-deps.sh first." >&2
  exit 1
fi

COMMON=(
  -std=c++20 -O2 -DGPL_TAINT -DHAVE_GSL -DINKSCAPE_UNIT_TEST
  -sUSE_BOOST_HEADERS=1
  -I"$ROOT/third_party/lib2geom/include"
  -I"$ROOT/third_party/lib2geom/src/2geom"
  -I"$DEPS/include"
)

echo "Compiling lib2geom to WASM objects..."
mapfile -t GEOM_SRCS < <(find "$ROOT/third_party/lib2geom/src/2geom" -name '*.cpp' ! -name 'doxygen.cpp' ! -path '*/orphan-code/*' | sort)
for f in "${GEOM_SRCS[@]}"; do
  src="$f"
  if [[ "$(basename "$f")" == "geometric-intersection.cpp" ]]; then
    src="$ROOT/engine/src/geometric-intersection-wasm.cpp"
  fi
  em++ "${COMMON[@]}" -c "$src" -o "$OUT/2geom/$(basename "$f" .cpp).o"
done
emar rcs "$OUT/lib2geom.a" "$OUT"/2geom/*.o

INCLUDES=(
  -I"$ROOT/engine/shims"
  -I"$ROOT/engine/include"
  -I"$ROOT/engine/src"
  -I"$ROOT/third_party/lib2geom/include"
  -I"$ROOT/third_party/inkscape/src"
  -I"$ROOT/third_party/inkscape/src/livarot"
  -I"$ROOT/third_party/inkscape/src/path"
  -I"$DEPS/include"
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

echo "Compiling engine and livarot..."
OBJS=()
for f in "${SRCS[@]}"; do
  obj="$OUT/obj/$(basename "$f" .cpp).o"
  extra=()
  if [[ "$(basename "$f")" == "path-boolop.cpp" ]]; then
    extra=(-include glib.h)
  fi
  em++ -std=c++20 -O2 -fexceptions -DHAVE_GSL -DINKSCAPE_UNIT_TEST -sUSE_BOOST_HEADERS=1 \
    -sDISABLE_EXCEPTION_CATCHING=0 \
    "${extra[@]}" "${INCLUDES[@]}" -c "$f" -o "$obj"
  OBJS+=("$obj")
done

EXPORTS='["_ink_engine_create","_ink_engine_destroy","_ink_engine_new_document","_ink_engine_load_svg","_ink_engine_save_svg","_ink_engine_state_json","_ink_engine_last_error","_ink_engine_add_rect","_ink_engine_add_ellipse","_ink_engine_add_star","_ink_engine_add_polygon","_ink_engine_add_path","_ink_engine_add_text","_ink_engine_select","_ink_engine_clear_selection","_ink_engine_delete_selection","_ink_engine_translate_selection","_ink_engine_scale_selection","_ink_engine_rotate_selection","_ink_engine_set_fill","_ink_engine_set_stroke","_ink_engine_set_stroke_width","_ink_engine_set_opacity","_ink_engine_set_text","_ink_engine_boolean","_ink_engine_convert_to_path","_ink_engine_nodes_json","_ink_engine_move_node","_ink_engine_move_handle","_ink_engine_raise","_ink_engine_lower","_ink_engine_raise_to_front","_ink_engine_lower_to_back","_ink_engine_add_layer","_ink_engine_set_current_layer","_ink_engine_rename_layer","_ink_engine_delete_layer","_ink_engine_toggle_layer_visibility","_ink_engine_undo","_ink_engine_redo","_ink_engine_begin_undo_group","_ink_engine_end_undo_group","_ink_engine_revision","_ink_engine_hit_test","_ink_engine_changes_json","_ink_engine_undo_depth","_ink_engine_undo_bytes","_ink_engine_run","_ink_engine_query","_malloc","_free"]'

echo "Linking web/engine/inkscape-engine.js"
em++ -std=c++20 -O2 -fexceptions "${OBJS[@]}" "$OUT/lib2geom.a" \
  "$DEPS/lib/libgsl.a" "$DEPS/lib/libgslcblas.a" "$DEPS/lib/libdouble-conversion.a" \
  -sUSE_BOOST_HEADERS=1 \
  -sMODULARIZE=1 -sEXPORT_NAME=InkscapeEngine \
  -sEXPORTED_FUNCTIONS="$EXPORTS" \
  -sEXPORTED_RUNTIME_METHODS='["ccall","cwrap","UTF8ToString","stringToUTF8","lengthBytesUTF8"]' \
  -sALLOW_MEMORY_GROWTH=1 \
  -sSTACK_SIZE=8388608 \
  -sENVIRONMENT=web,worker,node \
  -sFILESYSTEM=0 \
  -sDISABLE_EXCEPTION_CATCHING=0 \
  -o "$WEB/inkscape-engine.js"

echo "Wrote $WEB/inkscape-engine.js and wasm"
