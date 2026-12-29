/* SPDX-License-Identifier: GPL-3.0-or-later
 * Shared parity harness: compare this web editor with desktop Inkscape.
 * Other slices can require this file. It does not change the editor.
 */
"use strict";

const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../..");
const WEB = path.join(ROOT, "web");

function which(cmd) {
  const found = spawnSync("which", [cmd], { encoding: "utf8" });
  return found.status === 0 ? found.stdout.trim() : "";
}

function findInkscape() {
  if (process.env.INKSCAPE_BIN && fs.existsSync(process.env.INKSCAPE_BIN)) {
    return process.env.INKSCAPE_BIN;
  }
  const onPath = which("inkscape");
  if (onPath) return onPath;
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

function inkscapeVersion(bin) {
  if (!bin) return "";
  const result = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 20000 });
  return String(result.stdout || result.stderr || "").trim().split("\n").filter((line) => /Inkscape/.test(line)).pop() || "";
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
  findInkscape,
  findChrome,
  inkscapeVersion,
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
