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

  it("pins comparisons to the Inkscape 1.5-dev baseline", () => {
    assert.equal(harness.BASELINE.version, "Inkscape 1.5-dev (5ebced1, 2026-11-26)");
    assert.equal(harness.isBaselineVersion("Inkscape 1.2.2 (b0a8486541, 2022-12-01)"), false);
    assert.equal(harness.isBaselineVersion("Inkscape 1.4.2"), false);
    assert.equal(harness.isBaselineVersion("Inkscape 1.4.4"), false);
    const previous = process.env.INKSCAPE_BIN;
    process.env.INKSCAPE_BIN = "/usr/bin/inkscape";
    try {
      if (fs.existsSync("/usr/bin/inkscape")) {
        const systemVersion = harness.inkscapeVersion("/usr/bin/inkscape");
        if (!harness.isBaselineVersion(systemVersion)) {
          assert.equal(harness.findInkscape(), "");
          assert.throws(() => harness.requireBaseline(), /1\.5-dev/);
        }
      }
    } finally {
      if (previous == null) delete process.env.INKSCAPE_BIN;
      else process.env.INKSCAPE_BIN = previous;
    }
  });

  it("compares two identical PNG files as a match", async () => {
    const dir = harness.tempDir("ink-harness-");
    const sample = path.join(harness.ROOT, "web", "samples", "two-rects.svg");
    const png = path.join(dir, "sample.png");
    let inkscape = "";
    try {
      inkscape = harness.requireBaseline().bin;
    } catch (err) {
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
