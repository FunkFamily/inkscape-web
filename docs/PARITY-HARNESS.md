# Parity harness

This harness compares the web editor with desktop Inkscape. Other slices can use the same files for tools, dialogs, filters, menus, and extensions. This first runner checks export formats.

A row in [`PARITY.md`](PARITY.md) may be marked `parity` only after this comparison passes. If desktop Inkscape cannot write a file, the harness records that and the row stays unmatched.

## What you need

- Desktop Inkscape. Set `INKSCAPE_BIN` if `inkscape` is not on your PATH.
- Chrome, Chromium, or Google Chrome. Set `CHROME_PATH` if needed.
- Node.js
- ImageMagick (`compare` / `convert`), `pdftoppm`, and Ghostscript (`gs`) for picture comparisons

The drawing is exported twice from the same sample SVG: once by desktop Inkscape, once by the browser editor. The files are then compared.

## Install the browser driver

```bash
cd tests
npm install
```

## Run the export comparison

From the repository root:

```bash
export INKSCAPE_BIN=/path/to/inkscape
node scripts/parity/run-export.js --out /tmp/ink-export-parity
```

The command prints one line per format:

- `MATCH` — the comparison passed
- `DIFF` — both sides wrote a file, but they do not match
- `SKIP` — desktop Inkscape could not write that format here

A JSON report is written to the `--out` folder as `export-parity.json`.

## Pass rule

- Pictures such as PNG and TIFF are compared pixel by pixel. Every channel value must match.
- JPEG, TIFF, and WebP desktop files are made by exporting a PNG from Inkscape, then running the same raster extension Inkscape uses. The command line otherwise hands those extensions an SVG, and they fail.
- Optimized PNG is compared after desktop Inkscape writes a PNG and optipng runs, which is what that extension does.
- PDF, PostScript, and EPS are drawn to PNG first, then compared the same way.
- SVGZ files are unzipped, then the SVG bytes are compared.
- Other files are compared as raw bytes.

A visual near-match is not enough. If the files differ, the format is not marked `parity`.

## Use the harness from another slice

```javascript
const harness = require("./scripts/parity/harness");

const inkscape = harness.findInkscape();
console.log(harness.inkscapeVersion(inkscape));
```

Useful helpers:

- `findInkscape`, `inkscapeVersion`, `runInkscape`
- `startStaticServer`, `launchBrowser`, `openEditor`, `loadSvgInEditor`
- `exportInBrowser`
- `decodeToPng`, `comparePngFiles`, `compareBytes`

## Format tests without desktop Inkscape

These tests check that the browser can write each format. They do not prove a match with desktop Inkscape.

```bash
cd tests
npm install
npm test
```
