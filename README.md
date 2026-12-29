# Inkscape Web + Vector MCP

This project is a vector drawing editor that runs in a web browser. A matching MCP server is planned later so other tools can make the same drawings.

It is based on [Inkscape](https://inkscape.org/), the free desktop vector editor. Inkscape is a trademark of its owners. This project is not the official Inkscape application.

## What you can do now

Open the editor in a browser and:

- Draw rectangles, ellipses, stars, polygons, pen paths, and text
- Select, move, scale, and rotate objects
- Edit path nodes
- Change fill and stroke
- Use layers and change stacking order
- Undo and redo
- Zoom and pan
- Combine shapes with Union, Difference, and Intersection
- Open and save SVG files that Inkscape can open
- Export the drawing from the **Export** button

The editor runs entirely in the browser. Your files stay on your computer. Export happens in the browser. The editor does not send drawings to the MCP server to export them.

## MCP server

The MCP server lets another program make the same kind of drawing. It uses the same WebAssembly drawing engine as the editor.

1. Install Node.js 22 or newer, and Chrome or Chromium.
2. In the `mcp` folder, run `npm install`.
3. Choose a private token. Do not commit it.
4. Start the server:

```bash
export MCP_TOKEN='choose-a-private-token'
bash scripts/run-mcp.sh
```

The server listens on `http://127.0.0.1:3333/mcp`. Every request needs the header `Authorization: Bearer` followed by your token.

A Docker image for the MCP server is in `Dockerfile`. Pass the token when the container starts. Do not put the token in the image.

The MCP server can list export formats with `list_export_formats` and write a file with `export`. Vector formats use the same export code as the editor. Raster formats on the server are pictures of the SVG made by the shared engine, drawn in headless Chrome because Node has no canvas. The browser editor still makes those pictures itself. Desktop Inkscape is not used as a fallback.

## Export

The format list comes from current Inkscape source: internal output extensions and `share/extensions` files that declare an output. Inkscape also exposes export options such as DPI, width, height, area (page, drawing, selection, or a custom box), background color, PDF version, PostScript level, text-to-path, and page bleed.

These formats work in the browser editor and on the MCP server:

- Inkscape SVG, plain SVG, optimized SVG
- Compressed Inkscape SVG and compressed plain SVG
- PNG, optimized PNG, JPEG, WebP, TIFF, GIF
- PDF 1.4 or 1.5, PDF 2.0, Scribus-style PDF with bleed, PostScript, Encapsulated PostScript
- PDF, PostScript, or EPS together with a LaTeX text file, packed as a zip
- AutoCAD DXF R14 and R12, HPGL
- POV-Ray, OpenDocument drawing, LaTeX with PSTricks
- HTML 5 canvas, Flash XML Graphics, Microsoft XAML
- Enhanced Metafile, Windows Metafile
- Synfig Animation
- Layers as separate SVG (tar), compressed SVG with media (zip), JessyInk layer zip
- GIMP Palette, GIMP XCF

XAML is a separate Inkscape output. It lives in the XAML extension submodule, which is why a first look at `share/extensions/*.inx` can miss it. The command-line help still names xaml.

PDF, PostScript, and EPS plus LaTeX are not separate Save-dialog file types. They are the same PDF, PS, or EPS outputs with the LaTeX text option. Inkscape writes a companion `*_tex` file next to the drawing. The browser download packs both files into one zip.

Optimized PNG is a real PNG. Inkscape then runs optipng; that extra program is not in the browser. PDF 2.0 is written here without CapyPDF. The Scribus PDF is a PDF with bleed and title; Scribus itself is not run, and colors stay RGB. XCF is written from the drawing pixels; GIMP is not run.

Every format above was exported from a sample drawing and checked.

On the editor, click **Export**, choose a format and options, then download. The file is made in your browser.

On MCP, call `export` with a `format` argument. Options include `area`, `dpi`, `width`, `height`, `background`, `pdfVersion`, `psLevel`, `textToPath`, `bleed`, and `quality`.

Text-to-path is accepted because Inkscape exposes it. This engine cannot outline fonts yet, so text stays text and the export result includes a warning. TIFF is written without the extra compression choices Inkscape offers. GIF is one frame of the current page.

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

1. Click **Rect** and drag on the white page.
2. Click **Ellipse** and drag a second shape so it overlaps the first.
3. Click **Select**, then click one shape and Shift-click the other.
4. Click **Union**. The two shapes become one path.
5. Click **Save SVG** to download the file. You can open that file in desktop Inkscape.

A sample file is in `web/samples/two-rects.svg`. Use **Open SVG** to load it.

### Useful controls

- Mouse wheel zooms. Hold Space and drag to pan.
- **Nodes** lets you drag path points.
- **Undo** is Ctrl+Z.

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

Path Union, Difference, and Intersection use Inkscape's livarot boolean code and lib2geom, compiled to WebAssembly. The document engine and web screens are new code written for this project. Desktop Inkscape's GTK windows are not used.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the plan, and [`third_party/NOTICE.md`](third_party/NOTICE.md) for the vendored Inkscape files.

## License

This repository is licensed under the **GNU General Public License, version 3 or later**. The full license text is in [`LICENSE`](LICENSE).

Inkscape-derived files keep their original copyright notices and stay under the GPL.

## Credit

Inkscape is developed by the Inkscape project: [https://inkscape.org/](https://inkscape.org/)  
Source: [https://gitlab.com/inkscape/inkscape](https://gitlab.com/inkscape/inkscape)
