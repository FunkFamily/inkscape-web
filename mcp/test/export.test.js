// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const { startServer, openSession, callTool } = require("./helpers");
const { closeExportBrowser } = require("../src/export-node");
const formats = require("../../web/js/export-formats.js");

function gunzip(buf) {
  return zlib.gunzipSync(buf);
}

function assertValid(format, bytes) {
  const buf = Buffer.from(bytes);
  assert.ok(buf.length > 8, format + " was empty");
  if (format === "svg" || format === "svg-plain" || format === "svg-optimized") {
    const text = buf.toString("utf8");
    assert.match(text, /<svg[\s>]/);
    if (format !== "svg") assert.doesNotMatch(text, /inkscape:/);
  } else if (format === "svgz" || format === "svgz-plain") {
    assert.equal(buf[0], 0x1f);
    assert.equal(buf[1], 0x8b);
    assert.match(gunzip(buf).toString("utf8"), /<svg[\s>]/);
  } else if (format === "png" || format === "png-optimized") {
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  } else if (format === "jpeg") {
    assert.equal(buf[0], 0xff);
    assert.equal(buf[1], 0xd8);
    assert.equal(buf[2], 0xff);
  } else if (format === "webp") {
    assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(buf.subarray(8, 12).toString("ascii"), "WEBP");
  } else if (format === "tiff") {
    assert.equal(buf.subarray(0, 4).toString("ascii"), "II*\0");
  } else if (format === "gif") {
    assert.match(buf.subarray(0, 6).toString("ascii"), /^GIF8[79]a$/);
  } else if (format === "pdf" || format === "pdf-capy" || format === "pdf-scribus") {
    assert.equal(buf.subarray(0, 5).toString("ascii"), "%PDF-");
    assert.match(buf.toString("latin1"), /%%EOF/);
    if (format === "pdf-capy") assert.equal(buf.subarray(0, 8).toString("ascii"), "%PDF-2.0");
  } else if (format === "ps" || format === "eps") {
    assert.match(buf.toString("ascii"), /^%!PS-Adobe/);
    if (format === "eps") assert.match(buf.toString("ascii"), /EPSF/);
  } else if (format === "dxf" || format === "dxf12") {
    const text = buf.toString("utf8");
    assert.match(text, /SECTION/);
    assert.match(text, /EOF/);
  } else if (format === "hpgl") {
    assert.match(buf.toString("ascii"), /^IN;/);
  } else if (format === "pov") {
    assert.match(buf.toString("utf8"), /camera/);
  } else if (format === "odg") {
    assert.equal(buf.subarray(0, 2).toString("ascii"), "PK");
    assert.match(buf.toString("utf8"), /opendocument\.graphics/);
  } else if (format === "tex") {
    assert.match(buf.toString("utf8"), /\\documentclass/);
  } else if (format === "html") {
    assert.match(buf.toString("utf8"), /<canvas /);
  } else if (format === "fxg") {
    assert.match(buf.toString("utf8"), /<fxg[\s>]/);
  } else if (format === "emf") {
    assert.equal(buf.readUInt32LE(0), 1);
    assert.equal(buf.subarray(40, 44).toString("ascii"), " EMF");
  } else if (format === "wmf") {
    assert.equal(buf.readUInt32LE(0), 0x9ac6cdd7);
  } else if (format === "tar") {
    assert.equal(buf.subarray(257, 262).toString("ascii"), "ustar");
  } else if (format === "zip" || format === "zip-jessyink" || format === "pdf-latex" || format === "ps-latex" || format === "eps-latex") {
    assert.equal(buf.subarray(0, 2).toString("ascii"), "PK");
    if (format === "pdf-latex") assert.match(buf.toString("latin1"), /drawing\.pdf_tex/);
    if (format === "ps-latex") assert.match(buf.toString("latin1"), /drawing\.ps_tex/);
    if (format === "eps-latex") assert.match(buf.toString("latin1"), /drawing\.eps_tex/);
  } else if (format === "gpl") {
    assert.match(buf.toString("utf8"), /^GIMP Palette/);
  } else if (format === "sif") {
    assert.match(buf.toString("utf8"), /<canvas[\s>]/);
  } else if (format === "xaml") {
    assert.match(buf.toString("utf8"), /<Canvas[\s>]/);
  } else if (format === "xcf") {
    assert.equal(buf.subarray(0, 9).toString("ascii"), "gimp xcf ");
  } else {
    throw new Error("No validator for " + format);
  }
}

