/* SPDX-License-Identifier: GPL-3.0-or-later
 * Shared parity harness: compare this web editor with desktop Inkscape.
 * Other slices can require this file. It does not change the editor.
 */
"use strict";

const { spawn, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
const WEB = path.join(ROOT, "web");
const BASELINE = JSON.parse(fs.readFileSync(path.join(__dirname, "baseline.json"), "utf8"));

function which(cmd) {
  const found = spawnSync("which", [cmd], { encoding: "utf8" });
  return found.status === 0 ? found.stdout.trim() : "";
}

function fileSha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function inkscapeVersion(bin) {
  if (!bin) return "";
  const result = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 20000 });
  return String(result.stdout || result.stderr || "").trim().split("\n").filter((line) => /Inkscape/.test(line)).pop() || "";
}

function isRejectedVersion(version) {
  const text = String(version || "");
  return BASELINE.rejectedVersions.some((item) => text.includes(item));
}

function isBaselineVersion(version) {
  return String(version || "").trim() === BASELINE.version;
}

function candidateInkscapeBins() {
  const bins = [];
  if (process.env.INKSCAPE_BIN) bins.push(process.env.INKSCAPE_BIN);
  bins.push(
    "/tmp/inkscape-app/" + BASELINE.appImage,
    path.join(ROOT, BASELINE.appImage),
    path.join(os.homedir(), BASELINE.appImage)
  );
  const onPath = which("inkscape");
  if (onPath) bins.push(onPath);
  return bins.filter((bin, index) => bin && fs.existsSync(bin) && bins.indexOf(bin) === index);
}

function inspectInkscape(bin) {
  const version = inkscapeVersion(bin);
  const info = {
    bin,
    version,
    baseline: isBaselineVersion(version),
    rejected: isRejectedVersion(version),
    sha256: "",
  };
  if (bin.endsWith(".AppImage") || path.basename(bin) === BASELINE.appImage) {
    info.sha256 = fileSha256(bin);
  }
  return info;
}

function findInkscape() {
  if (process.env.INKSCAPE_BIN && fs.existsSync(process.env.INKSCAPE_BIN)) {
    const info = inspectInkscape(process.env.INKSCAPE_BIN);
    return info.baseline ? info.bin : "";
  }
  for (const bin of candidateInkscapeBins()) {
    const info = inspectInkscape(bin);
    if (info.baseline) return info.bin;
  }
  return "";
}

function requireBaseline() {
  if (process.env.INKSCAPE_BIN) {
    if (!fs.existsSync(process.env.INKSCAPE_BIN)) {
      throw new Error("INKSCAPE_BIN does not exist: " + process.env.INKSCAPE_BIN);
    }
    const requested = inspectInkscape(process.env.INKSCAPE_BIN);
    if (!requested.baseline) {
      throw new Error(
        "Parity comparisons use " + BASELINE.version + " only. " +
        process.env.INKSCAPE_BIN + " reports " + (requested.version || "no version") +
        ". Matches against 1.2.2, 1.4.2, or 1.4.4 do not count."
      );
    }
    if (requested.sha256 && requested.sha256 !== BASELINE.sha256) {
      throw new Error(
        "The Inkscape AppImage hash does not match the pinned 1.5-dev build. Expected " +
        BASELINE.sha256 + ", got " + requested.sha256 + "."
      );
    }
    return Object.assign({ sha256: requested.sha256 || BASELINE.sha256 }, BASELINE, { bin: requested.bin, version: requested.version });
  }
  const bin = findInkscape();
  if (!bin) {
    throw new Error(
      "Desktop Inkscape " + BASELINE.version + " was not found. Set INKSCAPE_BIN to that 1.5-dev build. " +
      "The system inkscape, if it is 1.2.2, 1.4.2, or 1.4.4, is not used."
    );
  }
  const info = inspectInkscape(bin);
  if (info.sha256 && info.sha256 !== BASELINE.sha256) {
    throw new Error(
      "The Inkscape AppImage hash does not match the pinned 1.5-dev build. Expected " +
      BASELINE.sha256 + ", got " + info.sha256 + "."
    );
  }
  return Object.assign({ sha256: info.sha256 || BASELINE.sha256 }, BASELINE, { bin: info.bin, version: info.version });
}

