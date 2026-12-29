# Inkscape parity tracker

This list is generated from current Inkscape source, not from memory.

- Inkscape commit: `4c39eccb3adaa568a8b535c4a522058c57405a65` (`1.5.0-dev`)
- Desktop comparison baseline for Select, Node, snapping, guides, and grids: `Inkscape 1.5-dev (5ebced1, 2026-11-26)`. Checks against 1.2.2, 1.4.2, or 1.4.4 do not count.
- Tools: `src/ui/tools/tool-data.cpp`
- Dialogs: `src/ui/dialog/dialog-data.cpp`
- Actions: `add_action` / `add_action_with_parameter` in `src/actions/*.cpp`. Current Inkscape uses Gio actions. Older verbs were converted to these actions (`src/actions/README`).
- Menus: `share/ui/menus.ui`
- Shortcuts: `share/keys/inkscape.xml`
- Built-in export formats: output blocks in `src/extension/internal/`
- Extension export formats: `<output>` entries in `share/extensions/**/*.inx`, including the XAML submodule

Status values:

- `not started` — not in the web app yet
- `simplified` — a stand-in exists, but it is not one-for-one Inkscape
- `parity` — matches desktop Inkscape. A path-effect row is in this state only when the tests say so.

## Current counts

These counts are for this tools-and-dialogs build, started from the combined GPU canvas and window layout in PR #10. A row counts as a match only when its status is `parity`. Simplified stand-ins do not match desktop Inkscape.

| Area | Total | Match desktop Inkscape | Do not match | Of the misses: simplified | Of the misses: not started |
|---|---:|---:|---:|---:|---:|
| Tools | 26 | 0 | 26 | 26 | 0 |
| Dialogs | 29 | 0 | 29 | 29 | 0 |
| Menu items | 226 | 0 | 226 | 50 | 176 |
| Actions | 349 | 0 | 349 | 32 | 317 |
| Shortcuts | 280 | 0 | 280 | 51 | 229 |
| Export formats | 33 | 0 | 33 | 3 | 30 |

Honest notes:

- All 26 Inkscape tools are on the toolbox and do useful work. None of them match desktop Inkscape one-for-one. Polygon is part of the Star tool, as in Inkscape.
- All 29 dialogs open with working controls. They are simplified browser dialogs, not the GTK dialogs. Trace Bitmap and Extension Gallery open, but tracing and Python extensions still do not run.
- Snapping, guides, and grids were rechecked against Inkscape 1.5-dev (5ebced1, 2026-11-26). They are closer, including intersection snap, grid-guide intersection snap, cubic and arc path snap, rotation-center snap, Shift snap postpone, snap marks, and status text. They are still not the full desktop snap engine.
- Menus, the commands bar, toolbox, rulers, dock, floating panels, colour palette, and status bar copy Inkscape's layout. They are not the GTK window.
- SVG save and browser PNG export exist. They are not identity Cairo/Inkscape export. PDF and the other formats are not in this editor.

Austin named these dialogs as required: Fill & Stroke, Objects/Layers, Align & Distribute, Transform, Text & Font, XML Editor, Path Effects/LPEs, Filters, Export, Document Properties, Swatches, Symbols, Preferences. They are included below under the names Inkscape itself uses.

## Tools

| Tool | Source enum | Status | Notes |
|---|---|---|---|
| Select | `TOOLS_SELECT` | simplified | Rechecked against Inkscape 1.5-dev (5ebced1, 2026-11-26). The Select toolbar now has stroke, corners, gradient, and pattern toggles, units, lock, and context controls that disable with no selection. Ctrl scale uses the smaller factor, Alt-drag moves by grid increments, and Shift-skew uses the opposite side. Moving an object writes `gradientTransform` or `patternTransform` when those toggles are on. A shared pattern or gradient is cloned through an href, matching the 1.5-dev translate result. Still not the GTK toolbar. |
| Node | `TOOLS_NODES` | simplified | Rechecked against Inkscape 1.5-dev (5ebced1, 2026-11-26). Handle drags now move the matching Bézier control, smooth/symmetric handles keep the opposite handle, and more than one selected path can be edited. Alt-drag sculpting applies the desktop local affine approximation to node handles. Alt-drag keeps handle length, and Ctrl-drag snaps the handle to 15 degree steps. Join now averages two end nodes, Join segment adds a line and keeps both ends, and the toolbar can hide Bézier handles. Still not the desktop Node GUI. |
| Booleans | `TOOLS_BOOLEANS` | simplified | Interactive Boolean tool runs union on a second click. Not the full Inkscape Boolean tool. |
| Marker | `TOOLS_MARKER` | simplified | Clicking a shape can attach a simple arrow marker. Not Inkscape marker editing. |
| Rect | `TOOLS_SHAPES_RECT` | simplified | Drag to draw a rectangle. Not Inkscape parity. |
| Arc | `TOOLS_SHAPES_ARC` | simplified | Drag to draw an ellipse. Arc and segment handles are not the Inkscape ones. |
| Star | `TOOLS_SHAPES_STAR` | simplified | Drag to draw a star or polygon. On-canvas star handles are missing. |
| 3DBox | `TOOLS_SHAPES_3DBOX` | simplified | Drag to draw a simple 3D box group. Not Inkscape's perspective box. |
| Spiral | `TOOLS_SHAPES_SPIRAL` | simplified | Drag to draw a spiral path. Not sodipodi spiral editing. |
| Pencil | `TOOLS_FREEHAND_PENCIL` | simplified | Freehand drag with smoothing. Not Inkscape pencil modes. |
| Pen | `TOOLS_FREEHAND_PEN` | simplified | Click and drag Bézier pen. Not every Inkscape pen mode. |
| Calligraphic | `TOOLS_CALLIGRAPHIC` | simplified | Drag to draw a width-and-angle stroke. Not Inkscape calligraphy. |
| Text | `TOOLS_TEXT` | simplified | Click, type, and place text. Flowed text and on-canvas editing are missing. |
| Gradient | `TOOLS_GRADIENT` | simplified | Drag to put a linear gradient on the selection. Not full gradient editing. |
| Mesh | `TOOLS_MESH` | simplified | Uses the gradient drag as a stand-in. SVG mesh editing is missing. |
| Zoom | `TOOLS_ZOOM` | simplified | Zoom tool can click or drag a box. Not every Inkscape zoom gesture. |
| Measure | `TOOLS_MEASURE` | simplified | Drag to measure a length in pixels. |
| Dropper | `TOOLS_DROPPER` | simplified | Click picks fill. Shift-click picks stroke. Area averaging is missing. |
| Tweak | `TOOLS_TWEAK` | simplified | Drag pushes the selection. Not Inkscape tweak modes. |
| Spray | `TOOLS_SPRAY` | simplified | Drag sprays copies of the selection. |
| Connector | `TOOLS_CONNECTOR` | simplified | Drag draws a simple elbow connector. Not Inkscape connector routing. |
| PaintBucket | `TOOLS_PAINTBUCKET` | simplified | Click fills the clicked object. Flood fill of empty regions is missing. |
| Eraser | `TOOLS_ERASER` | simplified | Drag deletes objects under the pointer. Path cutting erase is missing. |
| LPETool | `TOOLS_LPETOOL` | simplified | Click selects a path for Path Effects. On-canvas LPE handles are missing. |
| Pages | `TOOLS_PAGES` | simplified | Drag adds another page rectangle. Not full Inkscape page management. |
| Picker | `TOOLS_PICKER` | simplified | Click picks objects, similar to a simplified selector. |

Tool count: 26.

## Dialogs

| Key | Inkscape label | Category | Status | Notes |
|---|---|---|---|---|
| `FillStroke` | Fill and Stroke | Basic | simplified | Fill, stroke paint, and stroke style tabs change the selection. Not the GTK dialog. |
| `Objects` | Layers and Objects | Basic | simplified | Layers and objects tree with hide, lock, rename, add, duplicate, and delete. Not the GTK tree. |
| `AlignDistribute` | Align and Distribute | Basic | simplified | Align and distribute buttons move the selection. Not every Inkscape align option. |
| `Transform` | Transform | Basic | simplified | Move, Scale, Rotate, Skew, and Matrix tabs apply to the selection. Desktop checks showed move, scale, and 90° rotate bounding boxes matching Inkscape. Not marked parity: skew, matrix, and the full GTK dialog were not shown to match. |
| `ObjectProperties` | Object Properties | Basic | simplified | Label, hide, and lock can be set. Interactivity fields are missing. |
| `Export` | Export | Basic | simplified | Export dialog can save SVG or PNG. Batch export and other formats are missing. |
| `Swatches` | Swatches | Basic | simplified | Swatch grid sets fill or stroke. Not Inkscape swatch palettes. |
| `Text` | Text and Font | Typography | simplified | Font, size, and text content can be applied. Full typography controls are missing. |
| `LegacyText` | Legacy Text and Font | Typography | simplified | Can apply text content. Not the legacy GTK dialog. |
| `FontCollections` | Font Collections | Typography | simplified | Lists the generic browser font families. |
| `Spellcheck` | Check Spelling | Typography | simplified | Checks selected text with a simple pass. Not libspelling. |
| `Find` | Find/Replace | Typography | simplified | Find and replace work on text and ids. |
| `SVGFonts` | SVG Font Editor | Typography | simplified | Can store a selected path as a glyph in defs. |
| `LivePathEffect` | Path Effects | EffectsActions | simplified | The dialog can add and edit live effects, but it does not match desktop Inkscape. On-canvas effect handles are missing. |
| `Trace` | Trace Bitmap | EffectsActions | simplified | Dialog opens. Bitmap tracing is not implemented. |
| `FilterGallery` | Filter Gallery | EffectsActions | simplified | Lists blur and drop shadow. |
| `FilterEffects` | Filter Editor | EffectsActions | simplified | Can apply blur or drop shadow SVG filters. Not the full filter editor. |
| `ExtensionsGallery` | Extension Gallery | EffectsActions | simplified | Dialog opens. Python extensions do not run. |
| `CloneTiler` | Tiled Clones | EffectsActions | simplified | Creates a simple grid of duplicates. Not full tiled clones. |
| `Symbols` | Symbols | Assets | simplified | Can store the selection and stamp copies. |
| `DocumentResources` | Document Resources | Assets | simplified | Shows document defs. |
| `Selectors` | Selectors and CSS | Advanced | simplified | Can apply a simple fill selector. |
| `XMLEditor` | XML Editor | Advanced | simplified | Shows and can apply the SVG source. |
| `UndoHistory` | Undo History | Advanced | simplified | Shows undo and redo counts. |
| `IconPreview` | Icon Preview | Advanced | simplified | Shows a small preview of the drawing. |
| `DocumentProperties` | Document Properties | Settings | simplified | Page size, units, grid, and guides can be changed. |
| `Preferences` | Preferences | Settings | simplified | Snapping preference can be saved. |
| `DebugWindow` | Debugger | Diagnostics | simplified | Shows selection, zoom, and object count. |
| `Prototype` | Prototype | Other | simplified | Debug-only panel shows the current selection. |

Dialog count: 29. `Spellcheck` is compiled only when libspelling is enabled. `Prototype` is a debug-only dialog.

## Path effects

Live path effects from current Inkscape `src/live_effects/effect.cpp`. A row is `parity` only when `tests/lpe/parity.mjs` finds that desktop Inkscape actually changed the path, and the web result stays within 1 px, on at least three normal settings.