describe("export formats", () => {
  let server;
  let session;

  before(async () => {
    server = await startServer();
    ({ session } = await openSession(server.port));
    await callTool(server.port, session, "create_document", { width: 200, height: 120 }, 3);
    const rect = await callTool(server.port, session, "add_shape", {
      type: "rect", x: 20, y: 20, width: 80, height: 50,
    }, 4);
    await callTool(server.port, session, "set_style", {
      ids: [rect.json.result.structuredContent.id], fill: "#e85d4c", stroke: "#1b1b1b", stroke_width: 2,
    }, 5);
    await callTool(server.port, session, "add_text", { x: 24, y: 90, text: "Hi" }, 6);
  });

  after(async () => {
    if (server && server.child) server.child.kill("SIGTERM");
    await closeExportBrowser();
  });

  it("lists every Inkscape output format and marks unfinished ones", async () => {
    const listed = await callTool(server.port, session, "list_export_formats", {}, 7);
    const data = listed.json.result.structuredContent;
    assert.ok(data.inkscapeSource.commit);
    const ids = data.formats.map((item) => item.id);
    for (const id of [
      "svg", "svg-plain", "svg-optimized", "svgz", "svgz-plain", "png", "png-optimized",
      "jpeg", "tiff", "webp", "gif", "pdf", "pdf-capy", "pdf-scribus", "ps", "eps",
      "emf", "wmf", "pov", "odg", "tex", "dxf", "dxf12", "hpgl", "html", "fxg",
      "sif", "tar", "zip", "zip-jessyink", "gpl", "xcf", "xaml",
      "pdf-latex", "ps-latex", "eps-latex",
    ]) {
      assert.ok(ids.includes(id), "missing format " + id);
    }
    const unavailable = data.formats.filter((item) => !item.available);
    for (const item of unavailable) {
      assert.ok(item.unavailableReason, item.id + " needs a reason");
    }
    const xaml = data.formats.find((item) => item.id === "xaml");
    assert.equal(xaml.available, true);
    const latex = data.formats.find((item) => item.id === "pdf-latex");
    assert.match(latex.note, /pdf_tex/);
    const pdf = data.formats.find((item) => item.id === "pdf");
    assert.ok(pdf.options.some((opt) => opt.name === "pdfVersion"));
    assert.ok(pdf.options.some((opt) => opt.name === "bleed"));
    const png = data.formats.find((item) => item.id === "png");
    assert.ok(png.options.some((opt) => opt.name === "dpi"));
    assert.ok(png.options.some((opt) => opt.name === "area"));
    assert.ok(png.options.some((opt) => opt.name === "background"));
  });

  it("refuses an unknown format", async () => {
    const res = await callTool(server.port, session, "export", { format: "not-a-real-format" }, 8);
    assert.equal(res.json.result.isError, true);
    assert.match(res.json.result.content[0].text, /Unknown export format/);
  });

  it("exports the sample drawing to every format claimed to work", async () => {
    const claimed = formats.listExportFormats().formats.filter((item) => item.available);
    assert.ok(claimed.length >= 20);
    let id = 20;
    for (const format of claimed) {
      const res = await callTool(server.port, session, "export", { format: format.id, dpi: 96 }, id++);
      assert.equal(res.json.result.isError, undefined, format.id + " " + JSON.stringify(res.json.result));
      const data = res.json.result.structuredContent;
      assert.equal(data.fallback, null);
      const bytes = Buffer.from(data.base64, "base64");
      assertValid(format.id, bytes);
    }
  });

  it("exports JessyInk layers as PNG files in a zip", async () => {
    const res = await callTool(server.port, session, "export", { format: "zip-jessyink", type: "png", resolution: 96 }, 90);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json.result));
    const bytes = Buffer.from(res.json.result.structuredContent.base64, "base64");
    assert.equal(bytes.subarray(0, 2).toString("ascii"), "PK");
    assert.match(bytes.toString("latin1"), /\.png/);
    assert.equal(bytes.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47])), true);
  });
});