function findExtensionsDir(inkscape) {
  if (process.env.INKSCAPE_EXTENSIONS && fs.existsSync(path.join(process.env.INKSCAPE_EXTENSIONS, "inkex"))) {
    return process.env.INKSCAPE_EXTENSIONS;
  }
  const extracted = [
    "/tmp/inkscape-app/root/squashfs-root/usr/share/inkscape/extensions",
    "/tmp/inkscape-1.5-extensions/squashfs-root/usr/share/inkscape/extensions",
  ];
  for (const dir of extracted) {
    if (fs.existsSync(path.join(dir, "raster_output_jpg.py"))) return dir;
  }
  if (inkscape && fs.existsSync(inkscape) && inkscape.endsWith(".AppImage")) {
    const cache = "/tmp/inkscape-1.5-extensions";
    fs.mkdirSync(cache, { recursive: true });
    spawnSync(inkscape, ["--appimage-extract", "usr/share/inkscape/extensions"], { cwd: cache, encoding: "utf8" });
    const dir = path.join(cache, "squashfs-root", "usr/share/inkscape/extensions");
    if (fs.existsSync(path.join(dir, "raster_output_jpg.py"))) return dir;
  }
  return "";
}

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  for (const name of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
    const found = which(name);
    if (found) return found;
  }
  return "";
}

function loadPlaywright() {
  const candidates = [
    "playwright-core",
    path.join(ROOT, "tests", "node_modules", "playwright-core"),
    path.join(ROOT, "scripts", "parity", "node_modules", "playwright-core"),
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (err) {
      /* try next */
    }
  }
  throw new Error("playwright-core is missing. Run: cd tests && npm install");
}

function runInkscape(bin, args, options) {
  const timeout = (options && options.timeout) || 60000;
  const result = spawnSync(bin, args, {
    encoding: "utf8",
    timeout,
    env: Object.assign({}, process.env, { DISPLAY: process.env.DISPLAY || "" }),
  });
  return {
    ok: result.status === 0,
    status: result.status,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    error: result.error ? String(result.error.message || result.error) : "",
  };
}

