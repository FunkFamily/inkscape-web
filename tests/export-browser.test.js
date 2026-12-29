// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const harness = require("../scripts/parity/harness");
const formats = require("../web/js/export-formats.js");

describe("browser export", () => {
  let server;
  let browser;
  let page;

  before(async () => {
    server = await harness.startStaticServer();
    browser = await harness.launchBrowser();
    page = await harness.openEditor(browser, server.address().port);
    const svg = fs.readFileSync(path.join(harness.ROOT, "web", "samples", "two-rects.svg"), "utf8");
    await harness.loadSvgInEditor(page, svg);
  });

  after(async () => {
    if (page) await page.close();
    if (browser) await browser.close();
    if (server) server.close();
  });

  it("fills the Export dialog with the Inkscape format list", async () => {
    const count = await page.evaluate(() => {
      const strip = document.querySelector('#dialog-strip button[data-dialog="export"]');
      if (strip) strip.click();
      const select = document.getElementById("export-format");
      return select ? select.options.length : 0;
    });
    const claimed = formats.listExportFormats().formats.length;
    assert.equal(count, claimed);
  });

  it("exports every claimed format in the browser", async () => {
    const claimed = formats.listExportFormats().formats.filter((item) => item.available).map((item) => item.id);
    for (const id of claimed) {
      const exported = await harness.exportInBrowser(page, id, { dpi: 96 });
      assert.ok(exported.bytes.length > 8, id + " was empty");
      if (id === "png" || id === "png-optimized") {
        assert.deepEqual(exported.bytes.slice(0, 8), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      } else if (id === "pdf" || id === "pdf-capy" || id === "pdf-scribus") {
        assert.equal(String.fromCharCode(...exported.bytes.slice(0, 5)), "%PDF-");
      } else if (id === "svg" || id === "svg-plain" || id === "svg-optimized") {
        const text = Buffer.from(exported.bytes).toString("utf8");
        assert.match(text, /<svg[\s>]/);
      }
    }
  });
});
