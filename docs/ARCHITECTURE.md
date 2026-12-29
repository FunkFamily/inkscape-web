# Architecture plan: Inkscape in the browser

This plan replaces the earlier “simplified web editor” scope. The product target is a one-for-one copy of current desktop Inkscape that runs in the browser: same tools, toolbars, dialogs, menus, shortcuts, snapping, guides, grids, and SVG output, with the same layout and behavior.

The item-by-item checklist is [`docs/PARITY.md`](PARITY.md). It was generated from Inkscape’s own tool, dialog, action, menu, shortcut, and export lists.

**Source of truth**

- Inkscape source: [https://gitlab.com/inkscape/inkscape](https://gitlab.com/inkscape/inkscape)
- Commit studied: `4c39eccb3adaa568a8b535c4a522058c57405a65` (2026-12-24), version `1.5.0-dev`
- lib2geom submodule: `c7d8378ccc109bdb2ed30f0c8407725e93ffdd9b`
- Extensions submodule: `59fbb7bb7e2abd824339bda3e203a0bfcb06e5c8`
- XAML extension submodule: `3a16aa7372c96559a6af918f54e096dc5de16081`

A reverse-engineering report of Ubuntu Inkscape **1.2.2** (`REA-INKSCAPE-ANALYSIS.md`) was used only as a map of GTK leaks. Current source is newer and wins when they disagree. Example: 1.2.2 linked GTK 3; this tree requires GTK 4.14 and gtkmm 4.

The editor in open PR #2 is a simplified UI. It is not this parity target.

Austin approved the window-system research in PR #4. That research is the source for the window layout in this plan. The main editor uses a browser-native window layout that copies Inkscape’s docks, docked dialogs, and floating panels. A thin GTK-like layer, and a separate labeled mode that runs real Inkscape in a browser VM, are later optional phases.

---

## 1. What must stay true

1. A person using the web app should be able to do the same work as in desktop Inkscape, and get the same SVG and export results.
2. Drawing, editing, and export happen in the user’s browser, on the user’s machine.
3. The MCP server is for agents that have no browser. The browser app must not depend on a server export service.
4. The project stays GPL. Inkscape-derived code keeps upstream copyright notices.
5. Later work still includes an HTML drawing tool for agents, an agent HTML guide, a plug-and-play Docker stack, and tests.

Where an earlier plan said “rewrite a slim document model and a small tool set,” this plan overrides that.

---

## 2. Engine rule

The engine does **not** have to be a straight compile of all of Inkscape’s C++.

- **Reuse Inkscape C++ in WebAssembly** when that code is already fast and small, or when a rewrite would risk exact output. Proven examples: lib2geom, Livarot path booleans, and later the Cairo/Inkscape writers used for identity export.
- **Rewrite as a browser-native engine** when a direct WASM port would be slow, heavy, or a poor fit. Proven examples: the window chrome, toolbars, and dialogs; a single-threaded Cairo canvas redraw of a huge drawing; whole-document undo copies. The window layout still has to look and behave like Inkscape.

Correctness is judged by matching desktop Inkscape output, not by sharing every C++ class.

The 1.2.2 binary report found that `SPDocument`, `SPObject`, Livarot, filters, the Drawing renderer, snapping, and XML I/O had **zero direct GTK calls**. The GTK leaks were in UI helpers, `ObjectSet::pathBoolOp` canvas/message touches, `sp_ui_overwrite_file`, EventLog’s `Gtk::TreeStore`, and tool/dialog widgets. That supports stubbing GTK at the UI boundary. It does **not** prove that compiling the whole 1.5 `inkscape_base` library to WASM is practical. This tree still builds one library that includes `src/ui`, and `SPDocument` headers still include GLib/GIO.

---

## 3. What was verified

Toolchain: Emscripten 7.0.5. Builds were done outside this git repo.

### 3.1 Already verified in the first architecture pass

| Check | Result |
|---|---|
| Native lib2geom | Built |
| Unmodified `emcmake` of lib2geom or full Inkscape | Failed at configure |
| lib2geom WASM | 51/52 files compiled; one Boost interval file needed a WASM fenv workaround. Union output matched native. |
| Livarot + `sp_pathvector_boolop` WASM | Compiled and ran a union |
| Cairo 1.18.2 image/PNG WASM | Built with pixman, libpng, FreeType. A red-rectangle smoke test passed. Full Cairo with PS/PDF failed on a `ctime_r` clash unless those zlib surfaces were disabled. |
| `document.cpp` with `em++` | Failed: `giomm/simpleactiongroup.h` missing |
| XML node compile | Failed: needs GLib/glibmm and Boehm GC |

### 3.2 Newly verified for this revision

| Library | WASM result |
|---|---|
| libxml2 2.13.5 | Static library built. Node smoke test parsed an SVG string and printed `root=svg`. |
| libjpeg 9f | Static library built |
| libtiff 4.7.0 | Static library built (zlib; JPEG/WebP disabled in that configure) |
| libwebp 1.5.0 | Static library built |
| pixman, Cairo, FreeType, HarfBuzz, libpng, zlib, Boehm GC, GSL, double-conversion | Built in the earlier pass or as Emscripten ports |

### 3.3 Not verified here

These remain uncertain until a later PR actually builds them:

- GLib / GIO / glibmm for WASM. Other projects have patched GLib for Emscripten. This revision did not complete a GLib WASM build.
- Pango, Fontconfig, HarfBuzz-in-Pango text layout as Inkscape uses it
- Poppler PDF import
- CapyPDF
- libcdr / libvisio / libwpg
- ImageMagick / GraphicsMagick bitmap filters
- Pyodide running the current extension set, including native Python wheels those extensions import
- Any GPU renderer, worker pipeline, or 60 fps measurement. None of that exists yet.

Do not treat the unverified rows as done.

---

## 4. Browser-native design to measure

These are design targets. They are not current results.

### 4.1 Rendering

- On-screen canvas: **WebGPU first**, **WebGL2 fallback**.
- Tiling, dirty-region redraw, cache unchanged objects, level-of-detail while zooming and panning.
- Target: 60 fps on large drawings for pan and zoom of ordinary vector objects.

Honesty:

- The interactive canvas can be GPU.
- Desktop Inkscape’s identity renderer is CPU Cairo (`Inkscape::Drawing` for the canvas and PNG; `CairoRenderer` for PDF/PS/EMF). A GPU picture that “looks right” is not automatically the same pixels.
- SVG filters, markers, and text hinting are the usual places GPU and Cairo disagree.
- Until a regression suite shows a GPU export matches desktop Inkscape, **identity PNG/JPEG/TIFF/WebP export stays on the CPU path**, in a worker. A GPU raster path may exist as a fast preview or optional export only after it matches, or if the UI labels it as not identical.

60 fps while panning a 10,000-object drawing is a realistic **display** goal if most objects are cached tiles. It is **not** realistic if every frame re-runs Cairo filters and text layout for the whole drawing. That second case stays a CPU job and will miss 60 fps on large filtered files.

### 4.2 Document model

Browser-native scene graph:

- In-memory objects with incremental updates
- Spatial index for hit-testing
- Undo/redo as diffs, not whole-document copies

Reuse Inkscape’s SVG semantics and, where needed for exact output, Inkscape’s own object/style/LPE/filter code. The main editor does not embed GTK document windows. It uses the browser-native window layout in section 4.6.

### 4.3 Threads

Booleans, LPEs, filters, text layout, and exports run off the UI thread:

- Web Workers
- Transferable buffers, or shared memory when the page is cross-origin isolated
- Multithreaded WASM and SIMD where the browser supports them

Multithreaded WASM needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. A static host that cannot send those headers still has to work, single-threaded.

The UI thread never waits on a boolean, filter, or export.

### 4.4 Load

- Keep the first download small: shell, canvas, document core, lib2geom/Livarot.
- Lazy-load Pyodide, PDF/PS writers, filters, and rare tools on first use.
- Service worker cache and an installable offline PWA come after the core editor works.

A full Inkscape C++ WASM build plus Pyodide would be a large first download. That is one reason not to ship the whole desktop binary on first paint.

### 4.5 Export

- Every browser export runs on the user’s machine.
- Vector formats are generated in workers.
- Raster formats use the CPU identity renderer first. GPU rasterization is allowed only under the honesty rule in 4.1.
- Format list: see the Export formats section of [`PARITY.md`](PARITY.md). It includes built-in SVG, SVGZ, PNG, PDF, PS, EPS, EMF, WMF, ODG, POV, LaTeX, GIF, plus extension formats such as DXF, HPGL, XAML, Synfig, optimized SVG, JPEG, TIFF, and WebP.

Pyodide is the planned way to run the Python extensions in the browser. That is a goal, not a completed port. Extensions that shell out to other programs cannot run in the browser.

### 4.6 Window layout

The main editor copies Inkscape’s window layout with ordinary browser UI:

- menu bar
- tool controls bar
- left toolbox
- canvas in the middle, on the GPU path in section 4.1
- dialog dock on the right
- colour palette and status bar
- dialogs that can dock, tab, and float

Docked dialogs stay in the dock. A dialog can be torn off into a floating panel inside the page, and a floating panel can be docked again. This is the layout approved from the PR #4 window-system research.

Public GTK-in-the-browser ports show that a real Inkscape window can appear in a browser. That does not make GTK the main editor. Those ports use a deprecated GTK backend, need unofficial patches, and do not give this project’s GPU canvas.

---

## 5. What cannot run in a browser

These are blocked by the browser sandbox or by missing desktop programs, not by missing UI work:

- The computer’s own window manager, real X11/Wayland/Windows/macOS windows for a GTK program, and the desktop print dialog
- Spawning external programs: Python as a system process, Scribus (`Export to PDF via Scribus`), Ghostscript, and similar helpers
- Reading the user’s desktop fontconfig database and matching desktop font hinting exactly, unless the same font files are loaded into the engine
- Direct disk paths, recent-file OS integration, and native file dialogs beyond the browser file picker
- Some import libraries that expect a desktop filesystem and optional GUI dialogs, until each one is proven in WASM

Headless desktop Inkscape can still do those jobs on a server. That path is only for the MCP fallback, and it must be labeled as not the in-browser engine.

---

## 6. MCP, HTML agent drawing, Docker

- MCP uses Streamable HTTP and bearer-token auth. The token is never logged and never committed.
- MCP should run the **same engine** in Node/WASM where possible.
- If a format is not ported yet, MCP may fall back to headless desktop Inkscape, and the tool result must say so.
- Agents also get an HTML drawing tool and an HTML guide. Those sit on the same document/export engine.
- Docker remains a plug-and-play stack for the static app and the MCP server. No secrets in the image.

---

## 7. What PR #2 can keep

Open PR #2 (`cursor/browser-vector-editor-c40d`) is a simplified editor. Useful pieces to keep or reuse:

- The Emscripten build of lib2geom and Livarot, including the boolean smoke path
- The small GLib C shims used only by that path math
- Static hosting of a browser page
- GPL notices for vendored Inkscape path code

Do not keep as the product UI:

- The simplified toolbar, layers panel, and fill/stroke panel
- The slim hand-written document model, once the parity scene graph exists
- Browser `canvas.toBlob` PNG as the identity export
- Any claim that PR #2 already matches Inkscape

PR #2 can stay open as a prototype. Parity work should replace its UI, not grow that simplified UI into a fake Inkscape.

---

## 8. Correctness and performance gates

**Correctness.** A visual and output regression suite renders and exports a corpus of SVGs, including Inkscape’s own test files under `testfiles/`, and compares the result with desktop Inkscape. SVG text compare, PNG pixel compare, and PDF compare where the format allows it.

**Performance.** Benchmarks run in CI and the numbers are published in `docs/PERFORMANCE.md`:

- startup time
- opening a large SVG
- frame time while panning a 10,000-object drawing
- boolean operation time
- export time

`docs/PERFORMANCE.md` does not exist yet, because there are no measurements yet. Do not invent numbers.

Goals that are realistic to **aim for**, and must be measured before anyone claims them:

- UI thread stays responsive during boolean and export
- Pan/zoom of a large unfiltered drawing near 60 fps on a current desktop browser with WebGPU or WebGL2

Goals that are **not realistic** as unconditional promises:

- 60 fps while live-rendering heavy SVG filters on a 10,000-object drawing
- GPU PNG pixels matching desktop Cairo on the first GPU renderer
- First download as small as a toy editor if Pyodide and all exporters are included up front
- Identical text layout without the same fonts and a compatible shaper

---

## 9. Phase order

Each phase is one working, mergeable pull request. Do not merge unless asked. A phase is not done if the app no longer opens and performs the previous phase’s working features.

1. **This plan.** Architecture, parity tracker, GPL license. No editor required.
2. **Working canvas shell.** Browser page with WebGPU/WebGL2 canvas, a real scene graph, pan/zoom, and a visible drawing. Keep using the page after refresh. Start the benchmark harness with empty or tiny baselines written to `docs/PERFORMANCE.md`.
3. **Path math in workers.** Move lib2geom/Livarot booleans off the UI thread. Union/difference still works. UI stays usable while it runs.
4. **Inkscape chrome and window layout.** Menus, toolbars, and default shortcuts from `menus.ui` and `inkscape.xml`, wired to the scene graph. The page uses Inkscape’s layout: menu, tool controls, left toolbox, canvas, right dialog dock, palette, and status bar. Dialogs can dock, tab, and float. Unfinished commands stay visible and marked, matching `PARITY.md`.
5. **Core dialogs, first group.** Fill and Stroke, Layers and Objects, Align and Distribute, Transform, Document Properties, Export. Each dialog must open in the dock or as a floating panel, and change the document.
6. **Tools to parity, first group.** Select, Node, Rect, Arc, Star, Pen, Pencil, Text, Zoom, Dropper. Snapping, guides, and grids land here or in the next PR if this one would stop being reviewable.
7. **Remaining tools and dialogs.** Continue through `PARITY.md` until every tool and named dialog is at least usable, then tighten to parity.
8. **Text, filters, and live path effects.** Prefer Inkscape’s own effect and filter code where rewrite would change output. Run heavy work in workers.
9. **Identity export.** CPU SVG/PNG/PDF and the other built-in formats, in workers, compared with desktop Inkscape. GPU raster stays optional until it matches.
10. **Python extensions in Pyodide.** Lazy-load. Start with DXF, HPGL, optimized SVG, Synfig, XAML, then the rest of the current `.inx` output list. Flag any extension that needs a desktop program.
11. **MCP server.** Same engine in Node. Headless Inkscape fallback only for formats not yet ported, clearly flagged. Bearer token never logged.
12. **PWA, Docker, CI hardening.** Offline cache, cross-origin isolation headers documented, full regression and performance jobs.

Snapping, guides, and grids are required for parity. They are called out in phase 6 so they are not forgotten after the first tools land.

Optional later phases, after the main editor works. They are not required for the phases above:

13. **Thin GTK-like layer.** Windows, widgets, and events with names close to GTK, implemented in the browser, so more of Inkscape’s real dialog code can be reused. Only if rewriting every dialog by hand becomes the bottleneck.
14. **Labeled “run real Inkscape” mode.** A browser VM that runs desktop Inkscape. It stays a separate, clearly labeled mode. It is not the everyday editor.

---

## 10. License

Inkscape `COPYING` at the studied commit: most source is GPL-2.0-or-later; complete binaries are GPL-3.0-or-later. This repository is GPL-3.0-or-later. lib2geom is LGPL-2.1 or MPL-1.1.

This plan does not vendor the Inkscape tree.

---

## 11. Open risks

- Exact SVG output depends on Inkscape’s style, marker, and LPE serialization, not only on path geometry.
- Text is the easiest way for browser and desktop to drift.
- GLib in WASM is still unproven in this project.
- Poppler and CapyPDF are still unproven in this project.
- Pyodide may not provide every native module an extension imports.
- Cross-origin isolation can break third-party assets if headers are wrong.
- A browser-native dock can look like Inkscape and still miss docking details, shortcuts, and accessibility.
- A browser VM mode depends on a large download and, for some engines, a licence that does not allow self-hosting.

No blocker for updating this plan. The later work is large because parity and identity output are large, not because lib2geom failed to compile.
