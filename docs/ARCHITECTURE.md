# Architecture plan: browser editor and shared MCP engine

This document is the phase 1 plan for a client-side web editor and an MCP server that share one drawing engine. It is based on Inkscape source, not on a binary reverse-engineering report.

**Source studied**

- Inkscape: [https://gitlab.com/inkscape/inkscape](https://gitlab.com/inkscape/inkscape)
- Commit: `4c39eccb3adaa568a8b535c4a522058c57405a65` (2026-12-24), version `1.5.0-dev` from the top-level `CMakeLists.txt`
- Bundled lib2geom submodule: `c7d8378ccc109bdb2ed30f0c8407725e93ffdd9b`, library version 1.5.0

The editor and MCP server are **not** implemented in this phase.

---

## 1. What we are building

Two products, one engine:

1. **A fully client-side static web editor.** A person opens a page, draws, and saves SVG, PNG, or PDF. No application server is required to edit.
2. **An MCP server** that uses the same engine, so a drawing made through MCP matches the editor.

The suggested split was tested, not assumed: compile Inkscape’s non-GUI geometry and path code to WebAssembly, then put a new web UI on top.

---

## 2. How Inkscape is structured

Inkscape is a C++20 desktop program. The document **is** SVG/XML. Everything else is layered on that tree.

### 2.1 Document model

Inkscape keeps two trees in `SPDocument` (`src/document.h`, `src/document.cpp`):

- **XML / repr tree** (`src/xml/`): parsed SVG. `src/xml/README` describes this as a generic XML store with change notifications and undo. Load and save go through libxml2 (`src/xml/repr-io.cpp`).
- **Object tree** (`src/object/`): typed SVG objects (`SPRoot`, `SPPath`, `SPRect`, `SPText`, groups, gradients, clones, and so on). `src/object/README` says XML changes flow into objects through observers; writing back to XML is an explicit `updateRepr()`.

`SPDocument` also owns the id dictionary, undo stacks, pages, and the CSS cascade (via bundled libcroco). Layers are groups with Inkscape layer attributes, managed by `LayerManager` (`src/layer-manager.h`), which is tied to a desktop view.

Important coupling: `SPDocument` is **not** a GUI-free core. Its headers include GLib, GIO (`giomm`), gtkmm-related application types, desktop/window classes, and libavoid. The XML node base also pulls in Boehm GC (`src/inkgc/`) and `glibmm/ustring`.

The build does **not** produce a headless library. `src/CMakeLists.txt` builds one big `inkscape_base` that includes document code, livarot, display, extensions, **and** `src/ui`. About 2,740 C/C++ files live under `src/`. About 651 files are under `src/ui`.

### 2.2 Geometry: lib2geom

lib2geom (`src/3rdparty/2geom`, from [lib2geom](https://gitlab.com/inkscape/lib2geom)) is the 2D geometry library: points, affines, Bézier paths, SVG path parse/write, intersections, and its own boolean operations (`Geom::PathIntersectionGraph`).

From lib2geom’s `README.md` and `CMakeLists.txt`:

- C++20, Boost headers, GSL, double-conversion
- CMake requires GLib even though the **library sources** do not include `glib.h` (tests and demo “toys” do)
- Cairo is used by optional path-sink / clipper helpers
- GTK4 is only for demo programs

License: LGPL-2.1 **or** MPL-1.1 (`LICENSE.md`). Combining it into this GPL project is allowed.

### 2.3 Path operations: livarot

`src/livarot/README` says livarot is still used for:

- binary path operations (union, difference, intersection, and related)
- path offsetting
- some text-in-shape work

Inkscape’s user-facing boolean command is `sp_pathvector_boolop` in `src/path/path-boolop.cpp`. That function uses livarot `Path` / `Shape`, not only lib2geom’s Greiner-Hormann booleans. lib2geom’s own README notes that its exact boolean ops do not handle degenerate cases. For results that match Inkscape, the engine should keep livarot booleans.

Livarot sources include `glib.h` for `g_malloc`, `g_realloc`, `g_free`, `g_assert`, `g_warning`, and `g_random_double_range`. That is a thin GLib C dependency, not GTK.

### 2.4 Rendering: Cairo

`src/display/README` says canvas rendering uses Cairo. The drawing tree (`DrawingItem` and friends in `src/display/`) turns the object tree into Cairo drawing.

Export uses the same idea:

- PNG: Cairo image surface (`src/helper/png-write.*`, `src/extension/internal/png-output.*`)
- PDF / PS: Cairo PDF/PS surfaces (`cairo-renderer-pdf-out.*`, `cairo-ps-out.*`)
- Optional newer PDF path: bundled CapyPDF (`src/3rdparty/capypdf`), which needs FreeType, PNG, JPEG, TIFF, zlib, and Little CMS

Text layout uses Pango, HarfBuzz, FreeType, and Fontconfig (`src/libnrtype/font-factory.h`).

### 2.5 GTK UI

Inkscape 1.5 requires **GTK 4.14+** and **gtkmm 4.13+** (`CMakeScripts/DefineDependsandFlags.cmake`). The UI lives mainly in `src/ui/` (tools, dialogs, canvas widgets) and `src/widgets/`. `SPDesktop` (`src/desktop.h`) includes `gtk/gtk.h` and is the editing view: selection, tools, snap, zoom.

Tools (`src/ui/tools/`) are GTK/GDK event handlers. A browser port cannot reuse those classes as-is.

### 2.6 Python extensions and other pieces that matter for a browser port

- **Extensions** (`src/extension/`): input/output and effects. Script extensions spawn Python through GLib (`src/extension/implementation/script.h` includes gtkmm). The Python extension set is a git submodule (`share/extensions`) and was not present in a plain clone.
- **Live path effects** (`src/live_effects/`, 189 files): non-destructive path modifiers. Headers include GTK widget registry types.
- **Actions** (`src/actions/`): Gio actions. Comments say they avoid gtkmm “to eventually allow a headless version,” but they still sit on the GTK application object.
- **Command line**: `inkscape --export-filename=...` can export without opening the full GUI, but the binary is still linked to GTK.
- **Color management**: Little CMS (`src/colors/cms/`).
- **Tracing**: Potrace / autotrace / depixelize.
- **Garbage collection**: Boehm GC for the XML tree.

There is no existing “compile Inkscape core to WASM” switch in this source tree.

---

## 3. License (verified from Inkscape’s own files)

From Inkscape `COPYING` at the commit above:

- Most Inkscape source is **GNU GPL version 2 or later**.
- Some `src/3rdparty` libraries are LGPL or MPL.
- A few files are GPL/LGPL version 3 or later, or dual-licensed.
- **Complete Inkscape binaries are covered by GNU GPL version 3 or later.**

lib2geom is dual-licensed LGPL-2.1 or MPL-1.1.

This repository therefore uses **GPL-3.0-or-later**. The `LICENSE` file is the GPL version 3 text from Inkscape’s `LICENSES/GPL-3.0.txt`. Original code in this repo uses the same license. Any later file copied or adapted from Inkscape must keep the upstream copyright notice.

This phase does **not** vendor Inkscape or lib2geom trees.

---

## 4. WebAssembly feasibility: what was actually compiled

Toolchain: Emscripten **7.0.5**. Host compiler for native baselines: g++ 13. Builds lived outside this git repo.

### 4.1 Unmodified upstream builds

| Attempt | Result | Why |
|---|---|---|
| Native lib2geom CMake build | **Succeeded** (`lib2geom.a`) | Baseline: the library itself is healthy. GTK was missing, so toys were skipped. |
| `emcmake` lib2geom, unmodified | **Failed at configure** | CMake looks for Boost, GSL, double-conversion, and GLib in the Emscripten sysroot. Host copies are ignored. |
| `emcmake` full Inkscape, unmodified | **Failed at configure** | Required packages missing for WASM: harfbuzz, pangocairo, pangoft2, fontconfig, gmodule-2.0, bdw-gc, lcms2. After those, the same file also requires GTK 4, gtkmm, cairomm, and more. |

A straight “compile Inkscape with Emscripten” does not work.

### 4.2 lib2geom to WASM

Succeeded after supplying WASM builds of the real dependencies (not a rewrite of the geometry code):

- Emscripten Boost headers port
- GSL 2.7.1 cross-compiled with `emconfigure`
- double-conversion 3.3.0 cross-compiled with `emcmake`

**51 of 52** lib2geom library `.cpp` files compiled with `em++ -std=c++20`.

The one failure was `geometric-intersection.cpp`. It includes Boost.Numeric.Interval. Emscripten’s Boost config sets `BOOST_NO_FENV_H` for WASM (`boost/config/platform/wasm.hpp`), and Boost then errors: “Please specify rounding control mechanism.” A one-file wrapper that undefines that macro after including `boost/config.hpp` compiled the same source. That is a portability flag, not a geometry rewrite.

Linked WASM smoke test (two overlapping squares, union):

- Native lib2geom: `union_paths=1 svg=M 10 5 H 15 V 15 H 5 V 10 H 0 V 0 H 10 z`
- WASM lib2geom: **the same output**

So lib2geom **can** run in the browser, including path parse and boolean union.

### 4.3 Livarot boolean operations to WASM

All 17 livarot `.cpp` files compiled with `em++`. Linking needed:

- lib2geom
- a **small GLib C shim** (`g_malloc` / `g_free` / `g_realloc` / asserts / `g_warning` / `g_random_double_range`) because a real GLib WASM build was not part of this check
- Inkscape `src/svg/stringstream.cpp` and `strip-trailing-zeros.cpp` (livarot path dump)
- `src/path/path-boolop.cpp`, which includes `glibmm/i18n.h` only for translation macros. A stub of those macros was enough; the boolean algorithm itself compiled.

WASM smoke test of Inkscape’s `sp_pathvector_boolop(..., bool_op_union, ...)` on the same two squares:

- `livarot_union_paths=1 svg=M 0 0 V 10 H 5 V 15 H 15 V 5 H 10 V 0 z`

That is the same union shape as the lib2geom result, with a different path start point. Livarot booleans **can** run in WASM.

`src/util/numeric/precision.cpp` still includes `preferences.h` (glibmm). A later engine build should compile that file with a tiny precision default, the same way Inkscape’s unit tests already do (`INKSCAPE_UNIT_TEST`).

### 4.4 Cairo to WASM

Emscripten has **no** stock Cairo port. Cairo 1.18.2 **did** cross-compile as a static library when:

- pixman 0.44.2 was built with Meson for WASM
- image surface, PNG, and FreeType were enabled
- X11, Fontconfig, and GLib were disabled
- zlib-backed PS/PDF/script surfaces were disabled

A full Cairo build with zlib surfaces failed on `cairo-ps-surface.c`: Cairo’s local `ctime_r` clashes with Emscripten’s `time.h`. That is a small portability patch, not a reason to abandon Cairo.

WASM smoke test: create a 16×16 image surface, fill a red rectangle, read the pixel. Result: `r=255 a=255`. Cairo image rendering **works** in WASM.

Inkscape’s own `src/display/cairo-utils.cpp` did **not** compile: it includes `cairomm`, which is the C++ GTK-era wrapper. The C Cairo library is usable; cairomm and the GTK display layer are not the browser path.

### 4.5 Document model, export, GTK

| Piece | WASM compile attempt | Result |
|---|---|---|
| `src/document.cpp` | `em++` | Failed immediately: `giomm/simpleactiongroup.h` not found |
| `src/xml/node.cpp` | after providing Boehm GC headers | Failed: `glibmm/ustring.h` not found |
| `src/xml/repr-io.cpp` | `em++` | Failed: `libxml/parser.h` not found (libxml2 is not an Emscripten port; it can be cross-compiled later) |
| Boehm GC 8.2.8 | `emconfigure` | **Built** `libgc.a` |
| GTK UI | not a realistic Emscripten target without a full GTK stack | Must be rewritten for this product |

**Conclusion from the compiles:** geometry, livarot booleans, and Cairo image/PNG rendering can go to WASM. The Inkscape document object, XML helpers, preferences, text layout, and GTK UI cannot be dropped in unchanged. They must be extracted or rewritten behind a new engine API.

### 4.6 Other browser approaches, recorded and not chosen

A third-party project, Vectomira, publishes scripts that compile Inkscape 1.5 alpha and GTK 4 to WASM and show the real GTK UI through GTK’s Broadway backend. That shows a full GTK-in-the-browser port is being attempted. It is a different product: the desktop UI, a large patched dependency stack, and a weaker fit for a headless MCP engine that must match a custom web editor.

This plan does **not** wait on that approach.

---

## 5. Chosen approach

### 5.1 Shared engine

Build a **headless C++ engine** with a stable C ABI:

- Load / save SVG
- Inspect and edit the object tree (create shapes, paths, text, groups/layers)
- Fill, stroke, transform, z-order
- Path node editing
- Boolean operations through livarot (Inkscape-compatible)
- Export PNG (Cairo image surface) and PDF (Cairo PDF once the `ctime_r` clash is patched, or a later CapyPDF port)
- Undo / redo

Compile that engine:

- to **WebAssembly** for the static web editor
- to **native code or the same WASM** for the MCP server

The editor and MCP must call the **same engine functions**. They must not each invent their own boolean, transform, or export logic.

lib2geom, livarot, and Cairo are the pieces worth carrying forward from Inkscape. The SVG object model should follow Inkscape’s split (XML tree + typed objects + `updateRepr()`), but it has to be re-homed off GLib/GTK. Copying `SPDocument` unchanged is not viable.

When engine code is taken from Inkscape, keep the copyright headers and GPL.

### 5.2 (a) Fully client-side static web editor

- Static files only: HTML, JS/CSS, `.wasm`. Any static host is enough.
- New web UI, because the GTK UI cannot be reused for this product:
  - canvas
  - tools (select, node, rectangle, ellipse, path/pen, text)
  - layers
  - object properties
  - fill and stroke
  - export SVG / PNG / PDF
- The browser UI talks to the WASM engine. Drawing math stays in the engine so MCP matches.
- Files stay on the user’s machine (open/save with the browser file APIs).
- No login is required for local editing.

GTK Broadway is rejected for this product: we need a web-native UI and a headless engine, not a desktop widget tree in a canvas.

### 5.3 (b) MCP server on the same engine

- **Streamable HTTP** MCP transport
- **Bearer-token authentication**
- The token is read from the environment or a secret file, **never logged**, never written into the repo
- Tools should cover the same operations as the editor MVP: create/open document, add/edit objects, boolean path ops, set fill/stroke, export SVG/PNG/PDF
- Run the same engine binary/WASM so exported geometry matches the editor
- Bind to localhost by default; document how to put it behind HTTPS if it is exposed

### 5.4 What to rewrite vs compile

| Area | Plan |
|---|---|
| lib2geom | Compile to WASM / native, with the Boost fenv workaround |
| livarot + `path-boolop` | Compile, replace GLib C calls with a tiny shim or real GLib |
| Cairo image/PNG | Compile to WASM; patch PS/PDF `ctime_r` when PDF export lands |
| SVG XML parse | Cross-compile libxml2, or use a browser XML parser **only** if round-trip tests prove SVG fidelity. Prefer libxml2 for Inkscape-like I/O. |
| Document / object model | Rewrite a slim model inspired by `SPDocument` / `SPObject`, without GLib/GTK |
| Rendering for the canvas | Engine produces a display list or Cairo image; the web UI paints it. Do not port `SPDesktop`. |
| Text | Browser fonts + HarfBuzz/FreeType in the engine for export that matches. Pango/GTK font UI is rewritten. |
| GTK UI, tools, dialogs | Rewrite in the web UI |
| Python extensions | Out of MVP. Later: a documented subset, or Pyodide if still needed |
| Live path effects | After MVP, port effect-by-effect using lib2geom |
| Filters, mesh gradients, 3D boxes | After MVP |

---

## 6. Phased build order for later work

Do these in order. Each phase should land through a pull request. Do not merge unless asked.

### Phase 2 — Editor MVP

1. Engine skeleton with the C ABI and SVG load/save.
2. WASM build of lib2geom + livarot + Cairo image/PNG.
3. Web UI: canvas, select/move, rectangle, ellipse, path, fill/stroke, layers list, properties panel, undo.
4. Export SVG and PNG from the engine. PDF as soon as Cairo PDF links.
5. Static hosting check: open the built files with no app server.

MVP means a person can draw simple shapes and paths, change fill and stroke, group into layers, edit nodes, and export. It does **not** mean every Inkscape dialog.

### Phase 3 — MCP server

1. Streamable HTTP MCP server wrapping the same engine.
2. Bearer-token auth; token never logged.
3. Tools that match editor operations.
4. A fixture that runs one drawing in the editor engine and the same commands through MCP and compares SVG output.

### Phase 4 — Tests

- **Unit tests** for geometry, booleans, SVG round-trip, and engine commands
- **Playwright** tests for the editor MVP in a real browser
- **MCP integration** tests for auth (missing/wrong token fails; good token works) and for tool results
- Confirm logs never contain the bearer token

### Phase 5 — GitHub Actions CI

On every pull request:

- license check (GPL text present)
- unit tests
- WASM engine build
- Playwright
- MCP integration tests
- secret scan mindset: fail if `.env` or key files appear

### Phase 6 — Dockerfile

One image that can:

- build the static editor
- run the MCP server

No secrets baked into the image. Token comes from the runtime environment.

### Phase 7 — README

Rewrite the README for a non-developer owner:

- what the editor is
- how to open it
- how to run the MCP server
- how to set the token without putting it in git
- license and Inkscape credit

---

## 7. Risks and follow-ups

- **SVG fidelity.** A slim document model will not match every Inkscape feature on day one. Keep golden SVG files and compare.
- **Text.** Font metrics are the easiest way for editor and MCP to drift. Both must use the engine’s text layout.
- **PDF.** Cairo PDF needs the `ctime_r` portability fix. CapyPDF is optional later.
- **GLib.** Livarot only needs a few C functions. The document model needs a real replacement for `glibmm::ustring` and friends, not a 5-line shim.
- **Scope.** Live path effects, filters, and Python extensions are real Inkscape features and are intentionally after MVP.

No blocker for finishing phase 1. The later engine work is large because `inkscape_base` is not a headless library, not because lib2geom or livarot failed to compile.
