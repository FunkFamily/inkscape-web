# Inkscape parity tracker

This list is generated from current Inkscape source, not from memory.

- Inkscape commit: `4c39eccb3adaa568a8b535c4a522058c57405a65` (`1.5.0-dev`)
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
- `parity` — matches desktop Inkscape. A row is marked parity only after a desktop comparison passes.

## Current counts

These counts are for this menus-and-shortcuts build, started from the tools-and-dialogs branch in PR #11. A row counts as a match only when its status is `parity`. A menu label or shortcut that is only listed does not match desktop Inkscape.

| Area | Total | Match desktop Inkscape | Do not match | Of the misses: simplified | Of the misses: not started |
|---|---:|---:|---:|---:|---:|
| Tools | 26 | 0 | 26 | 26 | 0 |
| Dialogs | 29 | 0 | 29 | 29 | 0 |
| Menu items | 226 | 24 | 202 | 101 | 101 |
| Actions | 349 | 31 | 318 | 72 | 246 |
| Shortcuts | 280 | 27 | 253 | 125 | 128 |
| Export formats | 33 | 0 | 33 | 3 | 30 |

Honest notes:

- All 26 Inkscape tools are on the toolbox and do useful work. None of them match desktop Inkscape one-for-one. Polygon is part of the Star tool, as in Inkscape.
- All 29 dialogs open with working controls. They are simplified browser dialogs, not the GTK dialogs. Trace Bitmap and Extension Gallery open, but tracing and Python extensions still do not run.
- Snapping, guides, and a page grid work. They are not Inkscape's full snap engine.
- Menus, the commands bar, toolbox, rulers, dock, floating panels, colour palette, and status bar copy Inkscape's layout. They are not the GTK window.
- Every Inkscape menu item, action name, and default shortcut row is now listed. Gray menu items are present, but their commands are not implemented yet.
- Compared with desktop Inkscape 1.5-dev (5ebced1, 2026-11-26), the same build as the shared harness on PR #14. Duplicate, Group, Ungroup, Union, Difference, Intersection, Exclusion, Combine, Object to Path, Delete, Raise, Lower, Raise to Top, Lower to Bottom, Division, Cut Path, Flip Horizontal, Flip Vertical, Rotate 90° CW, Rotate 90° CCW, Break Apart, Create Clone, Hide selection, Lock selection, Unlock selection, Unhide selection, Unhide All, Unlock All, Swap fill and stroke, Unhide descendents, and Unlock descendents save the same drawing tree as that desktop Inkscape on `web/samples/two-rects.svg`. Group keeps `inkscape:groupmode` and `inkscape:label`.
- The drawing check keeps group mode and labels. Page settings and XML formatting stay out of that check.
- The saved file still differs in document chrome such as namedview and XML formatting. The drawing objects, ids, styles, and path data match for the commands marked parity.
- SVG save and browser PNG export exist. They are not identity Cairo/Inkscape export. PDF and the other formats are not in this editor.

Austin named these dialogs as required: Fill & Stroke, Objects/Layers, Align & Distribute, Transform, Text & Font, XML Editor, Path Effects/LPEs, Filters, Export, Document Properties, Swatches, Symbols, Preferences. They are included below under the names Inkscape itself uses.

## Tools

| Tool | Source enum | Status | Notes |
|---|---|---|---|
| Select | `TOOLS_SELECT` | simplified | Select, rubber-band, move, scale, and rotate work. Not Inkscape parity. |
| Node | `TOOLS_NODES` | simplified | Path node and handle dragging works. Node type buttons and multi-path node editing are missing. |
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
| `Transform` | Transform | Basic | simplified | Move, Scale, Rotate, and Skew tabs change the selection. Matrix tab is missing. |
| `ObjectProperties` | Object Properties | Basic | simplified | Label, hide, and lock can be set. Interactivity fields are missing. |
| `Export` | Export | Basic | simplified | Export dialog can save SVG or PNG. Batch export and other formats are missing. |
| `Swatches` | Swatches | Basic | simplified | Swatch grid sets fill or stroke. Not Inkscape swatch palettes. |
| `Text` | Text and Font | Typography | simplified | Font, size, and text content can be applied. Full typography controls are missing. |
| `LegacyText` | Legacy Text and Font | Typography | simplified | Can apply text content. Not the legacy GTK dialog. |
| `FontCollections` | Font Collections | Typography | simplified | Lists the generic browser font families. |
| `Spellcheck` | Check Spelling | Typography | simplified | Checks selected text with a simple pass. Not libspelling. |
| `Find` | Find/Replace | Typography | simplified | Find and replace work on text and ids. |
| `SVGFonts` | SVG Font Editor | Typography | simplified | Can store a selected path as a glyph in defs. |
| `LivePathEffect` | Path Effects | EffectsActions | simplified | Applies simplified path rewrites. Not live Inkscape LPEs. |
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

## Menus

Top-level menus in `share/ui/menus.ui`: File, Edit, View, Layer, Object, Path, Text, Filters, Extensions, Help.