Baseline for these checks: desktop Inkscape 1.5-dev (`5ebced1`, 2026-11-26). The tests require that exact version string. This is the same 1.5 build used by the shared harness on PR #14. The project's studied source commit is `4c39eccb3adaa568a8b535c4a522058c57405a65`. That exact source build was not available to run. Ubuntu Inkscape 1.2.2 is not used and is not counted.

| Path effects | Total | Match desktop Inkscape | Do not match | Of the misses: simplified | Of the misses: not started |
|---|---:|---:|---:|---:|---:|
| Effects | 57 | 17 | 40 | 15 | 25 |

| Effect | SVG key | Group | Status | Notes |
|---|---|---|---|---|
| Bend | `bend_path` | Distort | simplified | Some bend cases match, but not every normal setting within 1 px of desktop Inkscape. |
| Gears | `gears` | Convert | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Pattern Along Path | `skeletal` | Distort | simplified | A single pattern can match, but repeated copies do not stay within 1 px of desktop Inkscape. |
| Stitch Sub-Paths | `curvestitching` | Generate | parity | Three stitch settings match desktop Inkscape within 1 px. |
| VonKoch | `vonkoch` | Generate | parity | Three VonKoch settings match desktop Inkscape within 1 px. |
| Knot | `knot` | EditTools | simplified | Crossing gaps do not stay within 1 px of desktop Inkscape on every case. One crossing left the path unchanged. |
| Construct grid | `construct_grid` | Convert | parity | Three grid sizes match desktop Inkscape within 1 px. |
| Spiro spline | `spiro` | Convert | simplified | Uses a smooth stand-in. Desktop Inkscape 1.5 left these corner paths unchanged, so this is not a match. |
| Envelope Deformation | `envelope` | Distort | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Interpolate Sub-Paths | `interpolate` | Generate | parity | Three blend settings match desktop Inkscape within 1 px. |
| Hatches (rough) | `rough_hatches` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Sketch | `sketch` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Ruler | `ruler` | Convert | parity | Three ruler settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Power stroke | `powerstroke` | EditTools | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Clone original | `clone_original` | Generate | parity | Three linked source paths match desktop Inkscape within 1 px. |
| Simplify | `simplify` | EditTools | simplified | Simplify does not match desktop Inkscape. |
| Lattice Deformation | `lattice2` | Distort | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Perspective/Envelope | `perspective-envelope` | Distort | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Interpolate points | `interpolate_points` | Convert | parity | Three Catmull-Rom settings match desktop Inkscape 1.5-dev (`5ebced1`, 2026-11-26) within 1 px, and desktop changed the path. |
| Transform by 2 points | `transform_2pts` | Distort | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Show handles | `show_handles` | Convert | simplified | Handle drawing is close, but not within 1 px of desktop Inkscape on every case. |
| Roughen | `roughen` | Distort | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| BSpline | `bspline` | Convert | simplified | On the polyline cases, desktop Inkscape 1.5 left the drawn path unchanged. A curved path does not stay within 1 px. |
| Join type | `join_type` | Convert | simplified | Stroke outline is close, but not within 1 px of desktop Inkscape on every join type. |
| Taper stroke | `taper_stroke` | EditTools | simplified | Taper outline does not stay within 1 px of desktop Inkscape. |
| Mirror symmetry | `mirror_symmetry` | Generate | parity | Three mirror settings match desktop Inkscape within 1 px. |
| Rotate copies | `copy_rotate` | Generate | parity | Three rotate-copy settings match desktop Inkscape within 1 px. |
| Attach path | `attach_path` | Convert | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Fill between many | `fill_between_many` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Ellipse by 5 points | `ellipse_5pts` | Convert | simplified | Ellipse fit is several pixels away from desktop Inkscape. |
| Bounding Box | `bounding_box` | Convert | simplified | Implemented from source. Desktop Inkscape 1.5 did not change the path in these tests. |
| Measure Segments | `measure_segments` | Convert | simplified | Listed in the dialog. Measurement labels are not drawn yet. |
| Corners | `fillet_chamfer` | EditTools | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Power clip | `powerclip` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Power mask | `powermask` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Ellipse from points | `pts2ellipse` | Convert | simplified | Three- and four-point circles match. Five-point auto ellipse does not stay within 1 px. |
| Offset | `offset` | EditTools | parity | Four offset settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Dashed Stroke | `dashed_stroke` | Convert | simplified | Desktop Inkscape 1.5 raised an error and left the path unchanged, so this is not a match. |
| Boolean operation | `bool_op` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Slice | `slice` | Generate | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Tiling | `tiling` | Generate | parity | Three tiled shapes match desktop Inkscape within 1 px. |
| Angle bisector | `angle_bisector` | experimental | parity | Three angle-bisector settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Circle | `circle_with_radius` | experimental | parity | Three circle-from-radius settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Circle by 3 points | `circle_3pts` | experimental | parity | Three three-point circles match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Extrude | `extrude` | experimental | simplified | Default extrude matches. Other directions do not stay within 1 px. |
| Line Segment | `line_segment` | experimental | parity | Three open line-segment settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Parallel | `parallel` | experimental | parity | Three parallel settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Perpendicular bisector | `perp_bisector` | experimental | parity | Three perpendicular-bisector settings match desktop Inkscape 1.5 within 1 px, and desktop changed the path. |
| Tangent to curve | `tangent_to_curve` | experimental | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| Fill between strokes | `fill_between_strokes` | experimental | not started | Listed from current Inkscape source. The live effect math is not in this build yet. |
| doEffect stack test | `doeffectstacktest` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |
| Dynamic stroke | `dynastroke` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |
| Lattice Deformation Legacy | `lattice` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |
| Path length | `path_length` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |
| Recursive skeleton | `recursive_skeleton` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |
| Text label | `text_label` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |
| Embroidery stitch | `embrodery_stitch` | hidden | not started | Hidden test effect in current Inkscape source. Not shown unless test effects are enabled. |

Path effect count: 57. Hidden test effects are included so the list matches the source file. They are not offered in the default Add list.


## Menus

Top-level menus in `share/ui/menus.ui`: File, Edit, View, Layer, Object, Path, Text, Filters, Extensions, Help.

