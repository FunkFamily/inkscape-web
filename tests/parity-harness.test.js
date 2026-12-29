// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const harness = require("../scripts/parity/harness");

describe("parity harness", () => {
  it("finds Chrome for browser export", () => {
    assert.ok(harness.findChrome(), "Chrome is required for the harness");
  });

  it("compares two identical PNG files as a match", async () => {
    const dir = harness.tempDir("ink-harness-");
    const sample = path.join(harness.ROOT, "web", "samples", "two-rects.svg");
    const png = path.join(dir, "sample.png");
    const inkscape = harness.findInkscape();
    if (!inkscape) {
      assert.ok(fs.existsSync(sample));
      return;
    }
    const exported = harness.runInkscape(inkscape, ["--export-filename=" + png, "--export-type=png", sample]);
    assert.equal(exported.ok, true, exported.stderr);
    const copy = path.join(dir, "copy.png");
    fs.copyFileSync(png, copy);
    const comparison = harness.comparePngFiles(png, copy);
    assert.equal(comparison.match, true, comparison.reason);
  });

  it("does not treat different bytes as a match", () => {
    const comparison = harness.compareBytes(Buffer.from("abc"), Buffer.from("abd"));
    assert.equal(comparison.match, false);
  });
});
