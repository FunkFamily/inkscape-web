// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const formats = require("../web/js/export-formats.js");

const SAMPLE_SVG = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120"><g id="layer1"><rect id="r1" x="20" y="20" width="80" height="50" fill="#e85d4c" stroke="#1b1b1b" stroke-width="2"/></g></svg>`;

const SAMPLE_STATE = {
  width: 200,
  height: 120,
  selection: ["r1"],
  layers: [{
    id: "layer1",
    type: "layer",
    label: "Layer 1",
    visible: true,
    children: [{
      id: "r1",
      type: "rect",
      x: 20, y: 20, w: 80, h: 50,
      fill: "#e85d4c",
      stroke: "#1b1b1b",
      strokeWidth: 2,
      opacity: 1,
      d: "M 20 20 H 100 V 70 H 20 Z",
    }],
  }],
};

function fakeRaster(request) {
  const width = request.width;
  const height = request.height;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 232;
    rgba[i + 1] = 93;
    rgba[i + 2] = 76;
    rgba[i + 3] = 255;
  }
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
  return Promise.resolve({
    bytes: request.mimeType === "image/jpeg" ? Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]) : request.mimeType === "image/webp" ? Buffer.from("RIFF0000WEBPVP8 ") : png,
    mimeType: request.mimeType,
    width,
    height,
    rgba,
  });
}

function assertValid(format, bytes) {
  const buf = Buffer.from(bytes);
  assert.ok(buf.length > 8, format + " was empty");
  if (format === "svg" || format === "svg-plain" || format === "svg-optimized") {
    assert.match(buf.toString("utf8"), /<svg[\s>]/);
  } else if (format === "svgz" || format === "svgz-plain") {
    assert.equal(buf[0], 0x1f);
    assert.equal(buf[1], 0x8b);
    assert.match(zlib.gunzipSync(buf).toString("utf8"), /<svg[\s>]/);
  } else if (format === "png" || format === "png-optimized") {
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  } else if (format === "jpeg") {
    assert.equal(buf[0], 0xff);
    assert.equal(buf[1], 0xd8);
  } else if (format === "webp") {
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF");
  } else if (format === "tiff") {
    assert.equal(buf.subarray(0, 2).toString("ascii"), "II");
  } else if (format === "gif") {
    assert.match(buf.subarray(0, 6).toString("ascii"), /^GIF8[79]a$/);
  } else if (format === "pdf" || format === "pdf-capy" || format === "pdf-scribus") {
    assert.equal(buf.subarray(0, 5).toString("ascii"), "%PDF-");
  } else if (format === "ps" || format === "eps") {
    assert.match(buf.toString("ascii"), /^%!PS-Adobe/);
  } else if (format === "zip" || format === "odg" || format === "zip-jessyink" || format === "pdf-latex" || format === "ps-latex" || format === "eps-latex") {
    assert.equal(buf.subarray(0, 2).toString("ascii"), "PK");
  } else if (format === "xcf") {
    assert.equal(buf.subarray(0, 9).toString("ascii"), "gimp xcf ");
  }
}

describe("export format catalog", () => {
  it("lists the Inkscape output formats from current source", () => {
    const listed = formats.listExportFormats();
    assert.equal(listed.inkscapeSource.commit, "4c39eccb3adaa568a8b535c4a522058c57405a65");
    const ids = listed.formats.map((item) => item.id);
    for (const id of [
      "svg", "svg-plain", "svg-optimized", "svgz", "svgz-plain", "png", "png-optimized",
      "jpeg", "tiff", "webp", "gif", "pdf", "pdf-capy", "pdf-scribus", "ps", "eps",
      "emf", "wmf", "pov", "odg", "tex", "dxf", "dxf12", "hpgl", "html", "fxg",
      "sif", "tar", "zip", "zip-jessyink", "gpl", "xcf", "xaml",
      "pdf-latex", "ps-latex", "eps-latex",
    ]) {
      assert.ok(ids.includes(id), "missing format " + id);
    }
    const scour = listed.formats.find((item) => item.id === "svg-optimized");
    assert.ok(scour.options.some((opt) => opt.name === "simplifyColors"));
    const xaml = listed.formats.find((item) => item.id === "xaml");
    assert.ok(xaml.options.some((opt) => opt.name === "swatchTreatment"));
    const png = listed.formats.find((item) => item.id === "png");
    assert.ok(png.options.some((opt) => opt.name === "pngBitdepth"));
    const pdf = listed.formats.find((item) => item.id === "pdf");
    assert.ok(pdf.options.some((opt) => opt.name === "pdfVersion"));
  });

  it("writes every claimed format from a sample drawing", async () => {
    const claimed = formats.listExportFormats().formats.filter((item) => item.available);
    assert.ok(claimed.length >= 30);
    for (const format of claimed) {
      const exported = await formats.exportDocument({
        format: format.id,
        options: { dpi: 96 },
        svg: SAMPLE_SVG,
        state: SAMPLE_STATE,
        rasterize: fakeRaster,
        rasterRenderer: "test-stub",
      });
      assertValid(format.id, exported.bytes);
    }
  });
});