| Menu path | Item | Action | Status |
|---|---|---|---|
| File | New | `app.document-new` | simplified | File menu and New button start a blank drawing. Not Inkscape's New. |
| File | New from Template... | `app.document-dialog-templates` | not started |
| File | Open... | `app.document-open` | simplified | Opens an SVG file. Not Inkscape's Open dialog. |
| File | Save | `win.document-save` | simplified | Downloads SVG. Not Inkscape's Save. |
| File | Save As... | `win.document-save-as` | not started |
| File | Save a Copy... | `win.document-save-copy` | not started |
| File | Save Template... | `win.document-save-template` | not started |
| File | Revert | `win.document-revert` | not started |
| File | Import... | `win.document-import` | not started |
| File | Import Web Image... | `app.org.inkscape.import-web-image` | not started |
| File | Export... | `win.dialog-open` | simplified | Opens Export for SVG or PNG. |
| File | Print... | `win.document-print` | not started |
| File | Clean Up Document | `win.document-cleanup` | not started |
| File | Document Resources | `win.dialog-open` | not started |
| File | Document Properties... | `win.dialog-open` | simplified | Opens Document Properties with page size, grid, and guides. |
| File | Close Document | `win.document-close` | not started |
| File | Close All Documents | `app.document-close-all` | not started |
| File | Close Window | `window.close` | not started |
| File | Quit Inkscape | `app.quit` | not started |
| Edit | Undo | `doc.undo` | simplified | Undo works. Not Inkscape's full undo stack UI. |
| Edit | Redo | `doc.redo` | simplified | Redo works. |
| Edit | Undo History... | `win.dialog-open` | not started |
| Edit | Cut | `app.cut` | simplified | Ctrl+X cuts the selection. Clipboard is simplified. |
| Edit | Copy | `app.copy` | simplified | Ctrl+C copies. Not the full Inkscape clipboard. |
| Edit | Paste | `win.paste` | simplified | Ctrl+V pastes a duplicate. Not Inkscape paste. |
| Edit / Paste Options | Paste in Place | `win.paste-in-place` | not started |
| Edit / Paste Options | Paste on Page | `win.paste-on-page` | not started |
| Edit / Paste Options | Paste Style | `app.paste-style` | not started |
| Edit / Paste Options | Paste Size Onto Selection | `app.paste-size` | not started |
| Edit / Paste Options | Paste Width Onto Selection | `app.paste-width` | not started |
| Edit / Paste Options | Paste Height Onto Selection | `app.paste-height` | not started |
| Edit / Paste Options | Paste Size Onto Selection Separately | `app.paste-size-separately` | not started |
| Edit / Paste Options | Paste Width Onto Selection Separately | `app.paste-width-separately` | not started |
| Edit / Paste Options | Paste Height Onto Selection Separately | `app.paste-height-separately` | not started |
| Edit | Find/Replace... | `win.dialog-open` | simplified | Opens the simplified Find/Replace dialog. |
| Edit | Duplicate | `app.duplicate` | simplified | Ctrl+D and Edit → Duplicate. |
| Edit / Clone | Create Clone | `app.clone` | not started |
| Edit / Clone | Create Tiled Clones... | `win.dialog-open` | not started |
| Edit / Clone | Unlink Clone | `app.clone-unlink` | not started |
| Edit / Clone | Unlink Clones recursively | `app.clone-unlink-recursively` | not started |
| Edit / Clone | Relink to Copied | `app.clone-link` | not started |
| Edit / Clone | Select Original | `app.select-original` | not started |
| Edit / Clone | Clone original path (LPE) | `app.clone-link-lpe` | not started |
| Edit | Make a Bitmap Copy | `app.selection-make-bitmap-copy` | not started |
| Edit | Delete | `app.delete` | simplified | Deletes the selection. |
| Edit | Select All | `win.select-all` | simplified | Ctrl+A selects objects in the current layer. |
| Edit | Select All in All Layers | `win.select-all-layers` | not started |
| Edit / Select Same | Fill and Stroke | `win.select-same-fill-and-stroke` | not started |
| Edit / Select Same | Fill Color | `win.select-same-fill` | not started |
| Edit / Select Same | Stroke Color | `win.select-same-stroke-color` | not started |
| Edit / Select Same | Stroke Style | `win.select-same-stroke-style` | not started |
| Edit / Select Same | Object Type | `win.select-same-object-type` | not started |
| Edit / Select Same | Text Font Family | `app.text-select-by-font` | not started |
| Edit | Invert Selection | `win.select-invert` | not started |
| Edit | Invert Selection in All Layers | `win.select-invert-all` | not started |
| Edit | Deselect | `win.select-none` | not started |
| Edit | Resize Page to Selection | `app.page-fit-to-selection` | not started |
| Edit | Create Guides Around the Current Page | `doc.create-guides-around-page` | not started |
| Edit | Lock All Guides | `doc.lock-all-guides` | not started |
| Edit | Delete All Guides | `doc.delete-all-guides` | not started |
| Edit | XML Editor... | `win.dialog-open` | simplified | Opens the XML Editor with the SVG source. |
| Edit | Preferences | `win.dialog-open` | simplified | Opens Preferences for snapping. |
| View / Zoom | Zoom in | `win.canvas-zoom-in` | simplified | View menu and + button zoom in. |
| View / Zoom | Zoom out | `win.canvas-zoom-out` | simplified | View menu and − button zoom out. |
| View / Zoom | Zoom to 1:1 | `win.canvas-zoom-1-1` | not started |
| View / Zoom | Zoom to 1:2 | `win.canvas-zoom-1-2` | not started |
| View / Zoom | Zoom to 2:1 | `win.canvas-zoom-2-1` | not started |
| View / Zoom | Zoom Selection | `win.canvas-zoom-selection` | not started |
| View / Zoom | Zoom Drawing | `win.canvas-zoom-drawing` | not started |
| View / Zoom | Zoom Page | `win.canvas-zoom-page` | simplified | Fit button and Zoom to Fit stand in for fitting the page. |
| View / Zoom | Zoom Page Width | `win.canvas-zoom-page-width` | not started |
| View / Zoom | Center Page | `win.canvas-zoom-center-page` | not started |
| View / Zoom | Save Current View | `win.canvas-transform-save` | not started |
| View / Zoom | Toggle Last Saved View | `win.canvas-transform-toggle` | not started |
| View / Zoom | Zoom Previous | `win.canvas-zoom-prev` | not started |
| View / Zoom | Zoom Next | `win.canvas-zoom-next` | not started |
| View / Orientation | Rotate Clockwise | `win.canvas-rotate-cw` | not started |
| View / Orientation | Rotate Counter-Clockwise | `win.canvas-rotate-ccw` | not started |
| View / Orientation | Reset Rotation | `win.canvas-rotate-reset` | not started |
| View / Orientation | Lock Rotation | `win.canvas-rotate-lock` | not started |
| View / Orientation | Flip Horizontally | `win.canvas-flip-horizontal` | not started |
| View / Orientation | Flip Vertically | `win.canvas-flip-vertical` | not started |
| View / Orientation | Reset Flipping | `win.canvas-flip-reset` | not started |
| View / Display Mode | Normal | `win.canvas-display-mode` | not started |
| View / Display Mode | Outline | `win.canvas-display-mode` | not started |
| View / Display Mode | Outline Overlay | `win.canvas-display-mode` | not started |
| View / Display Mode | Enhance Thin Lines | `win.canvas-display-mode` | not started |
| View / Display Mode | No Filters | `win.canvas-display-mode` | not started |
| View / Display Mode | Cycle | `win.canvas-display-mode-cycle` | not started |
| View / Display Mode | Toggle | `win.canvas-display-mode-toggle` | not started |
| View / Split Mode | None | `win.canvas-split-mode` | not started |
| View / Split Mode | Split | `win.canvas-split-mode` | not started |
| View / Split Mode | X-Ray | `win.canvas-split-mode` | not started |
| View | Gray Scale | `win.canvas-color-mode` | not started |
| View | Color Management | `win.canvas-color-manage` | not started |
| View | Page Grid | `doc.show-grids` | simplified | View → Page Grid and # toggle the grid. |
| View | Guides | `doc.show-all-guides` | simplified | View → Guides and the guide shortcut toggle guides. |
| View / Show/Hide | Commands Bar | `win.canvas-commands-bar` | not started |
| View / Show/Hide | Snap Controls Bar | `win.canvas-snap-controls-bar` | not started |
| View / Show/Hide | Tool Controls Bar | `win.canvas-tool-control-bar` | not started |
| View / Show/Hide | Toolbox | `win.canvas-toolbox` | not started |
| View / Show/Hide | Rulers | `win.canvas-rulers` | not started |
| View / Show/Hide | Scrollbars | `win.canvas-scroll-bars` | not started |
| View / Show/Hide | Palette | `win.canvas-palette` | not started |
| View / Show/Hide | Statusbar | `win.canvas-statusbar` | not started |
| View | Show/Hide Dialogs | `win.dialog-toggle` | simplified | F12 and View → Show/Hide Dialogs hide or show dialogs. |
| View | Command Palette | `win.canvas-command-palette` | not started |
| View | Swatches... | `win.dialog-open` | simplified | Opens the Swatches dialog. |
| View | Previous Window | `win.window-previous` | not started |
| View | Next Window | `win.window-next` | not started |
| View | Icon Preview | `win.dialog-open` | not started |
| View | Duplicate Window | `win.window-new` | not started |
| View | Fullscreen | `win.view-fullscreen` | not started |
| View | Wide Screen | `win.canvas-interface-mode` | not started |
| Layer | Layers and Objects... | `win.dialog-open` | simplified | Opens the simplified Layers and Objects dialog. |
| Layer | Add Layer... | `win.layer-new` | simplified | Layer menu Add Layer adds a layer. Not Inkscape's Add Layer dialog. |
| Layer | Rename Layer... | `win.layer-rename` | not started |
| Layer | Show/Hide Current Layer | `win.layer-hide-toggle` | not started |
| Layer | Lock/Unlock Current Layer | `win.layer-lock-toggle` | not started |
| Layer | Switch to Layer Above | `win.layer-previous` | not started |
| Layer | Switch to Layer Below | `win.layer-next` | not started |
| Layer | Move Selection to Layer Above | `win.selection-move-to-layer-above` | not started |
| Layer | Move Selection to Layer Below | `win.selection-move-to-layer-below` | not started |
| Layer | Move Selection to Layer... | `win.selection-move-to-layer` | not started |
| Layer | Layer to Top | `win.layer-top` | not started |
| Layer | Raise Layer | `win.layer-raise` | not started |
| Layer | Lower Layer | `win.layer-lower` | not started |
| Layer | Layer to Bottom | `win.layer-bottom` | not started |
| Layer | Duplicate Current Layer | `win.layer-duplicate` | not started |
| Layer | Delete Current Layer | `win.layer-delete` | not started |
| Object | Layers and Objects... | `win.dialog-open` | simplified | Opens the simplified Layers and Objects dialog. |
| Object | Fill and Stroke... | `win.dialog-open` | simplified | Opens the simplified Fill and Stroke dialog. |
| Object | Object Properties... | `win.dialog-open` | simplified | Opens Object Properties. |
| Object | Symbols... | `win.dialog-open` | simplified | Opens Symbols. |
| Object | Selectors and CSS... | `win.dialog-open` | not started |
| Object | Group | `app.selection-group` | simplified | Ctrl+G groups the selection. |
| Object | Ungroup | `app.selection-ungroup` | simplified | Ctrl+Shift+G ungroups. |
| Object | Pop Selected Objects out of Group | `app.selection-ungroup-pop` | not started |
| Object / Clip | Set Clip | `app.object-set-clip` | not started |
| Object / Clip | Set Inverse Clip (LPE) | `app.object-set-inverse-clip` | not started |
| Object / Clip | Release Clip | `app.object-release-clip` | not started |
| Object / Clip | Set Clip Group | `app.object-set-clip-group` | not started |
| Object / Mask | Set Mask | `app.object-set-mask` | not started |
| Object / Mask | Set Inverse Mask (LPE) | `app.object-set-inverse-mask` | not started |
| Object / Mask | Release Mask | `app.object-release-mask` | not started |
| Object / Pattern | Objects to Pattern | `app.object-to-pattern` | not started |
| Object / Pattern | Pattern to Objects | `app.pattern-to-object` | not started |
| Object | Objects to Marker | `app.object-to-marker` | not started |
| Object | Objects to Guides | `app.object-to-guides` | not started |
| Object | Raise to Top | `app.selection-top` | simplified | To front / Raise to Front. |
| Object | Raise | `app.selection-raise` | simplified | Raise button and Object menu. |
| Object | Lower | `app.selection-lower` | simplified | Lower button and Object menu. |
| Object | Lower to Bottom | `app.selection-bottom` | simplified | To back / Lower to Back. |
| Object | Rotate 90° CW | `app.object-rotate-90-cw` | not started |
| Object | Rotate 90° CCW | `app.object-rotate-90-ccw` | not started |
| Object | Flip Horizontal | `app.object-flip-horizontal` | not started |
| Object | Flip Vertical | `app.object-flip-vertical` | not started |
| Object | Unhide All | `app.unhide-all` | not started |
| Object | Unlock All | `app.unlock-all` | not started |
| Object | Transform... | `win.dialog-open` | simplified | Opens Transform with Move, Scale, Rotate, and Skew. |
| Object | Align and Distribute... | `win.dialog-open` | simplified | Opens Align and Distribute with working buttons. |
| Path | Object to Path | `app.object-to-path` | simplified | To path / Convert to Path. |
| Path | Stroke to Path | `app.object-stroke-to-path` | not started |
| Path | Trace Bitmap... | `win.dialog-open` | not started |
| Path | Union | `app.path-union` | simplified | Union uses Inkscape livarot booleans, with a simplified UI. |
| Path | Difference | `app.path-difference` | simplified | Difference uses Inkscape livarot booleans, with a simplified UI. |
| Path | Intersection | `app.path-intersection` | simplified | Intersection uses Inkscape livarot booleans, with a simplified UI. |
| Path | Exclusion | `app.path-exclusion` | simplified | Path → Exclusion uses livarot. |
| Path | Division | `app.path-division` | simplified | Path → Division uses livarot slice. |
| Path | Cut Path | `app.path-cut` | simplified | Path → Cut Path uses livarot cut. |
| Path | Combine | `app.path-combine` | simplified | Combine joins selected paths. |
| Path | Break Apart | `app.path-break-apart` | simplified | Break Apart splits subpaths. |
| Path | Split Path | `app.path-split` | not started |
| Path | Fracture | `app.path-fracture` | not started |
| Path | Flatten | `app.path-flatten` | not started |
| Path | Inset | `app.path-inset` | not started |
| Path | Outset | `app.path-offset` | not started |
| Path | Dynamic Offset | `win.path-offset-dynamic` | not started |
| Path | Linked Offset | `win.path-offset-linked` | not started |
| Path | Fill between paths | `app.path-fill-between-paths` | not started |
| Path | Simplify | `app.path-simplify` | not started |
| Path | Reverse | `win.path-reverse` | not started |
| Path | Path Effects... | `win.dialog-open` | simplified | Opens Path Effects. |
| Path | Paste Path Effect | `app.paste-path-effect` | not started |
| Path | Remove Path Effect | `app.remove-path-effect` | not started |
| Text | Text and Font... | `win.dialog-open` | simplified | Opens Text and Font. |
| Text | SVG Font Editor... | `win.dialog-open` | not started |
| Text | Put on Path | `app.text-put-on-path` | not started |
| Text | Remove from Path | `app.text-remove-from-path` | not started |
| Text | Flow into Frame | `app.text-flow-into-frame` | not started |
| Text | Set Subtraction Frames | `app.text-flow-subtract-frame` | not started |
| Text | Unflow | `app.text-unflow` | not started |
| Text | Unflow and Keep Shape | `app.text-unflow-and-keep-shape` | not started |
| Text | Convert to Text | `app.text-convert-to-regular` | not started |
| Text | Remove Manual Kerns | `app.text-unkern` | not started |
| Text | Text to Glyphs | `app.text-convert-to-glyphs` | not started |
| Text | Check Spelling... | `win.dialog-open` | not started |
| Filters | Filter Gallery... | `win.dialog-open` | not started |
| Filters | Filter Editor... | `win.dialog-open` | simplified | Opens Filter Editor. |
| Filters | Remove Filters | `app.edit-remove-filter` | not started |
| Extensions | Previous Extension | `app.last-effect` | not started |
| Extensions | Previous Extension Settings... | `app.last-effect-pref` | not started |
| Extensions | Extension Gallery... | `win.dialog-open` | not started |
| Extensions | Manage Extensions... | `app.org.inkscape.extension.manager` | not started |
| Help | Inkscape Manual | `win.help-url-manual` | not started |
| Help / Tutorials | Beginners' Guide | `win.help-url-beginners-guide` | not started |
| Help / Tutorials | Inkscape: Basic | `app.tutorial-basic` | not started |
| Help / Tutorials | Inkscape: Shapes | `app.tutorial-shapes` | not started |
| Help / Tutorials | Inkscape: Advanced | `app.tutorial-advanced` | not started |
| Help / Tutorials | Inkscape: Tracing | `app.tutorial-tracing` | not started |
| Help / Tutorials | Inkscape: Tracing Pixel Art | `app.tutorial-tracing-pixelart` | not started |
| Help / Tutorials | Inkscape: Calligraphy | `app.tutorial-calligraphy` | not started |
| Help / Tutorials | Inkscape: Interpolate | `app.tutorial-interpolate` | not started |
| Help / Tutorials | Elements of Design | `app.tutorial-design` | not started |
| Help / Tutorials | Tips and Tricks | `app.tutorial-tips` | not started |
| Help / Learn more | Keys and Mouse Reference | `win.help-url-keys` | not started |
| Help / Learn more | Command Line Options | `win.help-url-man` | not started |
| Help / Learn more | Extension Development Guide | `win.help-url-inkex` | not started |
| Help / Learn more | SVG 1.1 Specification | `win.help-url-svg11-spec` | not started |
| Help / Learn more | SVG 2 Specification | `win.help-url-svg2-spec` | not started |
| Help / Learn more | FAQ | `win.help-url-faq` | not started |
| Help / Learn more | Ask Us a Question | `win.help-url-ask-question` | not started |
| Help / Learn more | Report a Bug | `win.help-url-report-bug` | not started |
| Help | New in This Version | `win.help-url-release-notes` | not started |
| Help | Donate | `win.help-url-donate` | not started |
| Help | About Inkscape | `app.about` | simplified | Help → About Inkscape Web shows a short status line, not Inkscape's About dialog. |

