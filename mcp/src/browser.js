// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");
const { sanitizeMarkup, sanitizeSvgFragment, isSafeUrl } = require("./sanitize");

const HTML_LIMIT = 256 * 1024;
const TIME_LIMIT_MS = 8000;
const MAX_OBJECTS = 1500;

let browserPromise = null;

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Chrome or Chromium was not found. Set CHROME_PATH to the browser binary.");
}

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      executablePath: chromePath(),
      headless: true,
      args: [
        "--disable-javascript",
        "--disable-gpu",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-background-networking",
        "--disable-sync",
        "--disable-extensions",
        "--no-first-run",
        "--proxy-server=http://127.0.0.1:9",
        "--host-resolver-rules=MAP * ~NOTFOUND",
      ],
    });
  }
  return browserPromise;
}

async function closeBrowser() {
  if (!browserPromise) return;
  const browser = await browserPromise;
  browserPromise = null;
  await browser.close();
}

function blockedUrl(url) {
  if (!url) return false;
  if (url === "about:blank" || url.startsWith("data:")) return false;
  if (url.startsWith("blob:")) return true;
  return !isSafeUrl(url);
}

async function withPage(width, height, fn) {
  const browser = await getBrowser();
  const context = await browser.newContext({
    javaScriptEnabled: false,
    offline: true,
    viewport: { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) },
    bypassCSP: false,
  });
  const blocked = [];
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("data:") || url === "about:blank") return route.continue();
    blocked.push(url);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(TIME_LIMIT_MS);
  try {
    return await fn(page, blocked);
  } finally {
    await context.close();
  }
}

function wrapHtml(html, width, height) {
  const trimmed = html.trim();
  const hasHtml = /<html[\s>]/i.test(trimmed);
  const body = hasHtml ? trimmed : `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${trimmed}</body></html>`;
  const style = `<style>html,body{margin:0;padding:0;width:${width}px;min-height:${height}px;}</style>`;
  if (/<head[\s>]/i.test(body)) return body.replace(/<head([^>]*)>/i, `<head$1>${style}`);
  return body.replace(/<html([^>]*)>/i, `<html$1><head>${style}</head>`);
}

async function renderHtml(html, options) {
  const source = String(html || "");
  if (!source.trim()) throw new Error("HTML is empty.");
  if (Buffer.byteLength(source, "utf8") > HTML_LIMIT) {
    throw new Error("HTML is larger than " + HTML_LIMIT + " bytes.");
  }
  const width = Number(options.width) > 0 ? Number(options.width) : 800;
  const height = Number(options.height) > 0 ? Number(options.height) : 600;
  const stripped = [];
  const urlRe = /\s(?:href|src|xlink:href|action|poster)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match;
  while ((match = urlRe.exec(source))) {
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (value && !value.startsWith("#") && !/^data:/i.test(value.trim())) stripped.push(value);
  }
  const clean = sanitizeMarkup(source);
  const pageHtml = wrapHtml(clean, width, height);
  const walker = fs.readFileSync(path.join(__dirname, "../html/layout-walk.js"), "utf8");

  const started = Date.now();
  const result = await Promise.race([
    withPage(width, height, async (page, blocked) => {
      await page.setContent(pageHtml, { waitUntil: "domcontentloaded", timeout: TIME_LIMIT_MS });
      const layout = await page.evaluate(walker);
      return { layout, blocked };
    }),
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("HTML rendering timed out after " + TIME_LIMIT_MS + " ms.")), TIME_LIMIT_MS + 500);
    }),
  ]);
  if (Date.now() - started > TIME_LIMIT_MS + 500) {
    throw new Error("HTML rendering timed out after " + TIME_LIMIT_MS + " ms.");
  }
  if (!result.layout || !Array.isArray(result.layout.items)) {
    throw new Error("HTML layout did not return drawable objects.");
  }
  if (result.layout.items.length > MAX_OBJECTS) {
    throw new Error("HTML produced more than " + MAX_OBJECTS + " objects.");
  }
  for (const item of result.layout.items) {
    if (item.kind === "svg") item.markup = sanitizeSvgFragment(item.markup);
  }
  return {
    width,
    height,
    items: result.layout.items,
    warnings: result.layout.warnings || [],
    blocked: [...new Set([...(result.blocked || []), ...stripped])],
  };
}

async function svgToPng(svg, width, height) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff;}svg{display:block;}</style></head><body>${svg}</body></html>`;
  return withPage(w, h, async (page) => {
    await page.setContent(html, { waitUntil: "domcontentloaded", timeout: TIME_LIMIT_MS });
    const buf = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: w, height: h } });
    return buf;
  });
}

module.exports = {
  HTML_LIMIT,
  TIME_LIMIT_MS,
  MAX_OBJECTS,
  renderHtml,
  svgToPng,
  closeBrowser,
  chromePath,
};
