// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, rpc, openSession, callTool, TOKEN } = require("./helpers");
const { createEngine } = require("../src/engine");

describe("MCP server", () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(() => {
    if (server && server.child) server.child.kill("SIGTERM");
  });

  it("rejects a missing bearer token", async () => {
    const res = await fetch("http://127.0.0.1:" + server.port + "/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    assert.equal(res.status, 401);
  });

  it("initializes, lists tools, draws, and exports a PNG", async () => {
    const { init, session } = await openSession(server.port);
    assert.equal(init.status, 200);
    assert.equal(init.json.result.serverInfo.name, "inkscape-web-mcp");
    assert.match(String(init.json.result.instructions || ""), /apply_html/);
    assert.ok(session);

    const listed = await rpc(server.port, { jsonrpc: "2.0", id: 2, method: "tools/list" }, { "Mcp-Session-Id": session });
    const names = listed.json.result.tools.map((tool) => tool.name);
    for (const name of [
      "create_document", "add_shape", "add_path", "add_text", "set_style", "group", "ungroup",
      "boolean_op", "transform", "list_objects", "get_svg", "export_png", "open_document",
      "save_document", "apply_html",
    ]) {
      assert.ok(names.includes(name), "missing tool " + name);
    }

    const created = await callTool(server.port, session, "create_document", { width: 200, height: 120 }, 3);
    assert.equal(created.json.result.isError, undefined);

    const rect = await callTool(server.port, session, "add_shape", {
      type: "rect", x: 20, y: 20, width: 80, height: 50,
    }, 4);
    const rectId = rect.json.result.structuredContent.id;
    assert.ok(rectId);

    const styled = await callTool(server.port, session, "set_style", {
      ids: [rectId], fill: "#e85d4c", stroke: "#1b1b1b", stroke_width: 2,
    }, 5);
    const svg = styled.json.result.structuredContent.svg;
    assert.match(svg, /style="[^"]*fill:#e85d4c/);
    assert.doesNotMatch(svg, /fill="#e85d4c"/);

    const text = await callTool(server.port, session, "add_text", { x: 24, y: 48, text: "Hello" }, 6);
    assert.ok(text.json.result.structuredContent.id);

    const saved = await callTool(server.port, session, "save_document", { name: "hello.svg" }, 7);
    assert.equal(saved.json.result.structuredContent.name, "hello.svg");

    const png = await callTool(server.port, session, "export_png", {}, 8);
    const b64 = png.json.result.structuredContent.pngBase64;
    const buf = Buffer.from(b64, "base64");
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(buf.readUInt32BE(16), 200);
    assert.equal(buf.readUInt32BE(20), 120);

    const engine = await createEngine();
    engine.loadSvg(svg);
    const state = engine.state();
    assert.equal(state.width, 200);
    assert.ok(JSON.stringify(state).includes(rectId));
    engine.destroy();

    assert.equal(server.stderr().includes(TOKEN), false);
  });
});
