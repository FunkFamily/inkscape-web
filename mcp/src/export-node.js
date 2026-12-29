// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const path = require("node:path");
const { chromium } = require("playwright-core");
const { chromePath, TIME_LIMIT_MS } = require("./browser");

const formats = require(path.resolve(__dirname, "../../web/js/export-formats.js"));

let browserPromise = null;

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      executablePath: chromePath(),
      headless: true,
      args: ["--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage"],
    });
  }
  return browserPromise;
}

async function closeExportBrowser() {
  if (!browserPromise) return;
  const browser = await browserPromise;
  browserPromise = null;
  await browser.close();
}

async function rasterize(request) {
  const width = Math.max(1, Math.round(request.width || 1));
  const height = Math.max(1, Math.round(request.height || 1));
  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: { width, height },
    javaScriptEnabled: true,
    offline: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(TIME_LIMIT_MS);
  try {
    const bg = request.background || (request.mimeType === "image/jpeg" ? "#ffffff" : "transparent");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;background:${bg};}
      svg{display:block;width:${width}px;height:${height}px;}
    </style></head><body>${request.svg}</body></html>`;
    await page.setContent(html, { waitUntil: "domcontentloaded", timeout: TIME_LIMIT_MS });
    const mime = request.mimeType || "image/png";
    const quality = request.quality == null ? 0.9 : (Number(request.quality) > 1 ? Number(request.quality) / 100 : Number(request.quality));
    const drawn = await page.evaluate(async ({ w, h, mimeType, q, background }) => {
      const svg = document.querySelector("svg");
      const xml = new XMLSerializer().serializeToString(svg);
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, w, h);
      } else if (mimeType === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL(mimeType, q);
      return {
        dataUrl,
        rgba: Array.from(ctx.getImageData(0, 0, w, h).data),
      };
    }, {
      w: width,
      h: height,
      mimeType: mime,
      q: quality,
      background: request.background || null,
    });
    const comma = drawn.dataUrl.indexOf(",");
    const bytes = Buffer.from(drawn.dataUrl.slice(comma + 1), "base64");
    return {
      bytes: new Uint8Array(bytes),
      mimeType: mime,
      width,
      height,
      rgba: request.needRgba ? Uint8ClampedArray.from(drawn.rgba) : null,
    };
  } finally {
    await context.close();
  }
}

async function exportEngineDocument(engine, format, options) {
  engine.requireOpen();
  return formats.exportDocument({
    format,
    options: options || {},
    svg: engine.saveSvg(),
    state: engine.state(),
    rasterize,
    rasterRenderer: "mcp-chrome-canvas",
  });
}

module.exports = {
  listExportFormats: formats.listExportFormats,
  resolveFormat: formats.resolveFormat,
  exportEngineDocument,
  closeExportBrowser,
  rasterize,
};
