# Parity harness

This is the shared comparison harness for every slice. It compares the web editor with one desktop build only:

**Inkscape 1.5-dev (5ebced1, 2026-11-26)**

AppImage SHA-256: `a2ec552107dde873d4676e2118b9a7bdf0b87e896a81aa273969615b6067dc68`

The pin lives in `scripts/parity/baseline.json`. A match against Inkscape 1.2.2, 1.4.2, or 1.4.4 does not count. If `INKSCAPE_BIN` points at one of those versions, the harness refuses to run.

A row in [`PARITY.md`](PARITY.md) may be marked `parity` only after this 1.5 comparison passes. If desktop Inkscape cannot write a file, the harness records that and the row stays unmatched.

## What you need

- The pinned Inkscape 1.5-dev build above. Set `INKSCAPE_BIN` to that binary or AppImage.
- Chrome, Chromium, or Google Chrome. Set `CHROME_PATH` if needed.
- Node.js
- ImageMagick (`compare` / `convert`), `pdftoppm`, and Ghostscript (`gs`) for picture comparisons
- Python 3 with Pillow, plus the extensions from the same 1.5-dev build, for JPEG, TIFF, and WebP

The drawing is exported twice from the same sample SVG: once by the pinned desktop Inkscape, once by the browser editor. The files are then compared.

## Install the browser driver

```bash
cd tests
npm install
```

## Check the baseline

From the repository root:

```bash
export INKSCAPE_BIN=/path/to/Inkscape-5ebced1.AppImage
node scripts/parity/check-baseline.js
```

That command prints `Inkscape 1.5-dev (5ebced1, 2026-11-26)` when the pinned build is the one that will run.

## Run the export comparison

```bash
export INKSCAPE_BIN=/path/to/Inkscape-5ebced1.AppImage
node scripts/parity/run-export.js --out /tmp/ink-export-parity
```

The command prints one line per format:

- `MATCH` — the 1.5 comparison passed
- `DIFF` — both sides wrote a file, but they do not match
- `SKIP` — desktop Inkscape could not write that format here

A JSON report is written to the `--out` folder as `export-parity.json`. The report records the baseline version that was used.

## Pass rule

- Pictures such as PNG and TIFF are compared pixel by pixel. Every channel value must match.
- JPEG, TIFF, and WebP desktop files are made by exporting a PNG from the pinned Inkscape, then running the same raster extension from that 1.5-dev build. The command line otherwise hands those extensions an SVG, and they fail.
- Optimized PNG is compared as the optimized file. Desktop Inkscape writes a PNG and optipng runs, which is what that extension does. A pixel match after optipng is not enough, because the browser does not run optipng.
- PDF, PostScript, and EPS are drawn to PNG first, then compared the same way.
- SVGZ files are unzipped, then the SVG bytes are compared.
- Other files are compared as raw bytes.

A visual near-match is not enough. If the files differ, the format is not marked `parity`. A comparison made with any other Inkscape version is not a match.

## Use the harness from another slice

Every slice should require this same file and ask for the pinned baseline before comparing anything:

```javascript
const harness = require("./scripts/parity/harness");

const baseline = harness.requireBaseline();
console.log(baseline.version); // Inkscape 1.5-dev (5ebced1, 2026-11-26)

const exported = harness.runInkscape(baseline.bin, [
  "--export-filename=/tmp/desktop.png",
  "--export-type=png",
  "web/samples/two-rects.svg",
]);
```

Useful helpers:

- `BASELINE`, `requireBaseline`, `findInkscape`, `inkscapeVersion`, `isBaselineVersion`, `runInkscape`
- `findExtensionsDir` — extensions from the pinned 1.5-dev build
- `startStaticServer`, `launchBrowser`, `openEditor`, `loadSvgInEditor`
- `exportInBrowser`
- `decodeToPng`, `comparePngFiles`, `compareBytes`

`findInkscape` returns the pinned 1.5-dev binary only. It does not fall back to system Inkscape 1.2.2.

## Format tests without desktop Inkscape

These tests check that the browser can write each format. They do not prove a match with desktop Inkscape.

```bash
cd tests
npm install
npm test
```