Menu item count: 226.

## Actions

These are the current Gio action names. Labels come from the action data tables when present.

| Action | Label | Default shortcuts | Status |
|---|---|---|---|
| `about` | About Inkscape |  | simplified | Help menu shows a short status line. |
| `action-list` | List Actions |  | not started |
| `active-document-file-name` | Active Document File Name |  | not started |
| `active-window-end` | Active Window: End Call |  | not started |
| `active-window-start` | Active Window: Start Call |  | not started |
| `add-strokes-to-paths` |  |  | not started |
| `all-clones-to-objects` |  |  | not started |
| `all-objects-to-paths` |  |  | not started |
| `canvas-command-palette` | Command Palette | question | not started |
| `canvas-display-mode-cycle` | Display Mode: Cycle | <primary>5, <primary>KP_5 | not started |
| `canvas-display-mode-toggle` | Display Mode: Toggle |  | not started |
| `canvas-flip-horizontal` | Flip Horizontal |  | not started |
| `canvas-flip-reset` | Reset Flipping |  | not started |
| `canvas-flip-vertical` | Flip Vertical |  | not started |
| `canvas-rotate-absolute-degrees` | Rotate Absolute (Degrees) |  | not started |
| `canvas-rotate-absolute-radians` | Rotate Absolute (Radians) |  | not started |
| `canvas-rotate-ccw` | Rotate Counter-CW |  | not started |
| `canvas-rotate-cw` | Rotate Clockwise |  | not started |
| `canvas-rotate-relative-degrees` | Rotate Relative (Degrees) |  | not started |
| `canvas-rotate-relative-radians` | Rotate Relative (Radians) |  | not started |
| `canvas-rotate-reset` | Reset Rotation |  | not started |
| `canvas-transform-save` | Save Current View | <alt>7, <alt>KP_7 | not started |
| `canvas-transform-toggle` | Toggle Last Saved View | 7, KP_7 | not started |
| `canvas-zoom-1-1` | Zoom 1:1 | 1, KP_1 | not started |
| `canvas-zoom-1-2` | Zoom 1:2 | 2, KP_2 | not started |
| `canvas-zoom-2-1` | Zoom 2:1 |  | not started |
| `canvas-zoom-absolute` | Zoom Absolute |  | not started |
| `canvas-zoom-center-page` | Zoom Center Page | <primary>4, <primary>KP_4 | not started |
| `canvas-zoom-drawing` | Zoom Drawing | 4, KP_4 | not started |
| `canvas-zoom-in` | Zoom In | plus, equal, KP_Add | simplified | Zoom-in button, View menu, and + key. |
| `canvas-zoom-next` | Zoom Next | asciitilde, KP_9 | not started |
| `canvas-zoom-out` | Zoom Out | minus, underscore, KP_Subtract | simplified | Zoom-out button, View menu, and − key. |
| `canvas-zoom-page` | Zoom Page | 5, KP_5 | simplified | Fit button stands in for fitting the page. The 5 key is not wired. |
| `canvas-zoom-page-width` | Zoom Page Width | 6, <primary>e, KP_6 | not started |
| `canvas-zoom-prev` | Zoom Prev | grave, KP_8 | not started |
| `canvas-zoom-relative` | Zoom Relative |  | not started |
| `canvas-zoom-selection` | Zoom Selection | 3, KP_3 | not started |
| `chameleon-fill` | Chameleon Fill |  | not started |
| `clip-to-page` |  |  | not started |
| `clone` | Create Clone | <alt>d | not started |
| `clone-link` | Relink to Copied |  | not started |
| `clone-link-lpe` | Clone original path (LPE) |  | not started |
| `clone-unlink` | Unlink Clone | <alt><shift>d | not started |
| `clone-unlink-recursively` | Unlink Clones recursively |  | not started |
| `copy` | Copy | <primary>c, <primary>Insert | simplified | Ctrl+C copies. Not the full Inkscape clipboard. |
| `create-guides-around-page` |  |  | not started |
| `cut` | Cut | <primary>x, <shift>Delete | simplified | Ctrl+X cuts. Not the full Inkscape clipboard. |
| `debug-info` | Debug Info |  | not started |
| `delete` | Delete | Delete, KP_Delete, BackSpace | simplified | Delete and Backspace remove the selection. |
| `delete-all-guides` |  |  | not started |
| `delete-selection` | Delete Items |  | not started |
| `dialog-open` |  | <primary><shift>a, <primary><shift>d, <primary><shift>e, <primary><shift>f, <primary>f, <primary>ampersand, <primary><shift>7, <primary><shift>o, <primary><shift>l, <primary><shift>q, <primary><alt>k, <primary><shift>w, <primary><shift>y, <primary><shift>t, <alt><shift>b, <primary><shift>m, <primary><shift>h, <primary><shift>x | simplified | Dialogs open from menus, the icon strip, or shortcuts. The dialogs are simplified, not the GTK dialogs. |
| `dialog-toggle` | Toggle all dialogs | F12 | simplified | F12 hides or shows dialogs. |
| `document-cleanup` | Clean Up Document |  | not started |
| `document-close` | Close | <primary>w | not started |
| `document-close-all` | Close All Documents |  | not started |
| `document-dialog-templates` | New from Template | <primary><alt>n | not started |
| `document-import` | Import | <primary>i | not started |
| `document-new` | New | <primary>n | simplified | New button, File menu, and Ctrl+N. |
| `document-open` | Open File Dialog | <primary>o | simplified | Open button, File menu, and Ctrl+O. |
| `document-print` | Print | <primary>p | not started |
| `document-revert` | Revert |  | not started |
| `document-save` | Save | <primary>s | simplified | Save downloads SVG. Ctrl+S is wired. |
| `document-save-as` | Save As | <primary><shift>s | not started |
| `document-save-copy` | Save a Copy | <primary><shift><alt>s | not started |
| `document-save-template` | Save Template |  | not started |
| `duplicate` | Duplicate | <primary>d | simplified | Ctrl+D duplicates the selection. |
| `duplicate-transform` | Duplicate and Transform | <primary><alt>d | not started |
| `edit-remove-filter` | Remove Filters |  | not started |
| `element-a-open-link` | Open link |  | not started |
| `element-image-crop` | Crop image to clip |  | not started |
| `element-image-edit` | Edit externally |  | not started |
| `export-area` | Enter string for export area, formatted like x0:y0:x1:y1 |  | not started |
| `export-area-drawing` | Enter 1/0 for Yes/No to export drawing area |  | not started |
| `export-area-page` | Enter 1/0 for Yes/No to export page area |  | not started |
| `export-area-snap` | Enter 1/0 for Yes/No to snap the export area |  | not started |
| `export-background` | Enter string for background color, e.g. #ff007f or rgb(255, 0, 128) |  | not started |
| `export-background-opacity` | Enter number for background opacity, either between 0.0 and 1.0, or 1 up to 255 |  | not started |
| `export-do` | Do Export |  | not started |
| `export-dpi` | Enter integer number for export DPI |  | not started |
| `export-filename` | Enter string for the file name |  | not started |
| `export-height` | Enter integer number for height |  | not started |
| `export-id` | Enter string for export ID |  | not started |
| `export-id-only` | Enter 1/0 for Yes/No to export only given ID |  | not started |
| `export-ignore-filters` | Enter 1/0 for Yes/No to export ignoring filters |  | not started |
| `export-latex` | Enter 1/0 for Yes/No to export to PDF and LaTeX |  | not started |
| `export-margin` | Enter integer number for margin |  | not started |
| `export-overwrite` | Enter 1/0 for Yes/No to overwrite exported file |  | not started |
| `export-page` | Enter string for page numbers e.g. '1', '1-3' or '2,4' |  | not started |
| `export-pdf-version` | Enter string for PDF Version, e.g. 2.0 |  | not started |
| `export-plain-svg` | Enter 1/0 for Yes/No to export plain SVG |  | not started |
| `export-png-antialias` | Enter integer for PNG antialiasing level (0 (none) to 3 (best)) |  | not started |
| `export-png-color-mode` | Enter string for PNG Color Mode, one of Gray_1/Gray_2/Gray_4/Gray_8/Gray_16/RGB_8/RGB_16/GrayAlpha_8/GrayAlpha_16/RGBA_8/RGBA_16 |  | not started |
| `export-png-compression` | Enter integer for PNG compression level (0 (none) to 9 (max)) |  | not started |
| `export-png-use-dithering` | Enter 1/0 for Yes/No to use dithering |  | not started |
| `export-ps-level` | Enter integer number 2 or 3 for PS Level |  | not started |
| `export-text-to-path` | Enter 1/0 for Yes/No to convert text to path on export |  | not started |
| `export-type` | Enter string for the file type |  | not started |
| `export-use-hints` | Enter 1/0 for Yes/No to use export hints from document |  | not started |
| `export-width` | Enter integer number for width |  | not started |
| `file-close` | File Close |  | not started |
| `file-new` | Enter file name |  | not started |
| `file-open` | Enter file name |  | not started |
| `file-open-window` | Enter file name |  | not started |
| `file-rebase` | File Contents Replace |  | not started |
| `fit-canvas-to-drawing` |  |  | not started |
| `fit-canvas-to-selection` | Fit Page to Selection |  | not started |
| `help-url-ask-question` | Ask Us a Question |  | not started |
| `help-url-beginners-guide` | Beginners' Guide |  | not started |
| `help-url-donate` | Donate |  | not started |
| `help-url-faq` | FAQ |  | not started |
| `help-url-inkex` | Extension Development Guide |  | not started |
| `help-url-keys` | Keys and Mouse Reference |  | not started |
| `help-url-man` | Command Line Options |  | not started |
| `help-url-manual` | Inkscape Manual |  | not started |
| `help-url-release-notes` | New in This Version |  | not started |
| `help-url-report-bug` | Report a Bug |  | not started |
| `help-url-svg11-spec` | SVG 1.1 Specification |  | not started |
| `help-url-svg2-spec` | SVG 2 Specification |  | not started |
| `inkscape-version` | Inkscape Version | <Shift>v | not started |
| `insert-bounding-boxes` |  |  | not started |
| `insert-hatch-polyfill` |  |  | not started |
| `insert-mesh-polyfill` |  |  | not started |
| `insert-path-data` |  |  | not started |
| `insert-text-fallback` |  |  | not started |
| `last-effect` | Previous Extension | <alt>q | not started |
| `last-effect-pref` | Previous Extension Settings | <shift><alt>q | not started |
| `layer-bottom` | Layer to Bottom | <primary><shift>End, <primary><shift>KP_End | not started |
| `layer-delete` | Delete Current Layer |  | simplified | Layers dialog Delete button. |
| `layer-duplicate` | Duplicate Current Layer |  | not started |
| `layer-from-group` | Layer from Group |  | not started |
| `layer-hide-all` |  |  | not started |
| `layer-hide-toggle` | Show/Hide Current Layer |  | not started |
| `layer-hide-toggle-others` |  |  | not started |
| `layer-lock-all` |  |  | not started |
| `layer-lock-toggle` | Lock/Unlock Current Layer |  | not started |
| `layer-lock-toggle-others` |  |  | not started |
| `layer-lower` | Lower Layer | <primary><shift>Page_Down, <primary><shift>KP_Page_Down | not started |
| `layer-new` | Add Layer | <primary><shift>n | simplified | Add layer button and Layer menu. Ctrl+Shift+N is not wired. |
| `layer-new-above` | Add Layer Above |  | not started |
| `layer-next` | Switch to Layer Below | <primary>Page_Down, <primary>KP_Page_Down | not started |
| `layer-previous` | Switch to Layer Above | <primary>Page_Up, <primary>KP_Page_Up | not started |
| `layer-raise` | Raise Layer | <primary><shift>Page_Up, <primary><shift>KP_Page_Up | not started |
| `layer-rename` | Rename Layer |  | not started |
| `layer-to-group` | Layer to Group |  | not started |
| `layer-top` | Layer to Top | <primary><shift>Home, <primary><shift>KP_Home | not started |
| `layer-unhide-all` |  |  | not started |
| `layer-unlock-all` |  |  | not started |
| `list-input-types` | List Input File Extensions |  | not started |
| `no-convert-baseline` | No Import Baseline Conversion |  | not started |
| `node-align-horizontal` | Align nodes horizontally |  | not started |
| `node-align-vertical` | Align nodes vertically |  | not started |
| `node-distribute-horizontal` | Distribute nodes horizontally |  | not started |
| `node-distribute-vertical` | Distribute nodes vertically |  | not started |
| `node-nodes-break` | Nodes break |  | not started |
| `node-nodes-delete` | Nodes delete |  | not started |
| `node-nodes-insert` | Nodes insert |  | not started |
| `node-nodes-insert-bottom` |  |  | not started |
| `node-nodes-insert-left` |  |  | not started |
| `node-nodes-insert-right` |  |  | not started |
| `node-nodes-insert-top` |  |  | not started |
| `node-nodes-join` | Nodes join |  | not started |
| `node-nodes-to-auto` | Nodes to auto |  | not started |
| `node-nodes-to-cusp` | Nodes to cusp |  | not started |
| `node-nodes-to-smooth` | Nodes to smooth |  | not started |
| `node-nodes-to-symmetric` | Nodes to symmetrical |  | not started |
| `node-segments-delete` | Segments break |  | not started |
| `node-segments-join` | Segments join |  | not started |
| `node-segments-to-curves` | Segments to curves |  | not started |
| `node-segments-to-lines` | Segments to lines |  | not started |
| `node-simplify` | Simplify path |  | not started |
| `normalize-all-paths` |  |  | not started |
| `object-add-corners-lpe` | Add Corners LPE |  | not started |
| `object-align` | Enter anchor<space>alignment<space>optional second alignment. Possible anchors: last, first, biggest, smallest, page, drawing, selection, pref; possible alignments: left, hcenter, right, top, vcenter, bottom. | <primary><alt>1, <primary><alt>KP_1, <primary><alt>2, <primary><alt>KP_2, <primary><alt>4, <primary><alt>KP_4, <primary><alt>5, <primary><alt>KP_5, <primary><alt>6, <primary><alt>KP_6, <primary><alt>7, <primary><alt>KP_7, <primary><alt>8, <primary><alt>KP_8 | not started |
| `object-align-text` | Align text objects |  | not started |
| `object-distribute` | Enter distribution type. Possible values: left, hcenter, right, top, vcenter, bottom, hgap, vgap. |  | not started |
| `object-distribute-text` | Distribute text objects |  | not started |
| `object-flip-horizontal` | Flip Object Horizontally | h | not started |
| `object-flip-vertical` | Flip Object Vertically | v | not started |
| `object-get-attribute` | Get Attribute |  | not started |
| `object-get-property` | Get Property |  | not started |
| `object-rearrange` | Enter arrange method. Possible values: graph, exchange, exchangez, rotate, randomize, unclump. |  | not started |
| `object-release-clip` | Release Object Clipping | <alt>m | not started |
| `object-release-mask` | Release Object Mask |  | not started |
| `object-remove-attribute` | Remove Attribute |  | not started |
| `object-remove-overlaps` | Enter two comma-separated numbers: horizontal,vertical |  | not started |
| `object-remove-property` | Remove Property |  | not started |
| `object-rotate-90-ccw` | Rotate Object 90° CCW |  | not started |
| `object-rotate-90-cw` | Rotate Object 90° |  | not started |
| `object-set-attribute` | Enter comma-separated string for attribute name, attribute value |  | not started |
| `object-set-clip` | Set Object Clipping | <primary>m | not started |
| `object-set-clip-group` | Set Object Clipping Group |  | not started |
| `object-set-inverse-clip` | Set Object Inverse Clipping | <primary><alt>m | not started |
| `object-set-inverse-mask` | Set Object Inverse Mask |  | not started |
| `object-set-mask` | Set Object Mask |  | not started |
| `object-set-property` | Enter comma-separated string for property name, property value |  | not started |
| `object-star-turn-upright` | Turn Stars/Polygons Upright |  | not started |
| `object-stroke-to-path` | Stroke to Path | <primary><alt>c | not started |
| `object-to-guides` | Objects to Guides | <shift>g | not started |
| `object-to-marker` | Objects to Marker |  | not started |
| `object-to-path` | Object to Path | <primary><shift>c | simplified | To path button. Ctrl+Shift+C is not wired. |
| `object-to-pattern` | Objects to Pattern | <alt>i | not started |
| `object-trace` |  |  | not started |
| `object-unlink-clones` | Unlink Clones |  | not started |
| `page-delete` | Delete Page |  | not started |
| `page-duplicate` | Duplicate Page |  | not started |
| `page-fit-to-selection` | Resize Page to Selection | <primary><shift>r | not started |
| `page-move-backward` |  |  | not started |
| `page-move-forward` |  |  | not started |
| `page-new` | New Page |  | not started |
| `page-rotate` | Enter number of 90-degree rotation steps |  | not started |
| `paste` | Paste | <primary>v, <shift>Insert | simplified | Ctrl+V pastes a duplicate. |
| `paste-height` | Paste Height |  | not started |
| `paste-height-separately` | Paste Height Separately |  | not started |
| `paste-in-place` | Paste In Place | <primary><alt>v | not started |
| `paste-on-page` | Paste On Page |  | not started |
| `paste-path-effect` | Paste Path Effect | ampersand, <primary>7 | not started |
| `paste-size` | Paste Size |  | not started |
| `paste-size-separately` | Paste Size Separately |  | not started |
| `paste-style` | Paste Style | <primary><shift>v | not started |
| `paste-width` | Paste Width |  | not started |
| `paste-width-separately` | Paste Width Separately |  | not started |
| `path-break-apart` | Break Apart | <primary><shift>k | simplified | Break Apart splits subpaths. |
| `path-combine` | Combine | <primary>k | simplified | Combine joins selected paths. |
| `path-cut` | Cut Path | <primary><alt>slash, <primary><alt><shift>slash | not started |
| `path-difference` | Difference | <primary>minus, <primary><shift>minus, <primary>underscore, <primary><shift>underscore, <primary>KP_Subtract | simplified | Difference button and Path menu. |
| `path-division` | Division | <primary>slash, <primary><shift>slash, <primary>KP_Divide | not started |
| `path-effect-parameter-next` | Next path effect parameter | <alt><shift>7 | not started |
| `path-exclusion` | Exclusion | <primary>asciicircum, <primary><shift>asciicircum | simplified | Path menu Exclusion. Shortcut is not wired. |
| `path-fill-between-paths` | Fill between paths |  | not started |
| `path-flatten` |  | <shift>f | not started |
| `path-fracture` | Fracture | <shift><alt>f | not started |
| `path-inset` | Inset | <primary>parenleft, <primary><shift>parenleft, <primary>9, <primary><shift>9 | not started |
| `path-inset-screen` | Inset Screen | <alt>parenleft, <primary><alt>parenleft | not started |
| `path-intersection` | Intersection | <primary>asterisk, <primary><shift>asterisk, <primary>KP_Multiply | simplified | Intersection button and Path menu. |
| `path-offset` | Offset | <primary>parenright, <primary><shift>parenright, <primary>0, <primary><shift>0 | not started |
| `path-offset-dynamic` | Dynamic Offset | <primary>j | not started |
| `path-offset-linked` | Linked Offset | <primary><alt>j | not started |
| `path-offset-screen` | Offset Screen | <alt>parenright, <primary><alt>parenright | not started |
| `path-reverse` | Reverse |  | not started |
| `path-simplify` | Simplify | <primary>l | not started |
| `path-split` | Split Apart | <primary><shift><alt>k | not started |
| `path-union` | Union | <primary>plus, <primary><shift>plus, <primary>KP_Add | simplified | Union button and Path menu. |
| `pattern-to-object` | Pattern to Objects | <alt><shift>i | not started |
| `preferences` | Open Preferences | <primary><shift>p, <Meta>comma | not started |
| `prune-inkscape-namespaces` |  |  | not started |
| `prune-proprietary-namespaces` |  |  | not started |
| `query-all` | Query All |  | not started |
| `query-height` | Query Height |  | not started |
| `query-pages` | Query Pages |  | not started |
| `query-width` | Query Width |  | not started |
| `query-x` | Query X |  | not started |
| `query-y` | Query Y |  | not started |
| `quit` | Quit | <primary>q | not started |
| `quit-immediate` | Quit Immediately |  | not started |
| `redo` |  |  | simplified | Redo button, Edit menu, Ctrl+Shift+Z, Ctrl+Y. |
| `refresh-user-extensions` | Refresh User Extensions |  | not started |
| `remove-all-transforms` |  |  | not started |
| `remove-marker-context-paint` |  |  | not started |
| `remove-path-effect` | Remove Path Effect |  | not started |
| `reverse-auto-start-markers` |  |  | not started |
| `save-preferences` | Save preferences |  | not started |
| `select-all` | Select All Objects | <primary>a | simplified | Ctrl+A selects objects in the current layer. |
| `select-all-layers` | Select All in All Layers | <primary><alt>a | not started |
| `select-clear` | Clear Selection |  | not started |
| `select-invert` | Invert Selection | exclam, <shift>exclam | not started |
| `select-invert-all` | Invert in All Layers | <alt>exclam, <shift><alt>exclam | not started |
| `select-list` | List Selection |  | not started |
| `select-none` | Deselect | Escape | not started |
| `select-original` | Select Original | <shift>d | not started |
| `select-same-fill` | Fill Color |  | not started |
| `select-same-fill-and-stroke` | Fill and Stroke |  | not started |
| `select-same-object-type` | Object Type | <shift><alt>a | not started |
| `select-same-stroke-color` | Stroke Color |  | not started |
| `select-same-stroke-style` | Stroke Style |  | not started |
| `selection-bottom` | Lower to Bottom | End, KP_End | simplified | To back button. End key is not wired. |
| `selection-group` |  | <primary>g, <primary><shift>u | simplified | Ctrl+G groups. |
| `selection-group-enter` | Enter Group |  | not started |
| `selection-group-exit` | Exit Group |  | not started |
| `selection-hide` | Hide selection |  | not started |
| `selection-link` |  |  | not started |
| `selection-lock` | Lock selection |  | not started |
| `selection-lower` | Lower | Page_Down, KP_Page_Down | simplified | Lower button. Page Down is not wired. |
| `selection-make-bitmap-copy` | Make a Bitmap Copy | <alt>b | not started |
| `selection-move-to-layer` | Move Selection to Layer... |  | not started |
| `selection-move-to-layer-above` | Move Selection to Layer Above | <shift>Page_Up, <shift>KP_Page_Up | not started |
| `selection-move-to-layer-below` | Move Selection to Layer Below | <shift>Page_Down, <shift>KP_Page_Down | not started |
| `selection-raise` | Raise | Page_Up, KP_Page_Up | simplified | Raise button. Page Up is not wired. |
| `selection-stack-down` | Move down the Stack |  | not started |
| `selection-stack-up` | Move up the Stack |  | not started |
| `selection-top` | Raise to Top | Home, KP_Home | simplified | To front button. Home key is not wired. |
| `selection-ungroup` | Ungroup | <primary><shift>g, <primary>u | simplified | Ctrl+Shift+G ungroups. |
| `selection-ungroup-pop` | Pop Selected Objects out of Group |  | not started |
| `selection-unhide` | Unhide selection |  | not started |
| `selection-unhide-below` | Unhide descendents |  | not started |
| `selection-unlock` | Unlock selection |  | not started |
| `selection-unlock-below` | Unlock descendents |  | not started |
| `set-inkscape-version` |  |  | not started |
| `set-svg-version-1` |  |  | not started |
| `set-svg-version-2` |  |  | not started |
| `swap-fill-and-stroke` | Swap fill and stroke | <Shift>x | not started |
| `system-data-directory` | System Directory |  | not started |
| `tab-next` | Next Tab | <ctrl>Tab | not started |
| `tab-previous` | Previous Tab | <ctrl><shift>Tab | not started |
| `text-convert-to-glyphs` | Convert to Glyphs |  | not started |
| `text-convert-to-regular` | Convert to Text |  | not started |
| `text-flow-into-frame` | Flow into Frame | <alt>w | not started |
| `text-flow-subtract-frame` | Set Subtraction Frames |  | not started |
| `text-put-on-path` | Put on Path |  | not started |
| `text-remove-from-path` | Remove from Path |  | not started |
| `text-select-by-font` | Select text by Font |  | not started |
| `text-unflow` | Unflow | <alt><shift>w | not started |
| `text-unflow-and-keep-shape` | Unflow and Keep Shape |  | not started |
| `text-unkern` | Remove Manual Kerns |  | not started |
| `transform-grow` | Enter positive or negative number to grow/shrink selection |  | not started |
| `transform-grow-screen` | Enter positive or negative number to grow or shrink selection relative to zoom level | <alt>period, <alt>greater, <alt>comma, <alt>less | not started |
| `transform-grow-step` | Enter positive or negative number to grow or shrink selection relative to preference step value | period, greater, comma, less | not started |
| `transform-reapply` | Reapply Transforms | <primary><alt>t | not started |
| `transform-remove` | Remove Transforms | <shift><alt>t | not started |
| `transform-rotate` | Enter angle (in degrees) for clockwise rotation | <primary>bracketright, <primary>bracketleft | not started |
| `transform-rotate-screen` | Rotate Screen | <alt>bracketright, <alt>bracketleft | not started |
| `transform-rotate-step` | Rotate Step | bracketright, bracketleft | not started |
| `transform-scale` | Enter scaling factor, e.g. 1.5 | <primary>period, <primary>greater, <primary>comma, <primary>less | not started |
| `transform-translate` | Enter two comma-separated numbers, e.g. 50,-2.5 |  | not started |
| `tutorial-advanced` | Inkscape: Advanced |  | not started |
| `tutorial-basic` | Inkscape: Basic |  | not started |
| `tutorial-calligraphy` | Inkscape: Calligraphy |  | not started |
| `tutorial-design` | Elements of Design |  | not started |
| `tutorial-interpolate` | Inkscape: Interpolate |  | not started |
| `tutorial-shapes` | Inkscape: Shapes |  | not started |
| `tutorial-tips` | Tips and Tricks |  | not started |
| `tutorial-tracing` | Inkscape: Tracing |  | not started |
| `tutorial-tracing-pixelart` | Inkscape: Tracing Pixel Art |  | not started |
| `undo` |  |  | simplified | Undo button, Edit menu, Ctrl+Z. |
| `unhide-all` | Unhide All |  | not started |
| `unlock-all` | Unlock All |  | not started |
| `user-data-directory` | User Directory |  | not started |
| `vacuum-defs` |  |  | not started |
| `view-focus-toggle` | Focus Mode | <shift>F11 | not started |
| `view-full-screen-focus` | Fullscreen & Focus Mode | <primary>F11 | not started |
| `view-fullscreen` | Fullscreen | F11, <ctrl><meta>f | not started |
| `window-close` | Window Close |  | not started |
| `window-crash` | Force Crash |  | not started |
| `window-new` | Duplicate Window |  | not started |
| `window-next` | Next Window | <meta>grave | not started |
| `window-open` | Window Open |  | not started |
| `window-previous` | Previous Window |  | not started |
| `window-query-geometry` | Window Query Geometry |  | not started |
| `window-set-geometry` | Window Set Geometry |  | not started |

