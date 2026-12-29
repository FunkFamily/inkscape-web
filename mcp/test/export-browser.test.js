// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");
const { chromePath } = require("../src/browser");
const formats = require("../../web/js/export-formats.js");

const WEB = path.resolve(__dirname, "../../web");

function contentType(file) {
  if (file.endsWith(".html")) return "text/html";
  if (file.endsWith(".js")) return "text/javascript";
  if (file.endsWith(".css")) return "text/css";
  if (file.endsWith(".wasm")) return "application/wasm";
  if (file.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function startStatic() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let file = path.join(WEB, url.pathname === "/" ? "index.html" : url.pathname);
    if (!file.startsWith(WEB)) {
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

describe("browser export", () => {
  let server;
  let browser;
  let page;

  before(async () => {
    server = await startStatic();
    browser = await chromium.launch({
      executablePath: chromePath(),
      headless: true,
      args: ["--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage"],
    });
    page = await browser.newPage();
    const port = server.address().port;
    await page.goto("http://127.0.0.1:" + port + "/", { waitUntil: "load" });
    await page.waitForFunction(() => window.InkEngine && window.InkExportBrowser && document.getElementById("status").textContent.includes("Ready"));
    await page.evaluate(() => {
      InkEngine.call("newDocument", 200, 120);
      const id = InkEngine.call("addRect", 20, 20, 80, 50);
      InkEngine.call("select", id, 0);
      InkEngine.call("setFill", "#e85d4c");
    });
  });

  after(async () => {
    if (page) await page.close();
    if (browser) await browser.close();
    if (server) server.close();
  });

  it("exports every claimed format in the browser without a server export call", async () => {
    const claimed = formats.listExportFormats().formats.filter((item) => item.available).map((item) => item.id);
    const results = await page.evaluate(async (ids) => {
      const out = [];
      for (const id of ids) {
        const exported = await InkExportBrowser.exportCurrent(InkEngine, id, { dpi: 96 });
        const head = Array.from(exported.bytes.slice(0, 16));
        const ascii = String.fromCharCode(...exported.bytes.slice(0, Math.min(80, exported.bytes.length)));
        out.push({
          id,
          mimeType: exported.mimeType,
          renderer: exported.renderer,
          length: exported.bytes.length,
          head,
          ascii,
        });
      }
      return out;
    }, claimed);
    assert.equal(results.length, claimed.length);
    for (const item of results) {
      assert.ok(item.length > 8, item.id + " was empty");
      if (item.id === "png" || item.id === "png-optimized") {
        assert.deepEqual(item.head.slice(0, 8), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        if (item.id === "png") assert.equal(item.renderer, "browser-canvas");
      } else if (item.id === "jpeg") {
        assert.deepEqual(item.head.slice(0, 3), [0xff, 0xd8, 0xff]);
      } else if (item.id === "webp") {
        assert.equal(item.ascii.slice(0, 4), "RIFF");
        assert.equal(item.ascii.slice(8, 12), "WEBP");
      } else if (item.id === "tiff") {
        assert.equal(item.ascii.slice(0, 2), "II");
      } else if (item.id === "gif") {
        assert.match(item.ascii.slice(0, 6), /^GIF8[79]a$/);
      } else if (item.id === "pdf" || item.id === "pdf-capy" || item.id === "pdf-scribus") {
        assert.equal(item.ascii.slice(0, 5), "%PDF-");
        if (item.id === "pdf-capy") assert.equal(item.ascii.slice(0, 8), "%PDF-2.0");
      } else if (item.id === "ps" || item.id === "eps") {
        assert.match(item.ascii, /^%!PS-Adobe/);
      } else if (item.id === "svg" || item.id === "svg-plain" || item.id === "svg-optimized") {
        assert.match(item.ascii, /<svg|<\?xml/);
      } else if (item.id === "svgz" || item.id === "svgz-plain") {
        assert.deepEqual(item.head.slice(0, 2), [0x1f, 0x8b]);
      } else if (item.id === "zip" || item.id === "odg" || item.id === "zip-jessyink" || item.id === "pdf-latex" || item.id === "ps-latex" || item.id === "eps-latex") {
        assert.equal(item.ascii.slice(0, 2), "PK");
      } else if (item.id === "wmf") {
        assert.equal(item.head[0], 0xd7);
      } else if (item.id === "emf") {
        assert.equal(item.head[0], 1);
      } else if (item.id === "gpl") {
        assert.match(item.ascii, /^GIMP Palette/);
      } else if (item.id === "hpgl") {
        assert.match(item.ascii, /^IN;/);
      } else if (item.id === "html") {
        assert.match(item.ascii, /<!DOCTYPE html>/);
      } else if (item.id === "fxg") {
        assert.match(item.ascii, /fxg/);
      } else if (item.id === "tex") {
        assert.match(item.ascii, /documentclass/);
      } else if (item.id === "pov") {
        assert.match(item.ascii, /PovRay|camera/);
      } else if (item.id === "dxf" || item.id === "dxf12") {
        assert.match(item.ascii, /SECTION/);
      } else if (item.id === "tar") {
        assert.ok(item.length > 512);
      } else if (item.id === "sif") {
        assert.match(item.ascii, /canvas/);
      } else if (item.id === "xaml") {
        assert.match(item.ascii, /Canvas/);
      } else if (item.id === "xcf") {
        assert.equal(item.ascii.slice(0, 9), "gimp xcf ");
      } else {
        throw new Error("No browser validator for " + item.id);
      }
    }
  });
});