| Menu path | Item | Action | Status |
|---|---|---|---|
| File | New | `app.document-new` | simplified | File menu and New button start a blank drawing. Not Inkscape's New. |
| File | New from Template... | `app.document-dialog-templates` | not started | Listed in the menu. The command is not implemented yet. |
| File | Open... | `app.document-open` | simplified | Opens an SVG file. Not Inkscape's Open dialog. |
| File | Save | `win.document-save` | simplified | Downloads SVG. Not Inkscape's Save. |
| File | Save As... | `win.document-save-as` | not started | Listed in the menu. The command is not implemented yet. |
| File | Save a Copy... | `win.document-save-copy` | not started | Listed in the menu. The command is not implemented yet. |
| File | Save Template... | `win.document-save-template` | not started | Listed in the menu. The command is not implemented yet. |
| File | Revert | `win.document-revert` | not started | Listed in the menu. The command is not implemented yet. |
| File | Import... | `win.document-import` | not started | Listed in the menu. The command is not implemented yet. |
| File | Import Web Image... | `app.org.inkscape.import-web-image` | not started | Listed in the menu. The command is not implemented yet. |
| File | Export... | `win.dialog-open` | simplified | Opens Export for SVG or PNG. |
| File | Print... | `win.document-print` | not started | Listed in the menu. The command is not implemented yet. |
| File | Clean Up Document | `win.document-cleanup` | not started | Listed in the menu. The command is not implemented yet. |
| File | Document Resources | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| File | Document Properties... | `win.dialog-open` | simplified | Opens Document Properties with page size, grid, and guides. |
| File | Close Document | `win.document-close` | not started | Listed in the menu. The command is not implemented yet. |
| File | Close All Documents | `app.document-close-all` | not started | Listed in the menu. The command is not implemented yet. |
| File | Close Window | `window.close` | not started | Listed in the menu. The command is not implemented yet. |
| File | Quit Inkscape | `app.quit` | not started | Listed in the menu. The command is not implemented yet. |
| Edit | Undo | `doc.undo` | simplified | Undo works. Not Inkscape's full undo stack UI. |
| Edit | Redo | `doc.redo` | simplified | Redo works. |
| Edit | Undo History... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | Cut | `app.cut` | simplified | Ctrl+X cuts the selection. Clipboard is simplified. |
| Edit | Copy | `app.copy` | simplified | Ctrl+C copies. Not the full Inkscape clipboard. |
| Edit | Paste | `win.paste` | simplified | Ctrl+V pastes a duplicate. Not Inkscape paste. |
| Edit / Paste Options | Paste in Place | `win.paste-in-place` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Paste Options | Paste on Page | `win.paste-on-page` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Paste Options | Paste Style | `app.paste-style` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Paste Options | Paste Size Onto Selection | `app.paste-size` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Paste Options | Paste Width Onto Selection | `app.paste-width` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Paste Options | Paste Height Onto Selection | `app.paste-height` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Paste Options | Paste Size Onto Selection Separately | `app.paste-size-separately` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Paste Options | Paste Width Onto Selection Separately | `app.paste-width-separately` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Paste Options | Paste Height Onto Selection Separately | `app.paste-height-separately` | not started | Listed in the menu. The command is not implemented yet. |
| Edit | Find/Replace... | `win.dialog-open` | simplified | Opens the simplified Find/Replace dialog. |
| Edit | Duplicate | `app.duplicate` | parity | Duplicate copies the selection in place. The saved drawing matches desktop Inkscape 1.5. |
| Edit / Clone | Create Clone | `app.clone` | parity | Create Clone adds a linked copy of the selection. The saved drawing matches desktop Inkscape 1.5. |
| Edit / Clone | Create Tiled Clones... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Clone | Unlink Clone | `app.clone-unlink` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Clone | Unlink Clones recursively | `app.clone-unlink-recursively` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Clone | Relink to Copied | `app.clone-link` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Clone | Select Original | `app.select-original` | not started | Listed in the menu. The command is not implemented yet. |
| Edit / Clone | Clone original path (LPE) | `app.clone-link-lpe` | not started | Listed in the menu. The command is not implemented yet. |
| Edit | Make a Bitmap Copy | `app.selection-make-bitmap-copy` | not started | Listed in the menu. The command is not implemented yet. |
| Edit | Delete | `app.delete` | parity | Delete removes the selection. The saved drawing matches desktop Inkscape 1.5. |
| Edit | Select All | `win.select-all` | simplified | Ctrl+A selects objects in the current layer. |
| Edit | Select All in All Layers | `win.select-all-layers` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Select Same | Fill and Stroke | `win.select-same-fill-and-stroke` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Select Same | Fill Color | `win.select-same-fill` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Select Same | Stroke Color | `win.select-same-stroke-color` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Select Same | Stroke Style | `win.select-same-stroke-style` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Select Same | Object Type | `win.select-same-object-type` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit / Select Same | Text Font Family | `app.text-select-by-font` | not started | Listed in the menu. The command is not implemented yet. |
| Edit | Invert Selection | `win.select-invert` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | Invert Selection in All Layers | `win.select-invert-all` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | Deselect | `win.select-none` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | Resize Page to Selection | `app.page-fit-to-selection` | not started | Listed in the menu. The command is not implemented yet. |
| Edit | Create Guides Around the Current Page | `doc.create-guides-around-page` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | Lock All Guides | `doc.lock-all-guides` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | Delete All Guides | `doc.delete-all-guides` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Edit | XML Editor... | `win.dialog-open` | simplified | Opens the XML Editor with the SVG source. |
| Edit | Preferences | `win.dialog-open` | simplified | Opens Preferences for snapping. |
| View / Zoom | Zoom in | `win.canvas-zoom-in` | simplified | View menu and + button zoom in. |
| View / Zoom | Zoom out | `win.canvas-zoom-out` | simplified | View menu and − button zoom out. |
| View / Zoom | Zoom to 1:1 | `win.canvas-zoom-1-1` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom to 1:2 | `win.canvas-zoom-1-2` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom to 2:1 | `win.canvas-zoom-2-1` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom Selection | `win.canvas-zoom-selection` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom Drawing | `win.canvas-zoom-drawing` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom Page | `win.canvas-zoom-page` | simplified | Fit button and Zoom to Fit stand in for fitting the page. |
| View / Zoom | Zoom Page Width | `win.canvas-zoom-page-width` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Center Page | `win.canvas-zoom-center-page` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Save Current View | `win.canvas-transform-save` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Toggle Last Saved View | `win.canvas-transform-toggle` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom Previous | `win.canvas-zoom-prev` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Zoom | Zoom Next | `win.canvas-zoom-next` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Orientation | Rotate Clockwise | `win.canvas-rotate-cw` | not started | Listed in the menu. The command is not implemented yet. |
| View / Orientation | Rotate Counter-Clockwise | `win.canvas-rotate-ccw` | not started | Listed in the menu. The command is not implemented yet. |
| View / Orientation | Reset Rotation | `win.canvas-rotate-reset` | not started | Listed in the menu. The command is not implemented yet. |
| View / Orientation | Lock Rotation | `win.canvas-rotate-lock` | not started | Listed in the menu. The command is not implemented yet. |
| View / Orientation | Flip Horizontally | `win.canvas-flip-horizontal` | not started | Listed in the menu. The command is not implemented yet. |
| View / Orientation | Flip Vertically | `win.canvas-flip-vertical` | not started | Listed in the menu. The command is not implemented yet. |
| View / Orientation | Reset Flipping | `win.canvas-flip-reset` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | Normal | `win.canvas-display-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | Outline | `win.canvas-display-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | Outline Overlay | `win.canvas-display-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | Enhance Thin Lines | `win.canvas-display-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | No Filters | `win.canvas-display-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | Cycle | `win.canvas-display-mode-cycle` | not started | Listed in the menu. The command is not implemented yet. |
| View / Display Mode | Toggle | `win.canvas-display-mode-toggle` | not started | Listed in the menu. The command is not implemented yet. |
| View / Split Mode | None | `win.canvas-split-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Split Mode | Split | `win.canvas-split-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View / Split Mode | X-Ray | `win.canvas-split-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View | Gray Scale | `win.canvas-color-mode` | not started | Listed in the menu. The command is not implemented yet. |
| View | Color Management | `win.canvas-color-manage` | not started | Listed in the menu. The command is not implemented yet. |
| View | Page Grid | `doc.show-grids` | simplified | View → Page Grid and # toggle the grid. |
| View | Guides | `doc.show-all-guides` | simplified | View → Guides and the guide shortcut toggle guides. |
| View / Show/Hide | Commands Bar | `win.canvas-commands-bar` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Snap Controls Bar | `win.canvas-snap-controls-bar` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Tool Controls Bar | `win.canvas-tool-control-bar` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Toolbox | `win.canvas-toolbox` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Rulers | `win.canvas-rulers` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Scrollbars | `win.canvas-scroll-bars` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Palette | `win.canvas-palette` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View / Show/Hide | Statusbar | `win.canvas-statusbar` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View | Show/Hide Dialogs | `win.dialog-toggle` | simplified | F12 and View → Show/Hide Dialogs hide or show dialogs. |
| View | Command Palette | `win.canvas-command-palette` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View | Swatches... | `win.dialog-open` | simplified | Opens the Swatches dialog. |
| View | Previous Window | `win.window-previous` | not started | Listed in the menu. The command is not implemented yet. |
| View | Next Window | `win.window-next` | not started | Listed in the menu. The command is not implemented yet. |
| View | Icon Preview | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View | Duplicate Window | `win.window-new` | not started | Listed in the menu. The command is not implemented yet. |
| View | Fullscreen | `win.view-fullscreen` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| View | Wide Screen | `win.canvas-interface-mode` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Layers and Objects... | `win.dialog-open` | simplified | Opens the simplified Layers and Objects dialog. |
| Layer | Add Layer... | `win.layer-new` | simplified | Layer menu Add Layer adds a layer. Not Inkscape's Add Layer dialog. |
| Layer | Rename Layer... | `win.layer-rename` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Show/Hide Current Layer | `win.layer-hide-toggle` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Lock/Unlock Current Layer | `win.layer-lock-toggle` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Switch to Layer Above | `win.layer-previous` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Switch to Layer Below | `win.layer-next` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Move Selection to Layer Above | `win.selection-move-to-layer-above` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Move Selection to Layer Below | `win.selection-move-to-layer-below` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Move Selection to Layer... | `win.selection-move-to-layer` | not started | Listed in the menu. The command is not implemented yet. |
| Layer | Layer to Top | `win.layer-top` | not started | Listed in the menu. The command is not implemented yet. |
| Layer | Raise Layer | `win.layer-raise` | not started | Listed in the menu. The command is not implemented yet. |
| Layer | Lower Layer | `win.layer-lower` | not started | Listed in the menu. The command is not implemented yet. |
| Layer | Layer to Bottom | `win.layer-bottom` | not started | Listed in the menu. The command is not implemented yet. |
| Layer | Duplicate Current Layer | `win.layer-duplicate` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Layer | Delete Current Layer | `win.layer-delete` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Object | Layers and Objects... | `win.dialog-open` | simplified | Opens the simplified Layers and Objects dialog. |
| Object | Fill and Stroke... | `win.dialog-open` | simplified | Opens the simplified Fill and Stroke dialog. |
| Object | Object Properties... | `win.dialog-open` | simplified | Opens Object Properties. |
| Object | Symbols... | `win.dialog-open` | simplified | Opens Symbols. |
| Object | Selectors and CSS... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Object | Group | `app.selection-group` | parity | Group wraps the selection. The saved drawing matches desktop Inkscape 1.5. |
| Object | Ungroup | `app.selection-ungroup` | parity | Ungroup releases the group. The saved drawing matches desktop Inkscape 1.5. |
| Object | Pop Selected Objects out of Group | `app.selection-ungroup-pop` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Clip | Set Clip | `app.object-set-clip` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Clip | Set Inverse Clip (LPE) | `app.object-set-inverse-clip` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Clip | Release Clip | `app.object-release-clip` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Clip | Set Clip Group | `app.object-set-clip-group` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Mask | Set Mask | `app.object-set-mask` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Mask | Set Inverse Mask (LPE) | `app.object-set-inverse-mask` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Mask | Release Mask | `app.object-release-mask` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Pattern | Objects to Pattern | `app.object-to-pattern` | not started | Listed in the menu. The command is not implemented yet. |
| Object / Pattern | Pattern to Objects | `app.pattern-to-object` | not started | Listed in the menu. The command is not implemented yet. |
| Object | Objects to Marker | `app.object-to-marker` | not started | Listed in the menu. The command is not implemented yet. |
| Object | Objects to Guides | `app.object-to-guides` | not started | Listed in the menu. The command is not implemented yet. |
| Object | Raise to Top | `app.selection-top` | parity | Raise to Top moves the selection to the top. The saved drawing matches desktop Inkscape 1.5. |
| Object | Raise | `app.selection-raise` | parity | Raise moves the selection up one step. The saved drawing matches desktop Inkscape 1.5. |
| Object | Lower | `app.selection-lower` | parity | Lower moves the selection down one step. The saved drawing matches desktop Inkscape 1.5. |
| Object | Lower to Bottom | `app.selection-bottom` | parity | Lower to Bottom moves the selection to the bottom. The saved drawing matches desktop Inkscape 1.5. |
| Object | Rotate 90° CW | `app.object-rotate-90-cw` | parity | Rotate 90° CW turns the selection around its center. The saved drawing matches desktop Inkscape 1.5. |
| Object | Rotate 90° CCW | `app.object-rotate-90-ccw` | parity | Rotate 90° CCW turns the selection around its center. The saved drawing matches desktop Inkscape 1.5. |
| Object | Flip Horizontal | `app.object-flip-horizontal` | parity | Flip Horizontal mirrors the selection. The saved drawing matches desktop Inkscape 1.5. |
| Object | Flip Vertical | `app.object-flip-vertical` | parity | Flip Vertical mirrors the selection. The saved drawing matches desktop Inkscape 1.5. |
| Object | Unhide All | `app.unhide-all` | parity | Unhide All shows hidden objects. The saved drawing matches desktop Inkscape 1.5. |
| Object | Unlock All | `app.unlock-all` | parity | Unlock All unlocks locked objects. The saved drawing matches desktop Inkscape 1.5. |
| Object | Transform... | `win.dialog-open` | simplified | Opens Transform with Move, Scale, Rotate, and Skew. |
| Object | Align and Distribute... | `win.dialog-open` | simplified | Opens Align and Distribute with working buttons. |
| Path | Object to Path | `app.object-to-path` | parity | Object to Path converts the selection. The saved drawing matches desktop Inkscape 1.5. |
| Path | Stroke to Path | `app.object-stroke-to-path` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Trace Bitmap... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Path | Union | `app.path-union` | parity | Union keeps the bottom object id and style. The saved drawing matches desktop Inkscape 1.5. |
| Path | Difference | `app.path-difference` | parity | Difference subtracts the top object from the bottom object. The saved drawing matches desktop Inkscape 1.5. |
| Path | Intersection | `app.path-intersection` | parity | Intersection keeps the overlap. The saved drawing matches desktop Inkscape 1.5. |
| Path | Exclusion | `app.path-exclusion` | parity | Exclusion keeps the non-overlapping parts. The saved drawing matches desktop Inkscape 1.5. |
| Path | Division | `app.path-division` | parity | Division cuts the bottom object with the top object. The saved drawing matches desktop Inkscape 1.5. |
| Path | Cut Path | `app.path-cut` | parity | Cut Path splits the bottom path and removes the fill. The saved drawing matches desktop Inkscape 1.5. |
| Path | Combine | `app.path-combine` | parity | Combine joins the selected paths. The saved drawing matches desktop Inkscape 1.5. |
| Path | Break Apart | `app.path-break-apart` | parity | Break Apart splits a path into its subpaths. The saved drawing matches desktop Inkscape 1.5. |
| Path | Split Path | `app.path-split` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Fracture | `app.path-fracture` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Flatten | `app.path-flatten` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Inset | `app.path-inset` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Outset | `app.path-offset` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Dynamic Offset | `win.path-offset-dynamic` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Linked Offset | `win.path-offset-linked` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Fill between paths | `app.path-fill-between-paths` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Simplify | `app.path-simplify` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Reverse | `win.path-reverse` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Path Effects... | `win.dialog-open` | simplified | Opens Path Effects. |
| Path | Paste Path Effect | `app.paste-path-effect` | not started | Listed in the menu. The command is not implemented yet. |
| Path | Remove Path Effect | `app.remove-path-effect` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Text and Font... | `win.dialog-open` | simplified | Opens Text and Font. |
| Text | SVG Font Editor... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Text | Put on Path | `app.text-put-on-path` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Remove from Path | `app.text-remove-from-path` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Flow into Frame | `app.text-flow-into-frame` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Set Subtraction Frames | `app.text-flow-subtract-frame` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Unflow | `app.text-unflow` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Unflow and Keep Shape | `app.text-unflow-and-keep-shape` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Convert to Text | `app.text-convert-to-regular` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Remove Manual Kerns | `app.text-unkern` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Text to Glyphs | `app.text-convert-to-glyphs` | not started | Listed in the menu. The command is not implemented yet. |
| Text | Check Spelling... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Filters | Filter Gallery... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Filters | Filter Editor... | `win.dialog-open` | simplified | Opens Filter Editor. |
| Filters | Remove Filters | `app.edit-remove-filter` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Extensions | Previous Extension | `app.last-effect` | not started | Listed in the menu. The command is not implemented yet. |
| Extensions | Previous Extension Settings... | `app.last-effect-pref` | not started | Listed in the menu. The command is not implemented yet. |
| Extensions | Extension Gallery... | `win.dialog-open` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Extensions | Manage Extensions... | `app.org.inkscape.extension.manager` | not started | Listed in the menu. The command is not implemented yet. |
| Help | Inkscape Manual | `win.help-url-manual` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Tutorials | Beginners' Guide | `win.help-url-beginners-guide` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Tutorials | Inkscape: Basic | `app.tutorial-basic` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Inkscape: Shapes | `app.tutorial-shapes` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Inkscape: Advanced | `app.tutorial-advanced` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Inkscape: Tracing | `app.tutorial-tracing` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Inkscape: Tracing Pixel Art | `app.tutorial-tracing-pixelart` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Inkscape: Calligraphy | `app.tutorial-calligraphy` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Inkscape: Interpolate | `app.tutorial-interpolate` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Elements of Design | `app.tutorial-design` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Tutorials | Tips and Tricks | `app.tutorial-tips` | not started | Listed in the menu. The command is not implemented yet. |
| Help / Learn more | Keys and Mouse Reference | `win.help-url-keys` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | Command Line Options | `win.help-url-man` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | Extension Development Guide | `win.help-url-inkex` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | SVG 1.1 Specification | `win.help-url-svg11-spec` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | SVG 2 Specification | `win.help-url-svg2-spec` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | FAQ | `win.help-url-faq` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | Ask Us a Question | `win.help-url-ask-question` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help / Learn more | Report a Bug | `win.help-url-report-bug` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help | New in This Version | `win.help-url-release-notes` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help | Donate | `win.help-url-donate` | simplified | Listed in the menu. Uses the existing simplified command. Not desktop parity. |
| Help | About Inkscape | `app.about` | simplified | Help → About Inkscape Web shows a short status line, not Inkscape's About dialog. |

