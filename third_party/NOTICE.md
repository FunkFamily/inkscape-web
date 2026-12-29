# Third-party source used by the editor

This folder vendors the Inkscape geometry pieces that the architecture plan
compiled to WebAssembly. Files keep their original copyright and SPDX headers.

## lib2geom

- Origin: Inkscape's bundled lib2geom at commit `c7d8378ccc109bdb2ed30f0c8407725e93ffdd9b`
- Upstream: https://gitlab.com/inkscape/lib2geom
- License: LGPL-2.1 or MPL-1.1 (`COPYING-LGPL-2.1`, `COPYING-MPL-1.1`)
- Tests, toys, Python bindings, and docs were omitted. Library sources are unchanged.

## Inkscape livarot and path booleans

Taken from Inkscape commit `4c39eccb3adaa568a8b535c4a522058c57405a65`
(https://gitlab.com/inkscape/inkscape):

- `src/livarot/` — path boolean kernel
- `src/path/path-boolop.cpp` and `path-boolop.h` — `sp_pathvector_boolop`
- `src/svg/stringstream.*` and `strip-trailing-zeros.*` — livarot path dump
- `src/util/numeric/precision.*` — numeric precision used by the SVG stream
- `src/helper/geom-curves.h` — curve helper used by livarot
- `src/style-enums.h` — fill-rule enums used by livarot
- `COPYING` — Inkscape license summary

Most of these files are GPL-2.0-or-later. Combined with this project they are
distributed under GPL-3.0-or-later, matching Inkscape's own COPYING note that
complete Inkscape binaries are GPL-3.0-or-later.

`engine/shims/` is original glue so livarot can compile without GLib/glibmm.
It is GPL-3.0-or-later like the rest of this repository.

## Potrace

- Origin: Potrace 1.16 by Peter Selinger
- Upstream: https://potrace.sourceforge.net/
- License: GPL-2.0-or-later (`third_party/potrace/COPYING`)
- Vendored library sources only: curve, trace, decompose, potracelib, and the
  headers those files need.

## Inkscape Trace Bitmap filters

Taken from Inkscape commit `4c39eccb3adaa568a8b535c4a522058c57405a65`:

- `src/trace/imagemap.*`, `quantize.*`, `filterset.*`, `pool.h`

`engine/src/inkscape-filterset.cpp` is that filterset file with the GdkPixbuf
include replaced so it can compile for the browser. The filter math is unchanged.

## Inkscape extensions and inkex

Taken from the Inkscape extensions submodule commit
`59fbb7bb7e2abd824339bda3e203a0bfcb06e5c8`:

- `web/extensions/inkex/`
- selected export and effect scripts listed in the Extension Gallery

License: GPL-2.0-or-later (`web/extensions/LICENSE.txt`).

## Pyodide, tinycss2, webencodings, and Scour

- Pyodide 314.0.8 runtime and the wheels needed by inkex are in `web/pyodide/`.
  Pyodide is Mozilla Public License 2.0.
- tinycss2 and webencodings are BSD-licensed and live under `web/extensions/`.
- Scour is Apache License 2.0 and lives under `web/extensions/scour/`.
