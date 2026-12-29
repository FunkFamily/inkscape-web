# Inkscape Web + Vector MCP

## Quick start (Docker)

You need Docker with Compose. After these steps, the editor and the drawing server both run on your computer.

1. Open a terminal in this repository.
2. Copy the example settings file:

```bash
cp .env.example .env
```

3. Start the stack:

```bash
docker compose up -d
```

The first start builds the images. Later starts are faster.

4. Open the editor at [http://127.0.0.1:8080/](http://127.0.0.1:8080/). If you changed `EDITOR_PORT` in `.env`, use that port instead. After the first load, Chrome or Edge can install the editor, and it can open again offline. Drawing and PNG or SVG export still happen in the browser.

5. Find the private token. If `MCP_TOKEN` in `.env` is empty, the first start creates one and stores it in the data volume. The token is not printed in the log. Read it with:

```bash
docker compose exec mcp cat /data/mcp-token
```

6. Connect an AI client to the drawing server:

- URL: `http://127.0.0.1:3333/mcp` (or the `MCP_PORT` you set in `.env`)
- Header: `Authorization: Bearer` followed by the token

A drawing saved by an AI client shows up in the editor **Library**. A drawing saved from the editor Library can be opened by the AI client. PNG and SVG export in the editor still happen in the browser.

To stop the stack:

```bash
docker compose down
```

Optional public tunnel:

```bash
docker compose --profile tunnel up -d
```

Then read the tunnel addresses with `docker compose logs tunnel-editor tunnel-mcp`.

This project is a vector drawing editor that runs in a web browser. A matching MCP server lets other tools make the same drawings.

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
- Export PNG and SVG

The editor runs entirely in the browser. Your files stay on your computer. PNG and SVG export happen in the browser. The editor does not send drawings to the MCP server to export them.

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

The Docker quick start at the top of this page runs the editor and the MCP server together. A single MCP image is still in `Dockerfile` if you only want the server. Pass the token when that container starts. Do not put the token in the image.

PNG export from MCP is a picture of the SVG made by the shared engine. The browser editor still makes its own PNG in the browser.

## How to try the editor

You do not need to compile anything for a normal try. The browser engine is already built in `web/engine/`.

1. Open a terminal in this repository.
2. Run:

```bash
bash scripts/serve.sh
```

3. Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/) in Chrome, Firefox, or Edge.

Any static file host also works. Point it at the `web/` folder.

After the first successful load, the editor can be installed from the browser and used offline. The first visit still needs the files to download. Shared Library drawings need the Docker stack.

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
