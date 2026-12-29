// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startServer, rpc, openSession, callTool } = require("./helpers");
const { closeBrowser } = require("../src/browser");
const { GUIDE_PATH, PROMPT_NAME, RESOURCE_URI, readFullGuide } = require("../src/guide");

const EXAMPLES = [
  {
    name: "logo",
    file: "logo.html",
    width: 480,
    height: 240,
    expectSvg: ["NORTHLINE", "Field studio", "mark-tile", "mark-dot"],
  },
  {
    name: "flyer",
    file: "flyer.html",
    width: 600,
    height: 800,
    expectSvg: ["Harbor Repair Co.", "Spring visit", "linearGradient", "555-0148"],
  },
  {
    name: "icons",
    file: "icons.html",
    width: 400,
    height: 140,
    expectSvg: ["Home", "Search", "Add", "Done", "home-bg", "search-ring"],
  },
  {
    name: "chart",
    file: "chart.html",
    width: 640,
    height: 400,
    expectSvg: ["Jobs closed by quarter", "Q1", "Q3", "clip-path"],
  },
  {
    name: "edit-card",
    file: "edit-card.html",
    width: 420,
    height: 260,
    expectSvg: ["Open today", "Walk-in repairs", "rx="],
  },
];

function exampleHtml(file) {
  return fs.readFileSync(path.join(__dirname, "../examples", file), "utf8");
}

describe("HTML drawing guide", () => {
  let server;
  let session;

  before(async () => {
    server = await startServer();
    ({ session } = await openSession(server.port));
  });

  after(async () => {
    if (server && server.child) server.child.kill("SIGTERM");
    await closeBrowser();
  });

  it("returns a short guide in initialize instructions", async () => {
    const { init } = await openSession(server.port);
    const instructions = init.json.result.instructions;
    assert.equal(typeof instructions, "string");
    assert.match(instructions, /html_drawing_guide/);
    assert.match(instructions, /guide:\/\/html-drawing/);
    assert.match(instructions, /apply_html/);
    assert.match(instructions, /conic gradients/);
    assert.match(instructions, /flat outline/);
    assert.match(instructions, /SVG/);
    assert.match(instructions, /PNG/);
    assert.doesNotMatch(instructions, /PDF export is available/i);
    assert.ok(init.json.result.capabilities.prompts);
    assert.ok(init.json.result.capabilities.resources);
  });

  it("exposes the full guide as a prompt and a resource", async () => {
    const guide = readFullGuide();
    assert.equal(guide, fs.readFileSync(GUIDE_PATH, "utf8"));
    assert.match(guide, /conic-gradient/);
    assert.match(guide, /inset/);
    assert.match(guide, /flat outline/);
    assert.match(guide, /full Inkscape export list/);
    assert.match(guide, /get_svg/);
    assert.match(guide, /export_png/);
    assert.doesNotMatch(guide, /export_pdf/);

    const prompts = await rpc(server.port, { jsonrpc: "2.0", id: 30, method: "prompts/list" }, { "Mcp-Session-Id": session });
    assert.equal(prompts.json.result.prompts[0].name, PROMPT_NAME);

    const prompt = await rpc(server.port, {
      jsonrpc: "2.0",
      id: 31,
      method: "prompts/get",
      params: { name: PROMPT_NAME },
    }, { "Mcp-Session-Id": session });
    assert.equal(prompt.json.result.messages[0].content.text, guide);

    const resources = await rpc(server.port, { jsonrpc: "2.0", id: 32, method: "resources/list" }, { "Mcp-Session-Id": session });
    assert.equal(resources.json.result.resources[0].uri, RESOURCE_URI);

    const resource = await rpc(server.port, {
      jsonrpc: "2.0",
      id: 33,
      method: "resources/read",
      params: { uri: RESOURCE_URI },
    }, { "Mcp-Session-Id": session });
    assert.equal(resource.json.result.contents[0].text, guide);
    assert.equal(resource.json.result.contents[0].mimeType, "text/markdown");
  });

  it("keeps each worked example in the guide", () => {
    const guide = readFullGuide();
    for (const example of EXAMPLES) {
      const html = exampleHtml(example.file).trim();
      assert.ok(guide.includes(html), "guide is missing example " + example.name);
    }
  });

  for (const example of EXAMPLES) {
    it("runs the " + example.name + " example through apply_html", async () => {
      const res = await callTool(server.port, session, "apply_html", {
        html: exampleHtml(example.file),
        mode: "replace",
        target: "new",
        width: example.width,
        height: example.height,
      }, 40);
      assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
      const data = res.json.result.structuredContent;
      assert.ok(data.ids.length >= 3, example.name + " created too few objects");
      for (const token of example.expectSvg) {
        assert.match(data.svg, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      }
      if (example.name === "chart") {
        const paths = data.svg.match(/<path /g) || [];
        assert.ok(paths.length >= 8, data.svg);
      }
      assert.doesNotMatch(data.svg, /conic-gradient/i);
      assert.doesNotMatch(data.svg, /<script/i);
    });
  }

  it("edits the card example after apply_html", async () => {
    const created = await callTool(server.port, session, "create_document", { width: 420, height: 260 }, 50);
    assert.equal(created.json.result.isError, undefined);

    const applied = await callTool(server.port, session, "apply_html", {
      html: exampleHtml("edit-card.html"),
      mode: "replace",
      target: "current",
      width: 420,
      height: 260,
    }, 51);
    assert.equal(applied.json.result.isError, undefined, JSON.stringify(applied.json));

    const listed = await callTool(server.port, session, "list_objects", {}, 52);
    const objects = listed.json.result.structuredContent.objects;
    const card = objects.find((object) => object.type === "rect" && object.stroke && object.stroke !== "none");
    const title = objects.find((object) => object.type === "text" && object.text === "Open today");
    assert.ok(card, JSON.stringify(objects));
    assert.ok(title, JSON.stringify(objects));
    assert.equal(objects.some((object) => object.id === "shop-card"), false);

    const restyled = await callTool(server.port, session, "set_style", {
      ids: [card.id],
      fill: "#fff7e8",
      stroke: "#e85d4c",
      stroke_width: 3,
    }, 53);
    assert.match(restyled.json.result.structuredContent.svg, /#fff7e8/);

    await callTool(server.port, session, "set_style", { ids: [title.id], fill: "#e85d4c" }, 54);

    const groupIds = objects.filter((object) => object.type !== "layer").map((object) => object.id);
    const grouped = await callTool(server.port, session, "group", { ids: groupIds }, 55);
    assert.ok(grouped.json.result.structuredContent.id);

    const png = await callTool(server.port, session, "export_png", {}, 56);
    const buf = Buffer.from(png.json.result.structuredContent.pngBase64, "base64");
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

    const saved = await callTool(server.port, session, "save_document", { name: "shop-card.svg" }, 57);
    assert.equal(saved.json.result.structuredContent.name, "shop-card.svg");
  });
});
