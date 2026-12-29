# Inkscape Web + Vector MCP

This project is a vector drawing editor that runs in a web browser. A matching MCP server is planned later so other tools can make the same drawings.

It is based on [Inkscape](https://inkscape.org/), the free desktop vector editor. Inkscape is a trademark of its owners. This project is not the official Inkscape application.

## What you can do now

Open the editor in a browser and:

- Use all 26 Inkscape tools, including Select, Node, Rectangle, Ellipse, Star, Pen, Pencil, Text, Zoom, and the rest of the toolbox
- Select, move, scale, and rotate objects
- Edit path nodes
- Change fill and stroke
- Use layers and change stacking order
- Undo and redo
- Zoom and pan
- Snap to the grid, guides, object boxes, and the page
- Drag guides from the rulers, and turn the page grid on or off
- Combine shapes with Union, Difference, Intersection, and the other Path menu booleans
- Open dialogs such as Fill and Stroke, Layers and Objects, Align and Distribute, Transform, Export, and Document Properties
- Trace a picture into paths with Path → Trace Bitmap, including colour scans, pixel art, and SIOX
- Run some Inkscape Python extensions from Extensions → Extension Gallery
- Open and save SVG files that Inkscape can open
- Export PNG and SVG
- Use an Inkscape-like window: menus, toolbox, rulers, right-hand dialog dock, floating panels, colour palette, and status bar

The drawing area uses WebGPU when the browser can present it, and WebGL2 otherwise. Large drawings are drawn in tiles so panning can reuse work that did not change. The editor runs entirely in the browser. Your files stay on your computer.

The tools and dialogs do real work. They are not yet one-for-one copies of desktop Inkscape. See [`docs/PARITY.md`](docs/PARITY.md) for the honest match counts.

## How to try the editor

You do not need to compile anything for a normal try. The browser engine is already built in `web/engine/`.

1. Open a terminal in this repository.
2. Run:

```bash
bash scripts/serve.sh
```

3. Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/) in Chrome, Firefox, or Edge.

Any static file host also works. Point it at the `web/` folder.

### First drawing

1. Click the rectangle tool and drag on the white page.
2. Click the ellipse tool and drag a second shape so it overlaps the first.
3. Press **S** for Select, then click one shape and Shift-click the other.
4. Click **Union**. The two shapes become one path.
5. Open **Object → Align and Distribute** and try an align button.
6. Tick **Page grid** on the snap bar. Drag a guide down from the top ruler.
7. Click **Save** to download the file. You can open that file in desktop Inkscape.

A sample file is in `web/samples/two-rects.svg`. Use **Open** to load it.

### Trace a picture

1. Open **Path → Trace Bitmap**.
2. Click **Choose File** and pick a PNG or JPEG. A sample picture is `web/samples/trace-test.png`.
3. Leave **Colours** selected, or choose **Brightness cutoff**.
4. Click **OK**. The picture becomes paths you can select and edit with the Node tool.

### Run an extension

1. Open `web/samples/two-rects.svg`.
2. Select the red rectangle.
3. Open **Extensions → Extension Gallery**.
4. Click **Brighter**. The red rectangle should become a lighter red.
5. Click **Desktop Cutting Plotter R14** to download a DXF file.

Python extensions run in the browser on your machine. The first run loads Python, which can take a little while.

### Useful controls

- Mouse wheel zooms. Hold Space and drag to pan.
- Tool keys match Inkscape where this build can: **S** Select, **R** Rectangle, **E** Ellipse, **B** Pen, **P** Pencil, **T** Text, **Z** Zoom.
- The node tool lets you drag path points.
- **Undo** is Ctrl+Z. **Duplicate** is Ctrl+D. **Group** is Ctrl+G.
- Drag a dialog tab off the right dock to float it. Drag the floating window back onto the dock to attach it.
- Use the icon strip on the far right, or the **Object** menu, to open dialogs such as Align and Distribute, Transform, and XML Editor.
- **F12** hides or shows the dialogs.
- Click a colour on the bottom palette to set fill. Shift-click sets stroke.
- **View → Reset Window Layout** puts the docks back to the starting arrangement.
- The status line at the bottom says whether the page is using WebGPU or WebGL2.

## How to rebuild the browser engine

Only needed if you change the C++ engine.

1. Install Emscripten 7.0.5.
2. Run:

```bash
source /path/to/emsdk/emsdk_env.sh
bash scripts/build-wasm-deps.sh
bash scripts/build-wasm.sh
```

## What comes from Inkscape

Path Union, Difference, and Intersection use Inkscape's livarot boolean code and lib2geom, compiled to WebAssembly. The document engine and web screens are new code written for this project. The window layout copies Inkscape's docks and floating dialogs in the browser. Desktop Inkscape's GTK windows are not used.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the plan, [`docs/PARITY.md`](docs/PARITY.md) for the Inkscape checklist and current match counts, [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) for measured timings, and [`third_party/NOTICE.md`](third_party/NOTICE.md) for the vendored Inkscape files.

## License

This repository is licensed under the **GNU General Public License, version 3 or later**. The full license text is in [`LICENSE`](LICENSE).

Inkscape-derived files keep their original copyright notices and stay under the GPL.

## Credit

Inkscape is developed by the Inkscape project: [https://inkscape.org/](https://inkscape.org/)  
Source: [https://gitlab.com/inkscape/inkscape](https://gitlab.com/inkscape/inkscape)