Menu item count: 226.

## Actions

These are the current Gio action names. Labels come from the action data tables when present.

| Action | Label | Default shortcuts | Status |
|---|---|---|---|
| `about` | About Inkscape |  | simplified | Help menu shows a short status line. |
| `action-list` | List Actions |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `active-document-file-name` | Active Document File Name |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `active-window-end` | Active Window: End Call |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `active-window-start` | Active Window: Start Call |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `add-strokes-to-paths` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `all-clones-to-objects` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `all-objects-to-paths` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-command-palette` | Command Palette | question | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-display-mode-cycle` | Display Mode: Cycle | <primary>5, <primary>KP_5 | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-display-mode-toggle` | Display Mode: Toggle |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-flip-horizontal` | Flip Horizontal |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-flip-reset` | Reset Flipping |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-flip-vertical` | Flip Vertical |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-absolute-degrees` | Rotate Absolute (Degrees) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-absolute-radians` | Rotate Absolute (Radians) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-ccw` | Rotate Counter-CW |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-cw` | Rotate Clockwise |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-relative-degrees` | Rotate Relative (Degrees) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-relative-radians` | Rotate Relative (Radians) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-rotate-reset` | Reset Rotation |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-transform-save` | Save Current View | <alt>7, <alt>KP_7 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-transform-toggle` | Toggle Last Saved View | 7, KP_7 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-1-1` | Zoom 1:1 | 1, KP_1 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-1-2` | Zoom 1:2 | 2, KP_2 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-2-1` | Zoom 2:1 |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-absolute` | Zoom Absolute |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-zoom-center-page` | Zoom Center Page | <primary>4, <primary>KP_4 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-drawing` | Zoom Drawing | 4, KP_4 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-in` | Zoom In | plus, equal, KP_Add | simplified | Zoom-in button, View menu, and + key. |
| `canvas-zoom-next` | Zoom Next | asciitilde, KP_9 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-out` | Zoom Out | minus, underscore, KP_Subtract | simplified | Zoom-out button, View menu, and − key. |
| `canvas-zoom-page` | Zoom Page | 5, KP_5 | simplified | Fit button stands in for fitting the page. The 5 key is not wired. |
| `canvas-zoom-page-width` | Zoom Page Width | 6, <primary>e, KP_6 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-prev` | Zoom Prev | grave, KP_8 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `canvas-zoom-relative` | Zoom Relative |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `canvas-zoom-selection` | Zoom Selection | 3, KP_3 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `chameleon-fill` | Chameleon Fill |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `clip-to-page` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `clone` | Create Clone | <alt>d | parity | Create Clone adds a linked copy of the selection. The saved drawing matches desktop Inkscape 1.5. |
| `clone-link` | Relink to Copied |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `clone-link-lpe` | Clone original path (LPE) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `clone-unlink` | Unlink Clone | <alt><shift>d | not started | Listed in the action catalog. The command is not implemented yet. |
| `clone-unlink-recursively` | Unlink Clones recursively |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `copy` | Copy | <primary>c, <primary>Insert | simplified | Ctrl+C copies. Not the full Inkscape clipboard. |
| `create-guides-around-page` |  |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `cut` | Cut | <primary>x, <shift>Delete | simplified | Ctrl+X cuts. Not the full Inkscape clipboard. |
| `debug-info` | Debug Info |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `delete` | Delete | Delete, KP_Delete, BackSpace | parity | Delete removes the selection. The saved drawing matches desktop Inkscape 1.5. |
| `delete-all-guides` |  |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `delete-selection` | Delete Items |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `dialog-open` |  | <primary><shift>a, <primary><shift>d, <primary><shift>e, <primary><shift>f, <primary>f, <primary>ampersand, <primary><shift>7, <primary><shift>o, <primary><shift>l, <primary><shift>q, <primary><alt>k, <primary><shift>w, <primary><shift>y, <primary><shift>t, <alt><shift>b, <primary><shift>m, <primary><shift>h, <primary><shift>x | simplified | Dialogs open from menus, the icon strip, or shortcuts. The dialogs are simplified, not the GTK dialogs. |
| `dialog-toggle` | Toggle all dialogs | F12 | simplified | F12 hides or shows dialogs. |
| `document-cleanup` | Clean Up Document |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-close` | Close | <primary>w | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-close-all` | Close All Documents |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-dialog-templates` | New from Template | <primary><alt>n | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-import` | Import | <primary>i | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-new` | New | <primary>n | simplified | New button, File menu, and Ctrl+N. |
| `document-open` | Open File Dialog | <primary>o | simplified | Open button, File menu, and Ctrl+O. |
| `document-print` | Print | <primary>p | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-revert` | Revert |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-save` | Save | <primary>s | simplified | Save downloads SVG. Ctrl+S is wired. |
| `document-save-as` | Save As | <primary><shift>s | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-save-copy` | Save a Copy | <primary><shift><alt>s | not started | Listed in the action catalog. The command is not implemented yet. |
| `document-save-template` | Save Template |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `duplicate` | Duplicate | <primary>d | parity | Duplicate copies the selection in place. The saved drawing matches desktop Inkscape 1.5. |
| `duplicate-transform` | Duplicate and Transform | <primary><alt>d | not started | Listed in the action catalog. The command is not implemented yet. |
| `edit-remove-filter` | Remove Filters |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `element-a-open-link` | Open link |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `element-image-crop` | Crop image to clip |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `element-image-edit` | Edit externally |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-area` | Enter string for export area, formatted like x0:y0:x1:y1 |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-area-drawing` | Enter 1/0 for Yes/No to export drawing area |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-area-page` | Enter 1/0 for Yes/No to export page area |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-area-snap` | Enter 1/0 for Yes/No to snap the export area |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-background` | Enter string for background color, e.g. #ff007f or rgb(255, 0, 128) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-background-opacity` | Enter number for background opacity, either between 0.0 and 1.0, or 1 up to 255 |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-do` | Do Export |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-dpi` | Enter integer number for export DPI |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-filename` | Enter string for the file name |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-height` | Enter integer number for height |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-id` | Enter string for export ID |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-id-only` | Enter 1/0 for Yes/No to export only given ID |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-ignore-filters` | Enter 1/0 for Yes/No to export ignoring filters |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-latex` | Enter 1/0 for Yes/No to export to PDF and LaTeX |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-margin` | Enter integer number for margin |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-overwrite` | Enter 1/0 for Yes/No to overwrite exported file |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-page` | Enter string for page numbers e.g. '1', '1-3' or '2,4' |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-pdf-version` | Enter string for PDF Version, e.g. 2.0 |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-plain-svg` | Enter 1/0 for Yes/No to export plain SVG |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-png-antialias` | Enter integer for PNG antialiasing level (0 (none) to 3 (best)) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-png-color-mode` | Enter string for PNG Color Mode, one of Gray_1/Gray_2/Gray_4/Gray_8/Gray_16/RGB_8/RGB_16/GrayAlpha_8/GrayAlpha_16/RGBA_8/RGBA_16 |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-png-compression` | Enter integer for PNG compression level (0 (none) to 9 (max)) |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-png-use-dithering` | Enter 1/0 for Yes/No to use dithering |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-ps-level` | Enter integer number 2 or 3 for PS Level |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-text-to-path` | Enter 1/0 for Yes/No to convert text to path on export |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-type` | Enter string for the file type |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-use-hints` | Enter 1/0 for Yes/No to use export hints from document |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `export-width` | Enter integer number for width |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `file-close` | File Close |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `file-new` | Enter file name |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `file-open` | Enter file name |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `file-open-window` | Enter file name |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `file-rebase` | File Contents Replace |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `fit-canvas-to-drawing` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `fit-canvas-to-selection` | Fit Page to Selection |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `help-url-ask-question` | Ask Us a Question |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-beginners-guide` | Beginners' Guide |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-donate` | Donate |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-faq` | FAQ |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-inkex` | Extension Development Guide |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-keys` | Keys and Mouse Reference |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-man` | Command Line Options |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-manual` | Inkscape Manual |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-release-notes` | New in This Version |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-report-bug` | Report a Bug |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-svg11-spec` | SVG 1.1 Specification |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `help-url-svg2-spec` | SVG 2 Specification |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `inkscape-version` | Inkscape Version | <Shift>v | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `insert-bounding-boxes` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `insert-hatch-polyfill` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `insert-mesh-polyfill` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `insert-path-data` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `insert-text-fallback` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `last-effect` | Previous Extension | <alt>q | not started | Listed in the action catalog. The command is not implemented yet. |
| `last-effect-pref` | Previous Extension Settings | <shift><alt>q | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-bottom` | Layer to Bottom | <primary><shift>End, <primary><shift>KP_End | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-delete` | Delete Current Layer |  | simplified | Layers dialog Delete button. |
| `layer-duplicate` | Duplicate Current Layer |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `layer-from-group` | Layer from Group |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-hide-all` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-hide-toggle` | Show/Hide Current Layer |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `layer-hide-toggle-others` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-lock-all` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-lock-toggle` | Lock/Unlock Current Layer |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `layer-lock-toggle-others` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-lower` | Lower Layer | <primary><shift>Page_Down, <primary><shift>KP_Page_Down | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-new` | Add Layer | <primary><shift>n | simplified | Add layer button and Layer menu. Ctrl+Shift+N is not wired. |
| `layer-new-above` | Add Layer Above |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-next` | Switch to Layer Below | <primary>Page_Down, <primary>KP_Page_Down | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `layer-previous` | Switch to Layer Above | <primary>Page_Up, <primary>KP_Page_Up | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `layer-raise` | Raise Layer | <primary><shift>Page_Up, <primary><shift>KP_Page_Up | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-rename` | Rename Layer |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `layer-to-group` | Layer to Group |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-top` | Layer to Top | <primary><shift>Home, <primary><shift>KP_Home | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-unhide-all` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `layer-unlock-all` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `list-input-types` | List Input File Extensions |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `no-convert-baseline` | No Import Baseline Conversion |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-align-horizontal` | Align nodes horizontally |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-align-vertical` | Align nodes vertically |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-distribute-horizontal` | Distribute nodes horizontally |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-distribute-vertical` | Distribute nodes vertically |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-break` | Nodes break |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-delete` | Nodes delete |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-insert` | Nodes insert |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-insert-bottom` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-insert-left` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-insert-right` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-insert-top` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-join` | Nodes join |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-to-auto` | Nodes to auto |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-to-cusp` | Nodes to cusp |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-to-smooth` | Nodes to smooth |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-nodes-to-symmetric` | Nodes to symmetrical |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-segments-delete` | Segments break |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-segments-join` | Segments join |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-segments-to-curves` | Segments to curves |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-segments-to-lines` | Segments to lines |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `node-simplify` | Simplify path |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `normalize-all-paths` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-add-corners-lpe` | Add Corners LPE |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-align` | Enter anchor<space>alignment<space>optional second alignment. Possible anchors: last, first, biggest, smallest, page, drawing, selection, pref; possible alignments: left, hcenter, right, top, vcenter, bottom. | <primary><alt>1, <primary><alt>KP_1, <primary><alt>2, <primary><alt>KP_2, <primary><alt>4, <primary><alt>KP_4, <primary><alt>5, <primary><alt>KP_5, <primary><alt>6, <primary><alt>KP_6, <primary><alt>7, <primary><alt>KP_7, <primary><alt>8, <primary><alt>KP_8 | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `object-align-text` | Align text objects |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-distribute` | Enter distribution type. Possible values: left, hcenter, right, top, vcenter, bottom, hgap, vgap. |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-distribute-text` | Distribute text objects |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-flip-horizontal` | Flip Object Horizontally | h | parity | Flip Horizontal mirrors the selection. The saved drawing matches desktop Inkscape 1.5. |
| `object-flip-vertical` | Flip Object Vertically | v | parity | Flip Vertical mirrors the selection. The saved drawing matches desktop Inkscape 1.5. |
| `object-get-attribute` | Get Attribute |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-get-property` | Get Property |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-rearrange` | Enter arrange method. Possible values: graph, exchange, exchangez, rotate, randomize, unclump. |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-release-clip` | Release Object Clipping | <alt>m | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-release-mask` | Release Object Mask |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-remove-attribute` | Remove Attribute |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-remove-overlaps` | Enter two comma-separated numbers: horizontal,vertical |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-remove-property` | Remove Property |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-rotate-90-ccw` | Rotate Object 90° CCW |  | parity | Rotate 90° CCW turns the selection around its center. The saved drawing matches desktop Inkscape 1.5. |
| `object-rotate-90-cw` | Rotate Object 90° |  | parity | Rotate 90° CW turns the selection around its center. The saved drawing matches desktop Inkscape 1.5. |
| `object-set-attribute` | Enter comma-separated string for attribute name, attribute value |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-set-clip` | Set Object Clipping | <primary>m | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-set-clip-group` | Set Object Clipping Group |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-set-inverse-clip` | Set Object Inverse Clipping | <primary><alt>m | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-set-inverse-mask` | Set Object Inverse Mask |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-set-mask` | Set Object Mask |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-set-property` | Enter comma-separated string for property name, property value |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-star-turn-upright` | Turn Stars/Polygons Upright |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-stroke-to-path` | Stroke to Path | <primary><alt>c | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-to-guides` | Objects to Guides | <shift>g | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-to-marker` | Objects to Marker |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-to-path` | Object to Path | <primary><shift>c | parity | Object to Path converts the selection. The saved drawing matches desktop Inkscape 1.5. |
| `object-to-pattern` | Objects to Pattern | <alt>i | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-trace` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `object-unlink-clones` | Unlink Clones |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-delete` | Delete Page |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-duplicate` | Duplicate Page |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-fit-to-selection` | Resize Page to Selection | <primary><shift>r | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-move-backward` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-move-forward` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-new` | New Page |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `page-rotate` | Enter number of 90-degree rotation steps |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste` | Paste | <primary>v, <shift>Insert | simplified | Ctrl+V pastes a duplicate. |
| `paste-height` | Paste Height |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-height-separately` | Paste Height Separately |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-in-place` | Paste In Place | <primary><alt>v | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `paste-on-page` | Paste On Page |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-path-effect` | Paste Path Effect | ampersand, <primary>7 | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-size` | Paste Size |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-size-separately` | Paste Size Separately |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-style` | Paste Style | <primary><shift>v | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `paste-width` | Paste Width |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `paste-width-separately` | Paste Width Separately |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-break-apart` | Break Apart | <primary><shift>k | parity | Break Apart splits a path into its subpaths. The saved drawing matches desktop Inkscape 1.5. |
| `path-combine` | Combine | <primary>k | parity | Combine joins the selected paths. The saved drawing matches desktop Inkscape 1.5. |
| `path-cut` | Cut Path | <primary><alt>slash, <primary><alt><shift>slash | parity | Cut Path splits the bottom path and removes the fill. The saved drawing matches desktop Inkscape 1.5. |
| `path-difference` | Difference | <primary>minus, <primary><shift>minus, <primary>underscore, <primary><shift>underscore, <primary>KP_Subtract | parity | Difference subtracts the top object from the bottom object. The saved drawing matches desktop Inkscape 1.5. |
| `path-division` | Division | <primary>slash, <primary><shift>slash, <primary>KP_Divide | parity | Division cuts the bottom object with the top object. The saved drawing matches desktop Inkscape 1.5. |
| `path-effect-parameter-next` | Next path effect parameter | <alt><shift>7 | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-exclusion` | Exclusion | <primary>asciicircum, <primary><shift>asciicircum | parity | Exclusion keeps the non-overlapping parts. The saved drawing matches desktop Inkscape 1.5. |
| `path-fill-between-paths` | Fill between paths |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-flatten` |  | <shift>f | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-fracture` | Fracture | <shift><alt>f | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-inset` | Inset | <primary>parenleft, <primary><shift>parenleft, <primary>9, <primary><shift>9 | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-inset-screen` | Inset Screen | <alt>parenleft, <primary><alt>parenleft | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-intersection` | Intersection | <primary>asterisk, <primary><shift>asterisk, <primary>KP_Multiply | parity | Intersection keeps the overlap. The saved drawing matches desktop Inkscape 1.5. |
| `path-offset` | Offset | <primary>parenright, <primary><shift>parenright, <primary>0, <primary><shift>0 | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-offset-dynamic` | Dynamic Offset | <primary>j | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-offset-linked` | Linked Offset | <primary><alt>j | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-offset-screen` | Offset Screen | <alt>parenright, <primary><alt>parenright | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-reverse` | Reverse |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-simplify` | Simplify | <primary>l | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-split` | Split Apart | <primary><shift><alt>k | not started | Listed in the action catalog. The command is not implemented yet. |
| `path-union` | Union | <primary>plus, <primary><shift>plus, <primary>KP_Add | parity | Union keeps the bottom object id and style. The saved drawing matches desktop Inkscape 1.5. |
| `pattern-to-object` | Pattern to Objects | <alt><shift>i | not started | Listed in the action catalog. The command is not implemented yet. |
| `preferences` | Open Preferences | <primary><shift>p, <Meta>comma | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `prune-inkscape-namespaces` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `prune-proprietary-namespaces` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `query-all` | Query All |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `query-height` | Query Height |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `query-pages` | Query Pages |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `query-width` | Query Width |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `query-x` | Query X |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `query-y` | Query Y |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `quit` | Quit | <primary>q | not started | Listed in the action catalog. The command is not implemented yet. |
| `quit-immediate` | Quit Immediately |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `redo` |  |  | simplified | Redo button, Edit menu, Ctrl+Shift+Z, Ctrl+Y. |
| `refresh-user-extensions` | Refresh User Extensions |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `remove-all-transforms` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `remove-marker-context-paint` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `remove-path-effect` | Remove Path Effect |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `reverse-auto-start-markers` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `save-preferences` | Save preferences |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `select-all` | Select All Objects | <primary>a | simplified | Ctrl+A selects objects in the current layer. |
| `select-all-layers` | Select All in All Layers | <primary><alt>a | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-clear` | Clear Selection |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-invert` | Invert Selection | exclam, <shift>exclam | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-invert-all` | Invert in All Layers | <alt>exclam, <shift><alt>exclam | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-list` | List Selection |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `select-none` | Deselect | Escape | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-original` | Select Original | <shift>d | not started | Listed in the action catalog. The command is not implemented yet. |
| `select-same-fill` | Fill Color |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-same-fill-and-stroke` | Fill and Stroke |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-same-object-type` | Object Type | <shift><alt>a | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-same-stroke-color` | Stroke Color |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `select-same-stroke-style` | Stroke Style |  | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `selection-bottom` | Lower to Bottom | End, KP_End | parity | Lower to Bottom moves the selection to the bottom. The saved drawing matches desktop Inkscape 1.5. |
| `selection-group` |  | <primary>g, <primary><shift>u | parity | Group wraps the selection. The saved drawing matches desktop Inkscape 1.5. |
| `selection-group-enter` | Enter Group |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-group-exit` | Exit Group |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-hide` | Hide selection |  | parity | Hide selection hides the selected objects. The saved drawing matches desktop Inkscape 1.5. |
| `selection-link` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-lock` | Lock selection |  | parity | Lock selection locks the selected objects. The saved drawing matches desktop Inkscape 1.5. |
| `selection-lower` | Lower | Page_Down, KP_Page_Down | parity | Lower moves the selection down one step. The saved drawing matches desktop Inkscape 1.5. |
| `selection-make-bitmap-copy` | Make a Bitmap Copy | <alt>b | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-move-to-layer` | Move Selection to Layer... |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-move-to-layer-above` | Move Selection to Layer Above | <shift>Page_Up, <shift>KP_Page_Up | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `selection-move-to-layer-below` | Move Selection to Layer Below | <shift>Page_Down, <shift>KP_Page_Down | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `selection-raise` | Raise | Page_Up, KP_Page_Up | parity | Raise moves the selection up one step. The saved drawing matches desktop Inkscape 1.5. |
| `selection-stack-down` | Move down the Stack |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-stack-up` | Move up the Stack |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-top` | Raise to Top | Home, KP_Home | parity | Raise to Top moves the selection to the top. The saved drawing matches desktop Inkscape 1.5. |
| `selection-ungroup` | Ungroup | <primary><shift>g, <primary>u | parity | Ungroup releases the group. The saved drawing matches desktop Inkscape 1.5. |
| `selection-ungroup-pop` | Pop Selected Objects out of Group |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `selection-unhide` | Unhide selection |  | parity | Unhide selection shows the selected objects. The saved drawing matches desktop Inkscape 1.5. |
| `selection-unhide-below` | Unhide descendents |  | parity | Unhide descendents shows hidden items in the selection. The saved drawing matches desktop Inkscape 1.5. |
| `selection-unlock` | Unlock selection |  | parity | Unlock selection unlocks the selected objects. The saved drawing matches desktop Inkscape 1.5. |
| `selection-unlock-below` | Unlock descendents |  | parity | Unlock descendents unlocks items in the selection. The saved drawing matches desktop Inkscape 1.5. |
| `set-inkscape-version` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `set-svg-version-1` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `set-svg-version-2` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `swap-fill-and-stroke` | Swap fill and stroke | <Shift>x | parity | Swap fill and stroke exchanges the selection colors. The saved drawing matches desktop Inkscape 1.5. |
| `system-data-directory` | System Directory |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tab-next` | Next Tab | <ctrl>Tab | not started | Listed in the action catalog. The command is not implemented yet. |
| `tab-previous` | Previous Tab | <ctrl><shift>Tab | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-convert-to-glyphs` | Convert to Glyphs |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-convert-to-regular` | Convert to Text |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-flow-into-frame` | Flow into Frame | <alt>w | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-flow-subtract-frame` | Set Subtraction Frames |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-put-on-path` | Put on Path |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-remove-from-path` | Remove from Path |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-select-by-font` | Select text by Font |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-unflow` | Unflow | <alt><shift>w | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-unflow-and-keep-shape` | Unflow and Keep Shape |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `text-unkern` | Remove Manual Kerns |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-grow` | Enter positive or negative number to grow/shrink selection |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-grow-screen` | Enter positive or negative number to grow or shrink selection relative to zoom level | <alt>period, <alt>greater, <alt>comma, <alt>less | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-grow-step` | Enter positive or negative number to grow or shrink selection relative to preference step value | period, greater, comma, less | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `transform-reapply` | Reapply Transforms | <primary><alt>t | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-remove` | Remove Transforms | <shift><alt>t | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-rotate` | Enter angle (in degrees) for clockwise rotation | <primary>bracketright, <primary>bracketleft | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `transform-rotate-screen` | Rotate Screen | <alt>bracketright, <alt>bracketleft | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-rotate-step` | Rotate Step | bracketright, bracketleft | not started | Listed in the action catalog. The command is not implemented yet. |
| `transform-scale` | Enter scaling factor, e.g. 1.5 | <primary>period, <primary>greater, <primary>comma, <primary>less | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `transform-translate` | Enter two comma-separated numbers, e.g. 50,-2.5 |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-advanced` | Inkscape: Advanced |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-basic` | Inkscape: Basic |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-calligraphy` | Inkscape: Calligraphy |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-design` | Elements of Design |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-interpolate` | Inkscape: Interpolate |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-shapes` | Inkscape: Shapes |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-tips` | Tips and Tricks |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-tracing` | Inkscape: Tracing |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `tutorial-tracing-pixelart` | Inkscape: Tracing Pixel Art |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `undo` |  |  | simplified | Undo button, Edit menu, Ctrl+Z. |
| `unhide-all` | Unhide All |  | parity | Unhide All shows hidden objects. The saved drawing matches desktop Inkscape 1.5. |
| `unlock-all` | Unlock All |  | parity | Unlock All unlocks locked objects. The saved drawing matches desktop Inkscape 1.5. |
| `user-data-directory` | User Directory |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `vacuum-defs` |  |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `view-focus-toggle` | Focus Mode | <shift>F11 | not started | Listed in the action catalog. The command is not implemented yet. |
| `view-full-screen-focus` | Fullscreen & Focus Mode | <primary>F11 | not started | Listed in the action catalog. The command is not implemented yet. |
| `view-fullscreen` | Fullscreen | F11, <ctrl><meta>f | simplified | Listed in the action catalog. Uses the existing simplified command. Not desktop parity. |
| `window-close` | Window Close |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-crash` | Force Crash |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-new` | Duplicate Window |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-next` | Next Window | <meta>grave | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-open` | Window Open |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-previous` | Previous Window |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-query-geometry` | Window Query Geometry |  | not started | Listed in the action catalog. The command is not implemented yet. |
| `window-set-geometry` | Window Set Geometry |  | not started | Listed in the action catalog. The command is not implemented yet. |

