#!/usr/bin/env node
/* SPDX-License-Identifier: GPL-3.0-or-later
 * Print the pinned Inkscape 1.5 baseline, or fail if that build is missing.
 */
"use strict";

const harness = require("./harness");

try {
  const baseline = harness.requireBaseline();
  console.log(baseline.version);
  console.log(baseline.bin);
  if (baseline.sha256) console.log("sha256 " + baseline.sha256);
} catch (err) {
  console.error(String(err.message || err));
  process.exit(1);
}
