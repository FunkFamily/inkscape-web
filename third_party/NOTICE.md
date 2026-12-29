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

## Inkscape palettes and symbols

Taken from the installed Inkscape data files that match the desktop editor:

- `web/share/palettes/*.gpl` — stock palettes shipped with Inkscape, including the default palette
- `web/share/symbols/*.svg` — stock symbol sets shipped with Inkscape

These files keep Inkscape's copyright and stay under the GPL. The Aiga symbol
signs in that set are public domain, as marked in the SVG file.

`web/share/en-words.txt` is a lowercase English word list used by Check Spelling.