Action count: 349.

## Default shortcuts

| Keys | Action | Status |
|---|---|---|
| f | `tool.all.quick-preview` | not started | Shortcut is bound. The command is not implemented yet. |
| q | `tool.all.quick-zoom` | not started | Shortcut is bound. The command is not implemented yet. |
| space | `tool.all.quick-pan` | simplified | Hold Space and drag to pan. |
| <shift>l | `tool.pen.to-line` | not started | Shortcut is bound. The command is not implemented yet. |
| <shift>u | `tool.pen.to-curve` | not started | Shortcut is bound. The command is not implemented yet. |
| <shift>g | `tool.pen.to-guides` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>x, <alt>X | `tool.all.focus-first-widget` | not started | Shortcut is bound. The command is not implemented yet. |
| <Shift>v | `app.inkscape-version` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>a | `win.dialog-open('AlignDistribute')` | simplified | Opens the simplified Align and Distribute dialog. |
|  | `win.dialog-open('Clonetiler')` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary><shift>d | `win.dialog-open('DocumentProperties')` | simplified | Opens the simplified Document Properties dialog. |
| <primary><shift>e | `win.dialog-open('Export')` | simplified | Opens the simplified Export dialog. |
| <primary><shift>f | `win.dialog-open('FillStroke')` | simplified | Opens the simplified Fill and Stroke dialog. |
|  | `win.dialog-open('FilterEffects')` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| <primary>f | `win.dialog-open('Find')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.dialog-open('IconPreview')` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.dialog-open('Input')` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>ampersand, <primary><shift>7 | `win.dialog-open('LivePathEffect')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.dialog-open('Memory')` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.dialog-open('Messages')` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.dialog-open('ObjectAttributes')` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary><shift>o | `win.dialog-open('ObjectProperties')` | simplified | Opens the simplified Object Properties dialog. |
| <primary><shift>l | `win.dialog-open('Objects')` | simplified | Opens the simplified Layers and Objects dialog. |
| <primary><shift>p, <Meta>comma | `app.preferences` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>q | `win.dialog-open('Selectors')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>k | `win.dialog-open('Spellcheck')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.dialog-open('SVGFonts')` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>w | `win.dialog-open('Swatches')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>y | `win.dialog-open('Symbols')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>t | `win.dialog-open('Text')` | simplified | Opens the simplified Text and Font dialog. |
| <alt><shift>b | `win.dialog-open('Trace')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>m | `win.dialog-open('Transform')` | simplified | Opens the simplified Transform dialog. |
| <primary><shift>h | `win.dialog-open('UndoHistory')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><shift>x | `win.dialog-open('XMLEditor')` | simplified | Opens the simplified XML Editor dialog. |
| F12 | `win.dialog-toggle` | simplified | Hides or shows dialogs. |
| s, F1 | `win.tool-switch('Select')` | simplified | S and F1 switch to the simplified Select tool. |
|  | `win.tool-toggle('Select')` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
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
|  | `win.tool-switch('Mesh')` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| d, F7 | `win.tool-switch('Dropper')` | simplified | D and F7 switch to the simplified Dropper tool. |
| u, <shift>F7 | `win.tool-switch('PaintBucket')` | simplified | U switches to the simplified Paint Bucket tool. |
| w, <shift>F2 | `win.tool-switch('Tweak')` | simplified | W switches to the simplified Tweak tool. |
| a, <shift>F3 | `win.tool-switch('Spray')` | simplified | A switches to the simplified Spray tool. |
| <shift>e | `win.tool-switch('Eraser')` | simplified | Shift+E switches to the simplified Eraser tool. |
| o, <primary>F2 | `win.tool-switch('Connector')` | simplified | O switches to the simplified Connector tool. |
|  | `win.tool-switch('LPETool')` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| z, F3 | `win.tool-switch('Zoom')` | simplified | Z and F3 switch to the simplified Zoom tool. |
| m | `win.tool-switch('Measure')` | simplified | M switches to the simplified Measure tool. |
|  | `win.tool-switch('Pages')` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| percent | `win.snap-global-toggle` | simplified | % toggles snapping. |
|  | `win.snap-grid` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.snap-node-category` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>n | `app.document-new` | simplified | Ctrl+N starts a blank drawing. |
| <primary><alt>n | `app.document-dialog-templates` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>o | `app.document-open` | simplified | Ctrl+O opens an SVG file. |
|  | `win.document-revert` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>s | `win.document-save` | simplified | Ctrl+S downloads SVG. |
| <primary><shift>s | `win.document-save-as` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><shift><alt>s | `win.document-save-copy` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>i | `win.document-import` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>p | `win.document-print` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.document-cleanup` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>w | `win.document-close` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>q | `app.quit` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>z | `doc.undo` | simplified | Ctrl+Z undoes. |
| <primary><shift>z, <primary>y | `doc.redo` | simplified | Ctrl+Shift+Z and Ctrl+Y redo. |
| <primary>x, <shift>Delete | `app.cut` | simplified | Ctrl+X cuts. Not the full Inkscape clipboard. |
| <primary>c, <primary>Insert | `app.copy` | simplified | Ctrl+C copies. Not the full Inkscape clipboard. |
| <primary>v, <shift>Insert | `win.paste` | simplified | Ctrl+V pastes a duplicate. |
| <primary><shift>v | `app.paste-style` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>v | `win.paste-in-place` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `app.paste-size` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.paste-width` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.paste-height` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.paste-size-separately` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.paste-width-separately` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.paste-height-separately` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>d | `app.duplicate` | parity | Duplicate copies the selection in place. The saved drawing matches desktop Inkscape 1.5. |
| <primary><alt>d | `app.duplicate-transform` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>d | `app.clone` | parity | Create Clone adds a linked copy of the selection. The saved drawing matches desktop Inkscape 1.5. |
| <alt><shift>d | `app.clone-unlink` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.clone-unlink-recursively` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.clone-link` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.clone-link-lpe` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <shift>d | `app.select-original` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>b | `app.selection-make-bitmap-copy` | not started | Shortcut is bound. The command is not implemented yet. |
| Delete, KP_Delete, BackSpace | `app.delete` | parity | Delete removes the selection. The saved drawing matches desktop Inkscape 1.5. |
| <primary><shift>r | `app.page-fit-to-selection` | not started | Shortcut is bound. The command is not implemented yet. |
| <Shift>x | `app.swap-fill-and-stroke` | parity | Swap fill and stroke exchanges the selection colors. The saved drawing matches desktop Inkscape 1.5. |
| <primary>a | `win.select-all` | simplified | Ctrl+A selects objects in the current layer. |
| <primary><alt>a | `win.select-all-layers` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.select-same-fill-and-stroke` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.select-same-fill` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.select-same-stroke-style` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| <shift><alt>a | `win.select-same-object-type` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| exclam, <shift>exclam | `win.select-invert` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <alt>exclam, <shift><alt>exclam | `win.select-invert-all` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| Escape | `win.select-none` | simplified | Escape clears the selection. |
| plus, equal, KP_Add | `win.canvas-zoom-in` | simplified | + zooms in. |
| minus, underscore, KP_Subtract | `win.canvas-zoom-out` | simplified | − zooms out. |
| 1, KP_1 | `win.canvas-zoom-1-1` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| 2, KP_2 | `win.canvas-zoom-1-2` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-zoom-2-1` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| 3, KP_3 | `win.canvas-zoom-selection` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| 4, KP_4 | `win.canvas-zoom-drawing` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| 5, KP_5 | `win.canvas-zoom-page` | simplified | 5 fits the page. |
| 6, <primary>e, KP_6 | `win.canvas-zoom-page-width` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| 7, KP_7 | `win.canvas-transform-toggle` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <alt>7, <alt>KP_7 | `win.canvas-transform-save` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary>4, <primary>KP_4 | `win.canvas-zoom-center-page` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| grave, KP_8 | `win.canvas-zoom-prev` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| asciitilde, KP_9 | `win.canvas-zoom-next` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-rotate-cw` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-rotate-ccw` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-rotate-reset` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-rotate-lock` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-flip-horizontal` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-flip-vertical` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-flip-reset` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-display-mode(0)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-display-mode(1)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-display-mode(2)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-display-mode(3)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-display-mode(4)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>5, <primary>KP_5 | `win.canvas-display-mode-cycle` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.canvas-display-mode-toggle` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.canvas-split-mode(0)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>6, <primary>KP_6 | `win.canvas-split-mode(1)` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>6, <alt>KP_6 | `win.canvas-split-mode(2)` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>5, <alt>KP_5 | `win.canvas-color-mode` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.canvas-color-manage` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <shift>numbersign, numbersign | `doc.show-grids` | simplified | # toggles the page grid. |
| <shift>bar, bar | `doc.show-all-guides` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `doc.lock-all-guides` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-commands-bar` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-snap-controls-bar` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-tool-control-bar` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-toolbox` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| <primary>r | `win.canvas-rulers` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary>b | `win.canvas-scroll-bars` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <shift><alt>p | `win.canvas-palette` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.canvas-statusbar` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| question | `win.canvas-command-palette` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.window-previous` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <meta>grave | `win.window-next` | not started | Shortcut is bound. The command is not implemented yet. |
| <ctrl><shift>Tab | `win.tab-previous` | not started | Shortcut is bound. The command is not implemented yet. |
| <ctrl>Tab | `win.tab-next` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.window-new` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| F11, <ctrl><meta>f | `win.view-fullscreen` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary>F11 | `win.view-full-screen-focus` | not started | Shortcut is bound. The command is not implemented yet. |
| <shift>F11 | `win.view-focus-toggle` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><shift>n | `win.layer-new` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-new-above` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.layer-rename` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-hide-toggle` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-lock-toggle` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
| <primary>Page_Up, <primary>KP_Page_Up | `win.layer-previous` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary>Page_Down, <primary>KP_Page_Down | `win.layer-next` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <shift>Page_Up, <shift>KP_Page_Up | `win.selection-move-to-layer-above` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <shift>Page_Down, <shift>KP_Page_Down | `win.selection-move-to-layer-below` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
|  | `win.selection-move-to-layer` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary><shift>Home, <primary><shift>KP_Home | `win.layer-top` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><shift>Page_Up, <primary><shift>KP_Page_Up | `win.layer-raise` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><shift>Page_Down, <primary><shift>KP_Page_Down | `win.layer-lower` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><shift>End, <primary><shift>KP_End | `win.layer-bottom` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.layer-duplicate` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-delete` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-hide-all` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.layer-unhide-all` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.layer-hide-toggle` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-hide-toggle-others` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.layer-lock-all` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.layer-unlock-all` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `win.layer-lock-toggle` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.layer-lock-toggle-others` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>g, <primary><shift>u | `app.selection-group` | parity | Group wraps the selection. The saved drawing matches desktop Inkscape 1.5. |
| <primary><shift>g, <primary>u | `app.selection-ungroup` | parity | Ungroup releases the group. The saved drawing matches desktop Inkscape 1.5. |
|  | `app.selection-ungroup-pop` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.selection-lock` | parity | Lock selection locks the selected objects. The saved drawing matches desktop Inkscape 1.5. |
|  | `app.unlock-all` | parity | Unlock All unlocks locked objects. The saved drawing matches desktop Inkscape 1.5. |
|  | `app.selection-hide` | parity | Hide selection hides the selected objects. The saved drawing matches desktop Inkscape 1.5. |
|  | `app.unhide-all` | parity | Unhide All shows hidden objects. The saved drawing matches desktop Inkscape 1.5. |
| <primary>m | `app.object-set-clip` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><alt>m | `app.object-set-inverse-clip` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>m | `app.object-release-clip` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.object-set-mask` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.object-set-inverse-mask` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.object-release-mask` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <alt>i | `app.object-to-pattern` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt><shift>i | `app.pattern-to-object` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.object-to-marker` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <shift>g | `app.object-to-guides` | not started | Shortcut is bound. The command is not implemented yet. |
| Home, KP_Home | `app.selection-top` | parity | Raise to Top moves the selection to the top. The saved drawing matches desktop Inkscape 1.5. |
| Page_Up, KP_Page_Up | `app.selection-raise` | parity | Raise moves the selection up one step. The saved drawing matches desktop Inkscape 1.5. |
| Page_Down, KP_Page_Down | `app.selection-lower` | parity | Lower moves the selection down one step. The saved drawing matches desktop Inkscape 1.5. |
| End, KP_End | `app.selection-bottom` | parity | Lower to Bottom moves the selection to the bottom. The saved drawing matches desktop Inkscape 1.5. |
| h | `app.object-flip-horizontal` | parity | Flip Horizontal mirrors the selection. The saved drawing matches desktop Inkscape 1.5. |
| v | `app.object-flip-vertical` | parity | Flip Vertical mirrors the selection. The saved drawing matches desktop Inkscape 1.5. |
| <primary><alt>1, <primary><alt>KP_1 | `app.object-align('vcenter pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>2, <primary><alt>KP_2 | `app.object-align('bottom pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>4, <primary><alt>KP_4 | `app.object-align('left pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>5, <primary><alt>KP_5 | `app.object-align('hcenter vcenter pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>6, <primary><alt>KP_6 | `app.object-align('right pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>7, <primary><alt>KP_7 | `app.object-align('hcenter pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary><alt>8, <primary><alt>KP_8 | `app.object-align('top pref')` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <shift><alt>t | `app.transform-remove` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><alt>t | `app.transform-reapply` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>period, <primary>greater | `app.transform-scale(2.0)` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary>comma, <primary>less | `app.transform-scale(0.5)` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| period, greater | `app.transform-grow-step(1.0)` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| comma, less | `app.transform-grow-step(-1.0)` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <alt>period, <alt>greater | `win.transform-grow-screen(2.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>comma, <alt>less | `win.transform-grow-screen(-2.0)` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.transform-grow-screen(2.0)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.transform-grow-screen(-2.0)` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <primary>bracketright | `app.transform-rotate(90.0)` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| <primary>bracketleft | `app.transform-rotate(-90.0)` | simplified | Shortcut is bound. Uses the existing simplified command. Not desktop parity. |
| bracketright | `app.transform-rotate-step(180.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| bracketleft | `app.transform-rotate-step(-180.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>bracketright | `win.transform-rotate-screen(1.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>bracketleft | `win.transform-rotate-screen(-1.0)` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.unhide-all` | parity | Unhide All shows hidden objects. The saved drawing matches desktop Inkscape 1.5. |
|  | `win.unlock-all` | parity | Unlock All unlocks locked objects. The saved drawing matches desktop Inkscape 1.5. |
| <primary><shift>c | `app.object-to-path` | parity | Object to Path converts the selection. The saved drawing matches desktop Inkscape 1.5. |
| <primary><alt>c | `app.object-stroke-to-path` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>plus, <primary><shift>plus, <primary>KP_Add | `app.path-union` | parity | Union keeps the bottom object id and style. The saved drawing matches desktop Inkscape 1.5. |
| <primary>minus, <primary><shift>minus, <primary>underscore, <primary><shift>underscore, <primary>KP_Subtract | `app.path-difference` | parity | Difference subtracts the top object from the bottom object. The saved drawing matches desktop Inkscape 1.5. |
| <primary>asterisk, <primary><shift>asterisk, <primary>KP_Multiply | `app.path-intersection` | parity | Intersection keeps the overlap. The saved drawing matches desktop Inkscape 1.5. |
| <primary>asciicircum, <primary><shift>asciicircum | `app.path-exclusion` | parity | Exclusion keeps the non-overlapping parts. The saved drawing matches desktop Inkscape 1.5. |
| <primary>slash, <primary><shift>slash, <primary>KP_Divide | `app.path-division` | parity | Division cuts the bottom object with the top object. The saved drawing matches desktop Inkscape 1.5. |
| <primary><alt>slash, <primary><alt><shift>slash | `app.path-cut` | parity | Cut Path splits the bottom path and removes the fill. The saved drawing matches desktop Inkscape 1.5. |
| <primary>k | `app.path-combine` | parity | Combine joins the selected paths. The saved drawing matches desktop Inkscape 1.5. |
| <primary><shift>k | `app.path-break-apart` | parity | Break Apart splits a path into its subpaths. The saved drawing matches desktop Inkscape 1.5. |
| <primary><shift><alt>k | `app.path-split` | not started | Shortcut is bound. The command is not implemented yet. |
| <shift><alt>f | `app.path-fracture` | not started | Shortcut is bound. The command is not implemented yet. |
| <shift>f | `app.path-flatten` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>parenleft, <primary><shift>parenleft, <primary>9, <primary><shift>9 | `app.path-inset` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>parenright, <primary><shift>parenright, <primary>0, <primary><shift>0 | `app.path-offset` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>parenleft | `win.path-inset-screen( 1.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>parenright | `win.path-offset-screen( 1.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><alt>parenleft | `win.path-inset-screen(10.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><alt>parenright | `win.path-offset-screen(10.0)` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>j | `win.path-offset-dynamic` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary><alt>j | `win.path-offset-linked` | not started | Shortcut is bound. The command is not implemented yet. |
| <primary>l | `app.path-simplify` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `win.path-reverse` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| ampersand, <primary>7 | `app.paste-path-effect` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.remove-path-effect` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <alt><shift>7 | `win.path-effect-parameter-next` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt>w | `app.text-flow-into-frame` | not started | Shortcut is bound. The command is not implemented yet. |
| <alt><shift>w | `app.text-unflow` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.text-put-on-path` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.text-remove-from-path` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.text-convert-to-regular` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `app.text-unkern` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.inkscape.text.uppercase` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.inkscape.text.lowercase` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.inkscape.text.title_case` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.ekips.filter.interp.ekips` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.ekips.filter.interp.noprefs` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.ekips.filter.perspective.ekips` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
|  | `org.ekips.filter.motion.ekips` | not started | This Inkscape shortcut row has no default key. The command is not implemented yet. |
| <alt>q | `app.last-effect` | not started | Shortcut is bound. The command is not implemented yet. |
| <shift><alt>q | `app.last-effect-pref` | not started | Shortcut is bound. The command is not implemented yet. |
|  | `app.about` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.help-url-manual` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.help-url-beginners-guide` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.help-url-keys` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |
|  | `win.help-url-inkex` | simplified | This Inkscape shortcut row has no default key. Uses the existing simplified command. Not desktop parity. |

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
| Snapping | simplified | Snap bar can snap to grids, guides, bounding boxes, and the page. Not Inkscape's full snap engine. |
| Guides | simplified | Drag guides from the rulers. Show, hide, create around the page, and delete. |
| Grids | simplified | Rectangular page grid with spacing in Document Properties. |
| SVG output identical to desktop Inkscape | not started | Combined editor writes SVG that desktop Inkscape can open. That is not identity. |
| Layout matching Inkscape | simplified | Combined editor has menus, toolbox, rulers, dock, floating panels, palette, and status bar. It is not the GTK window. |