function contentType(file) {
  if (file.endsWith(".html")) return "text/html";
  if (file.endsWith(".js")) return "text/javascript";
  if (file.endsWith(".css")) return "text/css";
  if (file.endsWith(".wasm")) return "application/wasm";
  if (file.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function startStaticServer(root) {
  const webRoot = root || WEB;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let file = path.join(webRoot, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (!file.startsWith(webRoot)) {
      res.writeHead(403);
      res.end();
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, { "Content-Type": contentType(file) });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function launchBrowser() {
  const chrome = findChrome();
  if (!chrome) throw new Error("Chrome is not installed.");
  const { chromium } = loadPlaywright();
  return chromium.launch({
    executablePath: chrome,
    headless: true,
    args: ["--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage"],
  });
}

async function openEditor(browser, port) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto("http://127.0.0.1:" + port + "/", { waitUntil: "load" });
  await page.waitForFunction(() => window.InkEngine && window.InkExportBrowser && document.getElementById("status").textContent.includes("Ready"));
  return page;
}

async function loadSvgInEditor(page, svg, docName) {
  const ok = await page.evaluate(async ({ text, name }) => {
    const loaded = await InkEngine.call("loadSvg", text);
    window.InkEditorDocumentName = name || "";
    if (window.InkEditor && InkEditor.syncFromEngine) await InkEditor.syncFromEngine();
    return loaded;
  }, { text: svg, name: docName || "" });
  if (!ok) throw new Error("The editor could not open the sample SVG.");
}

async function exportInBrowser(page, format, options) {
  return page.evaluate(async ({ format, options }) => {
    const exported = await InkExportBrowser.exportCurrent(InkEngine, format, options || {});
    return {
      format: exported.format,
      filename: exported.filename,
      mimeType: exported.mimeType,
      extension: exported.extension,
      warnings: exported.warnings || [],
      renderer: exported.renderer,
      bytes: Array.from(exported.bytes),
    };
  }, { format, options: options || {} });
}

function writeBytes(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(bytes));
}

function decodeToPng(input, output) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const ext = path.extname(input).toLowerCase();
  if (ext === ".png") {
    fs.copyFileSync(input, output);
    return { ok: true, method: "copy-png" };
  }
  if (ext === ".pdf") {
    const prefix = output.replace(/\.png$/i, "");
    const result = spawnSync("pdftoppm", ["-png", "-r", "96", "-singlefile", input, prefix], { encoding: "utf8" });
    return { ok: result.status === 0 && fs.existsSync(output), method: "pdftoppm", stderr: result.stderr || "" };
  }
  if (ext === ".ps" || ext === ".eps") {
    const result = spawnSync("gs", ["-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=png16m", "-r96", "-sOutputFile=" + output, input], { encoding: "utf8" });
    return { ok: result.status === 0 && fs.existsSync(output), method: "ghostscript", stderr: result.stderr || "" };
  }
  const inkscape = findInkscape();
  if (inkscape && [".svg", ".svgz", ".emf", ".wmf", ".dxf", ".odg"].includes(ext)) {
    const result = runInkscape(inkscape, ["--export-filename=" + output, "--export-type=png", input]);
    return { ok: result.ok && fs.existsSync(output), method: "inkscape-png", stderr: result.stderr };
  }
  const converted = spawnSync("convert", [input, output], { encoding: "utf8" });
  return { ok: converted.status === 0 && fs.existsSync(output), method: "imagemagick", stderr: converted.stderr || "" };
}

function readPngRgba(pngPath) {
  const raw = pngPath + ".rgba";
  const result = spawnSync("convert", [pngPath, "-depth", "8", "rgba:" + raw], { encoding: "utf8" });
  if (result.status !== 0 || !fs.existsSync(raw)) {
    return { ok: false, error: result.stderr || "Could not decode PNG pixels." };
  }
  const identify = spawnSync("identify", ["-format", "%w %h", pngPath], { encoding: "utf8" });
  const parts = String(identify.stdout || "").trim().split(/\s+/);
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  const data = fs.readFileSync(raw);
  fs.unlinkSync(raw);
  return { ok: true, width, height, data };
}

function comparePngFiles(leftPath, rightPath) {
  const left = readPngRgba(leftPath);
  const right = readPngRgba(rightPath);
  if (!left.ok || !right.ok) {
    return { match: false, reason: left.error || right.error || "decode failed" };
  }
  if (left.width !== right.width || left.height !== right.height) {
    return {
      match: false,
      reason: "size " + left.width + "x" + left.height + " vs " + right.width + "x" + right.height,
      left: { width: left.width, height: left.height },
      right: { width: right.width, height: right.height },
    };
  }
  if (left.data.length !== right.data.length) {
    return { match: false, reason: "pixel buffer length differs" };
  }
  let differing = 0;
  let maxDelta = 0;
  for (let i = 0; i < left.data.length; i++) {
    const delta = Math.abs(left.data[i] - right.data[i]);
    if (delta) {
      differing++;
      if (delta > maxDelta) maxDelta = delta;
    }
  }
  const pixels = left.width * left.height;
  return {
    match: differing === 0,
    differingChannels: differing,
    maxDelta,
    pixels,
    width: left.width,
    height: left.height,
    reason: differing === 0 ? "pixels match" : differing + " channel values differ, max delta " + maxDelta,
  };
}

function compareBytes(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return {
    match: a.equals(b),
    leftBytes: a.length,
    rightBytes: b.length,
    reason: a.equals(b) ? "bytes match" : "bytes differ (" + a.length + " vs " + b.length + ")",
  };
}

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix || "ink-parity-"));
}

module.exports = {
  ROOT,
  WEB,
  BASELINE,
  findInkscape,
  findChrome,
  findExtensionsDir,
  inkscapeVersion,
  isBaselineVersion,
  requireBaseline,
  runInkscape,
  startStaticServer,
  launchBrowser,
  openEditor,
  loadSvgInEditor,
  exportInBrowser,
  writeBytes,
  decodeToPng,
  comparePngFiles,
  compareBytes,
  tempDir,
  loadPlaywright,
};
