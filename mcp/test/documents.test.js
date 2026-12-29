// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, TOKEN } = require("./helpers");

describe("document store and health", () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(() => {
    if (server && server.child) server.child.kill("SIGTERM");
  });

  it("serves health without a token", async () => {
    const res = await fetch("http://127.0.0.1:" + server.port + "/health");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ok");
  });

  it("saves and lists a shared SVG with the bearer token", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#e85d4c"/></svg>';
    const put = await fetch("http://127.0.0.1:" + server.port + "/api/documents/shared.svg", {
      method: "PUT",
      headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "image/svg+xml" },
      body: svg,
    });
    assert.equal(put.status, 200);

    const listed = await fetch("http://127.0.0.1:" + server.port + "/api/documents", {
      headers: { Authorization: "Bearer " + TOKEN },
    });
    assert.equal(listed.status, 200);
    const body = await listed.json();
    assert.ok(body.documents.includes("shared.svg"));

    const got = await fetch("http://127.0.0.1:" + server.port + "/api/documents/shared.svg", {
      headers: { Authorization: "Bearer " + TOKEN },
    });
    assert.equal(got.status, 200);
    const text = await got.text();
    assert.match(text, /#e85d4c/);
    assert.equal(server.stderr().includes(TOKEN), false);
  });
});