Action count: 349.

## Default shortcuts

| Keys | Action | Status |
|---|---|---|
| f | `tool.all.quick-preview` | not started |
| q | `tool.all.quick-zoom` | not started |
| space | `tool.all.quick-pan` | simplified | Hold Space and drag to pan. |
| <shift>l | `tool.pen.to-line` | not started |
| <shift>u | `tool.pen.to-curve` | not started |
| <shift>g | `tool.pen.to-guides` | not started |
| <alt>x, <alt>X | `tool.all.focus-first-widget` | not started |
| <Shift>v | `app.inkscape-version` | not started |
| <primary><shift>a | `win.dialog-open('AlignDistribute')` | simplified | Opens the simplified Align and Distribute dialog. |
|  | `win.dialog-open('Clonetiler')` | not started |
| <primary><shift>d | `win.dialog-open('DocumentProperties')` | simplified | Opens the simplified Document Properties dialog. |
| <primary><shift>e | `win.dialog-open('Export')` | simplified | Opens the simplified Export dialog. |
| <primary><shift>f | `win.dialog-open('FillStroke')` | simplified | Opens the simplified Fill and Stroke dialog. |
|  | `win.dialog-open('FilterEffects')` | not started |
| <primary>f | `win.dialog-open('Find')` | not started |
|  | `win.dialog-open('IconPreview')` | not started |
|  | `win.dialog-open('Input')` | not started |
| <primary>ampersand, <primary><shift>7 | `win.dialog-open('LivePathEffect')` | not started |
|  | `win.dialog-open('Memory')` | not started |
|  | `win.dialog-open('Messages')` | not started |
|  | `win.dialog-open('ObjectAttributes')` | not started |
| <primary><shift>o | `win.dialog-open('ObjectProperties')` | simplified | Opens the simplified Object Properties dialog. |
| <primary><shift>l | `win.dialog-open('Objects')` | simplified | Opens the simplified Layers and Objects dialog. |
| <primary><shift>p, <Meta>comma | `app.preferences` | not started |
| <primary><shift>q | `win.dialog-open('Selectors')` | not started |
| <primary><alt>k | `win.dialog-open('Spellcheck')` | not started |
|  | `win.dialog-open('SVGFonts')` | not started |
| <primary><shift>w | `win.dialog-open('Swatches')` | not started |
| <primary><shift>y | `win.dialog-open('Symbols')` | not started |
| <primary><shift>t | `win.dialog-open('Text')` | simplified | Opens the simplified Text and Font dialog. |
| <alt><shift>b | `win.dialog-open('Trace')` | not started |
| <primary><shift>m | `win.dialog-open('Transform')` | simplified | Opens the simplified Transform dialog. |
| <primary><shift>h | `win.dialog-open('UndoHistory')` | not started |
| <primary><shift>x | `win.dialog-open('XMLEditor')` | simplified | Opens the simplified XML Editor dialog. |
| F12 | `win.dialog-toggle` | simplified | Hides or shows dialogs. |
| s, F1 | `win.tool-switch('Select')` | simplified | S and F1 switch to the simplified Select tool. |
|  | `win.tool-toggle('Select')` | not started |
| n, F2 | `win.tool-switch('Node')` | simplified | N and F2 switch to the simplified Node tool. |
| x | `win.tool-switch('Booleans')` | simplified | X switches to the simplified Boolean tool. |
| r, F4 | `win.tool-switch('Rect')` | simplified | R and F4 switch to the simplified Rect tool. |
| e, F5 | `win.tool-switch('Arc')` | simplified | E and F5 switch to the simplified Arc tool. |
| asterisk, <shift>F9, KP_Multiply | `win.tool-switch('Star')` | simplified | * switches to the simplified Star tool. |
| <shift>F4 | `win.tool-switch('3DBox')` | simplified | Shift+F4 switches to the simplified 3D Box tool. |
| i, F9 | `win.tool-switch('Spiral')` | simplified | I and F9 switch to the simplified Spiral tool. |
| p, F6 | `win.tool-switch('Pencil')` | simplified | P and F6 switch to the simplified Pencil tool. |
| b, <shift>F6 | `win.tool-switch('Pen')` | simplified | B and Shift+F6 switch to the simplified Pen tool. |
| c, <primary>F6 | `win.tool-switch('Calligraphic')` | simplified | C switches to the simplified Calligraphic tool. |
| t, F8 | `win.tool-switch('Text')` | simplified | T and F8 switch to the simplified Text tool. |
| g, <primary>F1 | `win.tool-switch('Gradient')` | simplified | G switches to the simplified Gradient tool. |
|  | `win.tool-switch('Mesh')` | not started |
| d, F7 | `win.tool-switch('Dropper')` | simplified | D and F7 switch to the simplified Dropper tool. |
| u, <shift>F7 | `win.tool-switch('PaintBucket')` | simplified | U switches to the simplified Paint Bucket tool. |
| w, <shift>F2 | `win.tool-switch('Tweak')` | simplified | W switches to the simplified Tweak tool. |
| a, <shift>F3 | `win.tool-switch('Spray')` | simplified | A switches to the simplified Spray tool. |
| <shift>e | `win.tool-switch('Eraser')` | simplified | Shift+E switches to the simplified Eraser tool. |
| o, <primary>F2 | `win.tool-switch('Connector')` | simplified | O switches to the simplified Connector tool. |
|  | `win.tool-switch('LPETool')` | not started |
| z, F3 | `win.tool-switch('Zoom')` | simplified | Z and F3 switch to the simplified Zoom tool. |
| m | `win.tool-switch('Measure')` | simplified | M switches to the simplified Measure tool. |
|  | `win.tool-switch('Pages')` | not started |
| percent | `win.snap-global-toggle` | simplified | % toggles snapping. |
|  | `win.snap-grid` | not started |
|  | `win.snap-node-category` | not started |
| <primary>n | `app.document-new` | simplified | Ctrl+N starts a blank drawing. |
| <primary><alt>n | `app.document-dialog-templates` | not started |
| <primary>o | `app.document-open` | simplified | Ctrl+O opens an SVG file. |
|  | `win.document-revert` | not started |
| <primary>s | `win.document-save` | simplified | Ctrl+S downloads SVG. |
| <primary><shift>s | `win.document-save-as` | not started |
| <primary><shift><alt>s | `win.document-save-copy` | not started |
| <primary>i | `win.document-import` | not started |
| <primary>p | `win.document-print` | not started |
|  | `win.document-cleanup` | not started |
| <primary>w | `win.document-close` | not started |
| <primary>q | `app.quit` | not started |
| <primary>z | `doc.undo` | simplified | Ctrl+Z undoes. |
| <primary><shift>z, <primary>y | `doc.redo` | simplified | Ctrl+Shift+Z and Ctrl+Y redo. |
| <primary>x, <shift>Delete | `app.cut` | simplified | Ctrl+X cuts. Not the full Inkscape clipboard. |
| <primary>c, <primary>Insert | `app.copy` | simplified | Ctrl+C copies. Not the full Inkscape clipboard. |
| <primary>v, <shift>Insert | `win.paste` | simplified | Ctrl+V pastes a duplicate. |
| <primary><shift>v | `app.paste-style` | not started |
| <primary><alt>v | `win.paste-in-place` | not started |
|  | `app.paste-size` | not started |
|  | `app.paste-width` | not started |
|  | `app.paste-height` | not started |
|  | `app.paste-size-separately` | not started |
|  | `app.paste-width-separately` | not started |
|  | `app.paste-height-separately` | not started |
| <primary>d | `app.duplicate` | simplified | Ctrl+D duplicates. |
| <primary><alt>d | `app.duplicate-transform` | not started |
| <alt>d | `app.clone` | not started |
| <alt><shift>d | `app.clone-unlink` | not started |
|  | `app.clone-unlink-recursively` | not started |
|  | `app.clone-link` | not started |
|  | `app.clone-link-lpe` | not started |
| <shift>d | `app.select-original` | not started |
| <alt>b | `app.selection-make-bitmap-copy` | not started |
| Delete, KP_Delete, BackSpace | `app.delete` | simplified | Delete and Backspace remove the selection. |
| <primary><shift>r | `app.page-fit-to-selection` | not started |
| <Shift>x | `app.swap-fill-and-stroke` | not started |
| <primary>a | `win.select-all` | simplified | Ctrl+A selects objects in the current layer. |
| <primary><alt>a | `win.select-all-layers` | not started |
|  | `win.select-same-fill-and-stroke` | not started |
|  | `win.select-same-fill` | not started |
|  | `win.select-same-stroke-style` | not started |
| <shift><alt>a | `win.select-same-object-type` | not started |
| exclam, <shift>exclam | `win.select-invert` | not started |
| <alt>exclam, <shift><alt>exclam | `win.select-invert-all` | not started |
| Escape | `win.select-none` | simplified | Escape clears the selection. |
| plus, equal, KP_Add | `win.canvas-zoom-in` | simplified | + zooms in. |
| minus, underscore, KP_Subtract | `win.canvas-zoom-out` | simplified | − zooms out. |
| 1, KP_1 | `win.canvas-zoom-1-1` | not started |
| 2, KP_2 | `win.canvas-zoom-1-2` | not started |
|  | `win.canvas-zoom-2-1` | not started |
| 3, KP_3 | `win.canvas-zoom-selection` | not started |
| 4, KP_4 | `win.canvas-zoom-drawing` | not started |
| 5, KP_5 | `win.canvas-zoom-page` | simplified | 5 fits the page. |
| 6, <primary>e, KP_6 | `win.canvas-zoom-page-width` | not started |
| 7, KP_7 | `win.canvas-transform-toggle` | not started |
| <alt>7, <alt>KP_7 | `win.canvas-transform-save` | not started |
| <primary>4, <primary>KP_4 | `win.canvas-zoom-center-page` | not started |
| grave, KP_8 | `win.canvas-zoom-prev` | not started |
| asciitilde, KP_9 | `win.canvas-zoom-next` | not started |
|  | `win.canvas-rotate-cw` | not started |
|  | `win.canvas-rotate-ccw` | not started |
|  | `win.canvas-rotate-reset` | not started |
|  | `win.canvas-rotate-lock` | not started |
|  | `win.canvas-flip-horizontal` | not started |
|  | `win.canvas-flip-vertical` | not started |
|  | `win.canvas-flip-reset` | not started |
|  | `win.canvas-display-mode(0)` | not started |
|  | `win.canvas-display-mode(1)` | not started |
|  | `win.canvas-display-mode(2)` | not started |
|  | `win.canvas-display-mode(3)` | not started |
|  | `win.canvas-display-mode(4)` | not started |
| <primary>5, <primary>KP_5 | `win.canvas-display-mode-cycle` | not started |
|  | `win.canvas-display-mode-toggle` | not started |
|  | `win.canvas-split-mode(0)` | not started |
| <primary>6, <primary>KP_6 | `win.canvas-split-mode(1)` | not started |
| <alt>6, <alt>KP_6 | `win.canvas-split-mode(2)` | not started |
| <alt>5, <alt>KP_5 | `win.canvas-color-mode` | not started |
|  | `win.canvas-color-manage` | not started |
| <shift>numbersign, numbersign | `doc.show-grids` | simplified | # toggles the page grid. |
| <shift>bar, bar | `doc.show-all-guides` | not started |
|  | `doc.lock-all-guides` | not started |
|  | `win.canvas-commands-bar` | not started |
|  | `win.canvas-snap-controls-bar` | not started |
|  | `win.canvas-tool-control-bar` | not started |
|  | `win.canvas-toolbox` | not started |
| <primary>r | `win.canvas-rulers` | not started |
| <primary>b | `win.canvas-scroll-bars` | not started |
| <shift><alt>p | `win.canvas-palette` | not started |
|  | `win.canvas-statusbar` | not started |
| question | `win.canvas-command-palette` | not started |
|  | `win.window-previous` | not started |
| <meta>grave | `win.window-next` | not started |
| <ctrl><shift>Tab | `win.tab-previous` | not started |
| <ctrl>Tab | `win.tab-next` | not started |
|  | `win.window-new` | not started |
| F11, <ctrl><meta>f | `win.view-fullscreen` | not started |
| <primary>F11 | `win.view-full-screen-focus` | not started |
| <shift>F11 | `win.view-focus-toggle` | not started |
| <primary><shift>n | `win.layer-new` | not started |
|  | `win.layer-new-above` | not started |
|  | `win.layer-rename` | not started |
|  | `win.layer-hide-toggle` | not started |
|  | `win.layer-lock-toggle` | not started |
| <primary>Page_Up, <primary>KP_Page_Up | `win.layer-previous` | not started |
| <primary>Page_Down, <primary>KP_Page_Down | `win.layer-next` | not started |
| <shift>Page_Up, <shift>KP_Page_Up | `win.selection-move-to-layer-above` | not started |
| <shift>Page_Down, <shift>KP_Page_Down | `win.selection-move-to-layer-below` | not started |
|  | `win.selection-move-to-layer` | not started |
| <primary><shift>Home, <primary><shift>KP_Home | `win.layer-top` | not started |
| <primary><shift>Page_Up, <primary><shift>KP_Page_Up | `win.layer-raise` | not started |
| <primary><shift>Page_Down, <primary><shift>KP_Page_Down | `win.layer-lower` | not started |
| <primary><shift>End, <primary><shift>KP_End | `win.layer-bottom` | not started |
|  | `win.layer-duplicate` | not started |
|  | `win.layer-delete` | not started |
|  | `win.layer-hide-all` | not started |
|  | `win.layer-unhide-all` | not started |
|  | `win.layer-hide-toggle` | not started |
|  | `win.layer-hide-toggle-others` | not started |
|  | `win.layer-lock-all` | not started |
|  | `win.layer-unlock-all` | not started |
|  | `win.layer-lock-toggle` | not started |
|  | `win.layer-lock-toggle-others` | not started |
| <primary>g, <primary><shift>u | `app.selection-group` | simplified | Ctrl+G groups. |
| <primary><shift>g, <primary>u | `app.selection-ungroup` | simplified | Ctrl+Shift+G ungroups. |
|  | `app.selection-ungroup-pop` | not started |
|  | `app.selection-lock` | not started |
|  | `app.unlock-all` | not started |
|  | `app.selection-hide` | not started |
|  | `app.unhide-all` | not started |
| <primary>m | `app.object-set-clip` | not started |
| <primary><alt>m | `app.object-set-inverse-clip` | not started |
| <alt>m | `app.object-release-clip` | not started |
|  | `app.object-set-mask` | not started |
|  | `app.object-set-inverse-mask` | not started |
|  | `app.object-release-mask` | not started |
| <alt>i | `app.object-to-pattern` | not started |
| <alt><shift>i | `app.pattern-to-object` | not started |
|  | `app.object-to-marker` | not started |
| <shift>g | `app.object-to-guides` | not started |
| Home, KP_Home | `app.selection-top` | not started |
| Page_Up, KP_Page_Up | `app.selection-raise` | not started |
| Page_Down, KP_Page_Down | `app.selection-lower` | not started |
| End, KP_End | `app.selection-bottom` | not started |
| h | `app.object-flip-horizontal` | not started |
| v | `app.object-flip-vertical` | not started |
| <primary><alt>1, <primary><alt>KP_1 | `app.object-align('vcenter pref')` | not started |
| <primary><alt>2, <primary><alt>KP_2 | `app.object-align('bottom pref')` | not started |
| <primary><alt>4, <primary><alt>KP_4 | `app.object-align('left pref')` | not started |
| <primary><alt>5, <primary><alt>KP_5 | `app.object-align('hcenter vcenter pref')` | not started |
| <primary><alt>6, <primary><alt>KP_6 | `app.object-align('right pref')` | not started |
| <primary><alt>7, <primary><alt>KP_7 | `app.object-align('hcenter pref')` | not started |
| <primary><alt>8, <primary><alt>KP_8 | `app.object-align('top pref')` | not started |
| <shift><alt>t | `app.transform-remove` | not started |
| <primary><alt>t | `app.transform-reapply` | not started |
| <primary>period, <primary>greater | `app.transform-scale(2.0)` | not started |
| <primary>comma, <primary>less | `app.transform-scale(0.5)` | not started |
| period, greater | `app.transform-grow-step(1.0)` | not started |
| comma, less | `app.transform-grow-step(-1.0)` | not started |
| <alt>period, <alt>greater | `win.transform-grow-screen(2.0)` | not started |
| <alt>comma, <alt>less | `win.transform-grow-screen(-2.0)` | not started |
|  | `app.transform-grow-screen(2.0)` | not started |
|  | `app.transform-grow-screen(-2.0)` | not started |
| <primary>bracketright | `app.transform-rotate(90.0)` | not started |
| <primary>bracketleft | `app.transform-rotate(-90.0)` | not started |
| bracketright | `app.transform-rotate-step(180.0)` | not started |
| bracketleft | `app.transform-rotate-step(-180.0)` | not started |
| <alt>bracketright | `win.transform-rotate-screen(1.0)` | not started |
| <alt>bracketleft | `win.transform-rotate-screen(-1.0)` | not started |
|  | `win.unhide-all` | not started |
|  | `win.unlock-all` | not started |
| <primary><shift>c | `app.object-to-path` | not started |
| <primary><alt>c | `app.object-stroke-to-path` | not started |
| <primary>plus, <primary><shift>plus, <primary>KP_Add | `app.path-union` | not started |
| <primary>minus, <primary><shift>minus, <primary>underscore, <primary><shift>underscore, <primary>KP_Subtract | `app.path-difference` | not started |
| <primary>asterisk, <primary><shift>asterisk, <primary>KP_Multiply | `app.path-intersection` | not started |
| <primary>asciicircum, <primary><shift>asciicircum | `app.path-exclusion` | not started |
| <primary>slash, <primary><shift>slash, <primary>KP_Divide | `app.path-division` | not started |
| <primary><alt>slash, <primary><alt><shift>slash | `app.path-cut` | not started |
| <primary>k | `app.path-combine` | not started |
| <primary><shift>k | `app.path-break-apart` | not started |
| <primary><shift><alt>k | `app.path-split` | not started |
| <shift><alt>f | `app.path-fracture` | not started |
| <shift>f | `app.path-flatten` | not started |
| <primary>parenleft, <primary><shift>parenleft, <primary>9, <primary><shift>9 | `app.path-inset` | not started |
| <primary>parenright, <primary><shift>parenright, <primary>0, <primary><shift>0 | `app.path-offset` | not started |
| <alt>parenleft | `win.path-inset-screen( 1.0)` | not started |
| <alt>parenright | `win.path-offset-screen( 1.0)` | not started |
| <primary><alt>parenleft | `win.path-inset-screen(10.0)` | not started |
| <primary><alt>parenright | `win.path-offset-screen(10.0)` | not started |
| <primary>j | `win.path-offset-dynamic` | not started |
| <primary><alt>j | `win.path-offset-linked` | not started |
| <primary>l | `app.path-simplify` | not started |
|  | `win.path-reverse` | not started |
| ampersand, <primary>7 | `app.paste-path-effect` | not started |
|  | `app.remove-path-effect` | not started |
| <alt><shift>7 | `win.path-effect-parameter-next` | not started |
| <alt>w | `app.text-flow-into-frame` | not started |
| <alt><shift>w | `app.text-unflow` | not started |
|  | `app.text-put-on-path` | not started |
|  | `app.text-remove-from-path` | not started |
|  | `app.text-convert-to-regular` | not started |
|  | `app.text-unkern` | not started |
|  | `org.inkscape.text.uppercase` | not started |
|  | `org.inkscape.text.lowercase` | not started |
|  | `org.inkscape.text.title_case` | not started |
|  | `org.ekips.filter.interp.ekips` | not started |
|  | `org.ekips.filter.interp.noprefs` | not started |
|  | `org.ekips.filter.perspective.ekips` | not started |
|  | `org.ekips.filter.motion.ekips` | not started |
| <alt>q | `app.last-effect` | not started |
| <shift><alt>q | `app.last-effect-pref` | not started |
|  | `app.about` | not started |
|  | `win.help-url-manual` | not started |
|  | `win.help-url-beginners-guide` | not started |
|  | `win.help-url-keys` | not started |
|  | `win.help-url-inkex` | not started |

