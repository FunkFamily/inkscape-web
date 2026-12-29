#!/usr/bin/env node
/* SPDX-License-Identifier: GPL-3.0-or-later
 * Compare browser export files with desktop Inkscape.
 * Usage: node scripts/parity/run-export.js [--out DIR]
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const harness = require("./harness");

const SAMPLE = path.join(harness.ROOT, "web", "samples", "two-rects.svg");

const CASES = [
  { id: "svg", parityId: "SP_MODULE_KEY_OUTPUT_SVG_INKSCAPE", desktop: { args: ["--export-type=svg"] }, ext: ".svg" },
  { id: "svg-plain", parityId: "SP_MODULE_KEY_OUTPUT_SVG", desktop: { args: ["--export-type=svg", "--export-plain-svg"] }, ext: ".svg" },
  { id: "svg-optimized", parityId: "org.inkscape.output.scour_inkscape", desktop: { extension: "org.inkscape.output.scour_inkscape" }, ext: ".svg" },
  { id: "svgz", parityId: "SP_MODULE_KEY_OUTPUT_SVGZ_INKSCAPE", desktop: { filenameExt: ".svgz" }, ext: ".svgz" },
  { id: "svgz-plain", parityId: "SP_MODULE_KEY_OUTPUT_SVGZ", desktop: { filenameExt: ".svgz", plain: true }, ext: ".svgz" },
  { id: "png", parityId: "SP_MODULE_KEY_RASTER_PNG", desktop: { args: ["--export-type=png"] }, ext: ".png", compare: "png" },
  { id: "png-optimized", parityId: "org.inkscape.raster.png_output", desktop: { pipeline: "optipng" }, ext: ".png", compare: "bytes" },
  { id: "jpeg", parityId: "org.inkscape.raster.jpg_output", desktop: { pipeline: "raster", script: "raster_output_jpg.py", scriptArgs: ["--quality=90"] }, ext: ".jpg", compare: "image" },
  { id: "tiff", parityId: "org.inkscape.raster.tiff_output", desktop: { pipeline: "raster", script: "raster_output_tiff.py" }, ext: ".tiff", compare: "image" },
  { id: "webp", parityId: "org.inkscape.raster.webp_output", desktop: { pipeline: "raster", script: "raster_output_webp.py" }, ext: ".webp", compare: "image" },
  { id: "gif", parityId: "org.inkscape.output.gif.animated", desktop: { filenameExt: ".gif" }, ext: ".gif", compare: "image" },
  { id: "pdf", parityId: "org.inkscape.output.pdf.cairorenderer", desktop: { extension: "org.inkscape.output.pdf.cairorenderer", args: ["--export-pdf-version=1.5"] }, ext: ".pdf", compare: "pdf", browserOptions: { pdfVersion: "1.5" } },
  { id: "pdf-capy", parityId: "org.inkscape.output.pdf.capypdf", desktop: { extension: "org.inkscape.output.pdf.capypdf" }, ext: ".pdf", compare: "pdf" },
  { id: "pdf-scribus", parityId: "com.activdesign.export.scribus", desktop: { extension: "com.activdesign.export.scribus", needs: "scribus" }, ext: ".pdf", compare: "pdf" },
  { id: "ps", parityId: "SP_MODULE_KEY_PRINT_CAIRO_PS", desktop: { args: ["--export-type=ps"] }, ext: ".ps", compare: "ps" },
  { id: "eps", parityId: "SP_MODULE_KEY_PRINT_CAIRO_EPS", desktop: { args: ["--export-type=eps"] }, ext: ".eps", compare: "ps" },
  { id: "emf", parityId: "org.inkscape.output.emf", desktop: { args: ["--export-type=emf"] }, ext: ".emf", compare: "render" },
  { id: "wmf", parityId: "org.inkscape.output.wmf", desktop: { args: ["--export-type=wmf"] }, ext: ".wmf", compare: "render" },
  { id: "pov", parityId: "org.inkscape.output.pov", desktop: { filenameExt: ".pov" }, ext: ".pov", compare: "bytes" },
  { id: "odg", parityId: "org.inkscape.output.odf", desktop: { filenameExt: ".odg" }, ext: ".odg", compare: "render" },
  { id: "tex", parityId: "org.inkscape.output.latex", desktop: { filenameExt: ".tex" }, ext: ".tex", compare: "bytes" },
  { id: "dxf", parityId: "org.ekips.output.dxf_outlines", desktop: { extension: "org.ekips.output.dxf_outlines" }, ext: ".dxf", compare: "render" },
  { id: "dxf12", parityId: "org.inkscape.output.dxf_twelve", desktop: { extension: "org.inkscape.output.dxf_twelve" }, ext: ".dxf", compare: "render" },
  { id: "hpgl", parityId: "org.ekips.output.hpgl_output", desktop: { filenameExt: ".hpgl" }, ext: ".hpgl", compare: "bytes" },
  { id: "html", parityId: "org.inkscape.output.html5canvas", desktop: { filenameExt: ".html" }, ext: ".html", compare: "bytes" },
  { id: "fxg", parityId: "org.inkscape.output.fxg", desktop: { filenameExt: ".fxg" }, ext: ".fxg", compare: "bytes" },
  { id: "xaml", parityId: "org.inkscape.output.xaml_output", desktop: { args: ["--export-type=xaml"] }, ext: ".xaml", compare: "bytes" },
  { id: "sif", parityId: "org.inkscape.output.synfig_export", desktop: { filenameExt: ".sif" }, ext: ".sif", compare: "bytes" },
  { id: "tar", parityId: "org.inkscape.output.tar_layers", desktop: { filenameExt: ".tar" }, ext: ".tar", compare: "bytes" },
  { id: "zip", parityId: "org.inkscape.output.compressed_media", desktop: { filenameExt: ".zip" }, ext: ".zip", compare: "bytes" },
  { id: "zip-jessyink", parityId: "jessyink.export", desktop: { extension: "jessyink.export" }, ext: ".zip", compare: "bytes", sample: path.join(harness.ROOT, "web", "samples", "jessyink-rects.svg") },
  { id: "gpl", parityId: "com.kaioa.export_gimp_palette", desktop: { filenameExt: ".gpl" }, ext: ".gpl", compare: "bytes" },
  { id: "xcf", parityId: "org.ekips.output.gimp_xcf", desktop: { extension: "org.ekips.output.gimp_xcf", needs: "gimp" }, ext: ".xcf", compare: "bytes" },
];

function parseArgs(argv) {
  const out = { dir: "", only: [] };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--out") out.dir = argv[++i];
    if (argv[i] === "--only") out.only = String(argv[++i] || "").split(",").map((item) => item.trim()).filter(Boolean);
  }
  return out;
}

function maybeGunzip(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0x1f && buf[1] === 0x8b) return zlib.gunzipSync(buf);
  return buf;
}

function desktopExport(inkscape, sample, dest, spec) {
  if (spec.pipeline === "optipng" || spec.pipeline === "raster") {
    const png = dest + ".src.png";
    const rendered = harness.runInkscape(inkscape, ["--export-filename=" + png, "--export-type=png", sample]);
    if (!fs.existsSync(png)) {
      return { ok: false, skipped: true, reason: "Desktop Inkscape could not write the PNG that this raster export needs.", log: rendered.stderr };
    }
    if (spec.pipeline === "optipng") {
      fs.copyFileSync(png, dest);
      const opt = require("node:child_process").spawnSync("optipng", ["-o", "0", dest], { encoding: "utf8" });
      if (opt.status !== 0 || !fs.existsSync(dest)) {
        return { ok: false, skipped: true, reason: "optipng cannot run here, so Optimized PNG was not compared." };
      }
      return { ok: true };
    }
    const extDir = harness.findExtensionsDir(inkscape);
    const script = extDir && path.join(extDir, spec.script);
    if (!script || !fs.existsSync(script)) {
      return { ok: false, skipped: true, reason: "The desktop raster extension " + spec.script + " was not found." };
    }
    const py = require("node:child_process").spawnSync("python3", [script].concat(spec.scriptArgs || [], [png]), {
      env: Object.assign({}, process.env, { PYTHONPATH: extDir }),
      maxBuffer: 20 * 1024 * 1024,
    });
    if (py.status !== 0 || !py.stdout || !py.stdout.length) {
      const err = Buffer.from(py.stderr || "").toString("utf8");
      return { ok: false, skipped: true, reason: err.trim().split("\n").slice(-4).join(" ") || "Raster extension failed." };
    }
    fs.writeFileSync(dest, py.stdout);
    return { ok: true };
  }
  if (spec.needs) {
    const helper = harness.findInkscape && spec.needs;
    const found = require("node:child_process").spawnSync("which", [spec.needs], { encoding: "utf8" });
    if (found.status !== 0) {
      return { ok: false, skipped: true, reason: "Desktop helper " + spec.needs + " cannot run here because it is not installed." };
    }
  }
  const args = [];
  if (spec.extension) args.push("--export-extension=" + spec.extension);
  if (spec.args) args.push(...spec.args);
  if (spec.plain) args.push("--export-plain-svg");
  args.push("--export-filename=" + dest, sample);
  const result = harness.runInkscape(inkscape, args);
  const exists = fs.existsSync(dest) && fs.statSync(dest).size > 0;
  if (!exists) {
    const text = (result.stderr || result.stdout || result.error || "").trim().split("\n").slice(-6).join(" ");
    return { ok: false, skipped: true, reason: spec.note || text || "Desktop Inkscape did not write this file.", log: text };
  }
  return { ok: true, log: (result.stderr || "").trim() };
}

function compareCase(kind, desktopFile, browserFile, work) {
  if (kind === "png" || kind === "image") {
    const left = path.join(work, "desk.png");
    const right = path.join(work, "browser.png");
    const a = harness.decodeToPng(desktopFile, left);
    const b = harness.decodeToPng(browserFile, right);
    if (!a.ok || !b.ok) return { match: false, method: "decode", reason: "Could not decode one of the images." };
    return Object.assign({ method: "pixels" }, harness.comparePngFiles(left, right));
  }
  if (kind === "pdf" || kind === "ps" || kind === "render") {
    const left = path.join(work, "desk.png");
    const right = path.join(work, "browser.png");
    const a = harness.decodeToPng(desktopFile, left);
    const b = harness.decodeToPng(browserFile, right);
    if (a.ok && b.ok) return Object.assign({ method: "render-pixels" }, harness.comparePngFiles(left, right));
  }
  if (desktopFile.endsWith(".svgz") || browserFile.endsWith(".svgz")) {
    return Object.assign({ method: "gunzip-bytes" }, harness.compareBytes(maybeGunzip(desktopFile), maybeGunzip(browserFile)));
  }
  return Object.assign({ method: "bytes" }, harness.compareBytes(fs.readFileSync(desktopFile), fs.readFileSync(browserFile)));
}

async function main() {
  const args = parseArgs(process.argv);
  const outDir = args.dir || harness.tempDir("ink-export-parity-");
  fs.mkdirSync(outDir, { recursive: true });
  let baseline = null;
  let inkscape = "";
  let version = "";
  try {
    baseline = harness.requireBaseline();
    inkscape = baseline.bin;
    version = baseline.version;
  } catch (err) {
    version = "";
    console.error(String(err.message || err));
  }
  const sample = fs.readFileSync(SAMPLE, "utf8");
  const report = {
    sample: SAMPLE,
    baselineVersion: harness.BASELINE.version,
    baselineSha256: harness.BASELINE.sha256,
    inkscapeBin: inkscape || null,
    inkscapeVersion: version || null,
    comparedAt: new Date().toISOString(),
    passRule: "parity only when the pinned Inkscape 1.5-dev build wrote a file and the comparison matched. Matches against 1.2.2, 1.4.2, or 1.4.4 do not count. Pixel compares require zero differing channel values. Byte compares require identical bytes. Gzip SVG is compared after decompression.",
    results: [],
  };

  if (!inkscape) {
    report.error = "The pinned Inkscape 1.5-dev baseline was not found. Set INKSCAPE_BIN to " + harness.BASELINE.version + ".";
  } else {
    console.log("Baseline " + version);
  }

  const server = await harness.startStaticServer();
  const browser = await harness.launchBrowser();
  const page = await harness.openEditor(browser, server.address().port);
  await harness.loadSvgInEditor(page, sample, path.basename(SAMPLE));
  const inkscapeVersion = String(version || "").replace(/^Inkscape\s+/, "");

  try {
    const cases = args.only.length ? CASES.filter((item) => args.only.includes(item.id)) : CASES;
    for (const item of cases) {
      const row = {
        id: item.id,
        parityId: item.parityId,
        compared: false,
        match: false,
        statusIfMatch: "parity",
      };
      const deskFile = path.join(outDir, "desktop", item.id + item.ext);
      const browserFile = path.join(outDir, "browser", item.id + item.ext);
      fs.mkdirSync(path.dirname(deskFile), { recursive: true });
      fs.mkdirSync(path.dirname(browserFile), { recursive: true });
      const caseSample = item.sample || SAMPLE;
      const caseSvg = fs.readFileSync(caseSample, "utf8");
      await harness.loadSvgInEditor(page, caseSvg, path.basename(caseSample));

      try {
        const exported = await harness.exportInBrowser(page, item.id, Object.assign({ dpi: 96, docName: path.basename(caseSample), inkscapeVersion }, item.browserOptions || {}));
        harness.writeBytes(browserFile, exported.bytes);
        row.browserBytes = exported.bytes.length;
        row.browserWarnings = exported.warnings;
      } catch (err) {
        row.browserError = String(err.message || err);
      }

      if (!inkscape) {
        row.reason = "The pinned Inkscape 1.5-dev baseline was not found, so this row was not compared.";
      } else {
        const desk = desktopExport(inkscape, caseSample, deskFile, item.desktop || {});
        if (!desk.ok) {
          row.reason = desk.reason;
          row.desktopSkipped = true;
        } else if (!row.browserError) {
          row.compared = true;
          row.desktopBytes = fs.statSync(deskFile).size;
          const work = path.join(outDir, "compare", item.id);
          fs.mkdirSync(work, { recursive: true });
          const comparison = compareCase(item.compare || "bytes", deskFile, browserFile, work);
          row.match = !!comparison.match;
          row.comparison = comparison;
          row.reason = comparison.reason;
        } else {
          row.reason = "Browser export failed: " + row.browserError;
        }
      }
      report.results.push(row);
      const flag = row.match ? "MATCH" : row.compared ? "DIFF" : "SKIP";
      console.log(flag + " " + item.id + " — " + (row.reason || ""));
    }
  } finally {
    await page.close();
    await browser.close();
    server.close();
  }

  const compared = report.results.filter((row) => row.compared);
  const matched = report.results.filter((row) => row.match);
  report.summary = {
    formats: report.results.length,
    compared: compared.length,
    matched: matched.length,
    differed: compared.length - matched.length,
    notCompared: report.results.length - compared.length,
    baselineVersion: harness.BASELINE.version,
  };
  if (!inkscape) process.exitCode = 1;
  const reportPath = path.join(outDir, "export-parity.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log("Wrote " + reportPath);
  console.log(JSON.stringify(report.summary));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