Shortcut binding count: 280.

## Export formats

| Kind | Extension | Id | Name | Source | Status |
|---|---|---|---|---|---|
| extension | `.dxf` | `org.ekips.output.dxf_outlines` | Desktop Cutting Plotter R14 | `dxf_outlines.inx` | not started |
| extension | `.dxf` | `org.inkscape.output.dxf_twelve` | Desktop Cutting Plotter R12 | `dxf12_outlines.inx` | not started |
| extension | `.fxg` | `org.inkscape.output.fxg` | FXG Output | `svg2fxg.inx` | not started |
| extension | `.gpl` | `com.kaioa.export_gimp_palette` | Export as GIMP Palette | `export_gimp_palette.inx` | not started |
| extension | `.hpgl` | `org.ekips.output.hpgl_output` | HPGL Output | `hpgl_output.inx` | not started |
| extension | `.html` | `org.inkscape.output.html5canvas` | Convert to html5 canvas | `ink2canvas.inx` | not started |
| extension | `.jpg` | `org.inkscape.raster.jpg_output` | Export to JPEG | `raster_output_jpg.inx` | not started |
| extension | `.pdf` | `com.activdesign.export.scribus` | Export to PDF via Scribus | `scribus_export_pdf.inx` | not started |
| extension | `.png` | `org.inkscape.raster.png_output` | Optimized PNG | `raster_output_png.inx` | not started |
| extension | `.sif` | `org.inkscape.output.synfig_export` | Synfig Output | `synfig_output.inx` | not started |
| extension | `.svg` | `org.inkscape.output.scour_inkscape` | Optimized SVG Output | `output_scour.inx` | not started |
| extension | `.tar` | `org.inkscape.output.tar_layers` | Collection of SVG files One per root layer | `tar_layers.inx` | not started |
| extension | `.tiff` | `org.inkscape.raster.tiff_output` | Export to TIFF | `raster_output_tiff.inx` | not started |
| extension | `.webp` | `org.inkscape.raster.webp_output` | Export to WebP | `raster_output_webp.inx` | not started |
| extension | `.xaml` | `org.inkscape.output.xaml_output` | XAML Output | `other/extension-xaml/inkxaml/svg2xaml.inx` | not started |
| extension | `.xcf` | `org.ekips.output.gimp_xcf` | GIMP XCF | `gimp_xcf.inx` | not started |
| extension | `.zip` | `jessyink.export` | JessyInk zipped pdf or png output | `jessyink_export.inx` | not started |
| extension | `.zip` | `org.inkscape.output.compressed_media` | Compressed Inkscape SVG with media export | `media_zip.inx` | not started |
| internal | `.emf` | `org.inkscape.output.emf` | EMF Output | `emf-inout.cpp` | not started |
| internal | `.eps` | `SP_MODULE_KEY_PRINT_CAIRO_EPS` | Encapsulated PostScript | `cairo-ps-out.cpp` | not started |
| internal | `.gif` | `org.inkscape.output.gif.animated` | Animated GIF | `gif.cpp` | not started |
| internal | `.odg` | `org.inkscape.output.odf` | OpenDocument Drawing Output | `odf.cpp` | not started |
| internal | `.pdf` | `org.inkscape.output.pdf.cairorenderer` | Portable Document Format | `cairo-renderer-pdf-out.cpp` | not started |
| internal | `.pdf` | `org.inkscape.output.pdf.capypdf` | Portable Document Format | `pdf-output.cpp` | not started |
| internal | `.png` | `SP_MODULE_KEY_RASTER_PNG` | Portable Network Graphic | `png-output.cpp` | simplified | Browser canvas PNG export. Not Cairo identity export. |
| internal | `.pov` | `org.inkscape.output.pov` | PovRay Output | `pov-out.cpp` | not started |
| internal | `.ps` | `SP_MODULE_KEY_PRINT_CAIRO_PS` | PostScript | `cairo-ps-out.cpp` | not started |
| internal | `.svg` | `SP_MODULE_KEY_OUTPUT_SVG` | SVG Output | `svg.cpp` | simplified | Saves SVG that desktop Inkscape can open. Not identity plain-SVG output. |
| internal | `.svg` | `SP_MODULE_KEY_OUTPUT_SVG_INKSCAPE` | SVG Output Inkscape | `svg.cpp` | simplified | Saves Inkscape-style SVG. Not identity with desktop Inkscape. |
| internal | `.svgz` | `SP_MODULE_KEY_OUTPUT_SVGZ` | SVGZ Output | `svgz.cpp` | not started |
| internal | `.svgz` | `SP_MODULE_KEY_OUTPUT_SVGZ_INKSCAPE` | SVGZ Output | `svgz.cpp` | not started |
| internal | `.tex` | `org.inkscape.output.latex` | LaTeX Output | `latex-pstricks-out.cpp` | not started |
| internal | `.wmf` | `org.inkscape.output.wmf` | WMF Output | `wmf-inout.cpp` | not started |

Export row count: 33.

Notes from source, not from memory:

- XAML output lives in the extensions submodule `share/extensions/other/extension-xaml`, not in the core tree.
- ODG output is built-in: `src/extension/internal/odf.cpp`.
- POV-Ray output is built-in: `src/extension/internal/pov-out.cpp`.
- `src/io/README` is older than this tree. The format list above comes from the current output registrations.
- CLI `--export-type` help text lists `svg,png,ps,eps,pdf,emf,wmf,xaml`. Other formats still exist as extensions.
- Export to PDF via Scribus calls an external Scribus program. That cannot run inside a browser.

## Other parity areas

| Area | Status | Notes |
|---|---|---|
| Snapping | simplified | Rechecked against Inkscape 1.5-dev (5ebced1, 2026-11-26). Path intersections, guide intersections, and grid-guide intersections can snap. Path snap now follows H/V/A commands and samples cubic curves and arcs instead of the chord. Rotation-center snap is available, and Shift postpones snap. The canvas shows a snap mark plus status text. This is still not Inkscape's SnapManager. |
| Guides | simplified | Guides drag from the rulers, persist in namedview, and open a guideline editor with X, Y, angle, label, color, lock, relative change, duplicate, and delete. The desktop GTK guide dialog is not one-for-one. |
| Grids | simplified | Rectangular and axonometric grids draw, and origin plus spacing persist in namedview. A slice grid editor covers type, origin, spacing, angles, and major lines. Document Properties grid controls belong to the dialogs slice and were left alone. |
| SVG output identical to desktop Inkscape | not started | Combined editor writes SVG that desktop Inkscape can open. That is not identity. |
| Layout matching Inkscape | simplified | Combined editor has menus, toolbox, rulers, dock, floating panels, palette, and status bar. It is not the GTK window. |

