// SPDX-License-Identifier: GPL-3.0-or-later
"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, openSession, callTool } = require("./helpers");
const { closeBrowser } = require("../src/browser");

const CARD = `<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; background: #f4f1ea; font-family: sans-serif; }
    .card {
      margin: 24px;
      width: 280px;
      padding: 16px;
      background: #ffffff;
      border: 2px solid #1b1b1b;
      border-radius: 16px;
    }
    h1 { margin: 0 0 8px 0; font-size: 22px; color: #1b1b1b; }
    p { margin: 0; font-size: 14px; color: #333333; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Studio card</h1>
    <p>Rounded corners and text.</p>
  </div>
</body>
</html>`;

const INLINE_SVG = `<div>
  <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">
    <circle cx="20" cy="20" r="16" fill="#4f8cc9"></circle>
  </svg>
</div>`;

const MALICIOUS = `<div style="width:40px;height:40px;background:#e85d4c" onclick="alert(1)">
  <script>window.__pwned = 1; fetch("https://example.com/steal")</script>
  <img src="https://example.com/pixel.png" width="10" height="10">
  <iframe src="file:///etc/passwd"></iframe>
  <svg><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><script>alert(2)</script></body></foreignObject></svg>
</div>`;

describe("apply_html", () => {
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

  it("turns a rounded card with text into editable objects", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: CARD, mode: "replace", target: "new", width: 360, height: 220,
    }, 20);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const data = res.json.result.structuredContent;
    assert.ok(data.ids.length >= 3);
    assert.match(data.svg, /<rect /);
    assert.match(data.svg, /rx="/);
    assert.match(data.svg, /Studio card/);
    assert.match(data.svg, /Rounded corners and text/);
    assert.doesNotMatch(data.svg, /<image /);
  });

  it("passes inline SVG through after sanitizing", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: INLINE_SVG, mode: "replace", target: "new", width: 80, height: 80,
    }, 21);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /<(circle|ellipse) /);
    assert.match(svg, /#4f8cc9|fill:#4f8cc9/);
    assert.match(svg, /cx="20"/);
  });

  it("turns a CSS gradient into a gradient fill", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:120px;height:60px;background:linear-gradient(90deg, #e85d4c, #4f8cc9)"></div>`,
      mode: "replace", target: "new", width: 160, height: 100,
    }, 23);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /<linearGradient /);
    assert.match(svg, /fill:url\(#htmlgrad/);
    assert.match(svg, /<rect /);
    assert.doesNotMatch(svg, /<image /);
  });

  it("turns a box shadow into an editable shadow object", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="margin:20px;width:80px;height:40px;background:#ffffff;box-shadow:6px 8px 0 #1b1b1b"></div>`,
      mode: "replace", target: "new", width: 160, height: 120,
    }, 24);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    const rects = svg.match(/<rect /g) || [];
    assert.ok(rects.length >= 2, svg);
    assert.match(svg, /fill:#1b1b1b|fill:rgb\(27, 27, 27\)/);
  });

  it("turns a data URI image into an image object", async () => {
    const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const res = await callTool(server.port, session, "apply_html", {
      html: `<img src="${pixel}" width="24" height="24" alt="">`,
      mode: "replace", target: "new", width: 80, height: 80,
    }, 25);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /<image /);
    assert.match(svg, /data:image\/png;base64,/);
    assert.doesNotMatch(svg, /<script/i);
  });

  it("turns an inset shadow into a clipped path", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="margin:16px;width:80px;height:40px;background:#ffffff;box-shadow:inset 4px 4px 0 #1b1b1b"></div>`,
      mode: "replace", target: "new", width: 140, height: 100,
    }, 26);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /clip-path="url\(#htmlclip/);
    assert.match(svg, /fill-rule:evenodd|fill-rule="evenodd"/);
  });

  it("turns a conic gradient into wedge paths", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:60px;height:60px;background:conic-gradient(#e85d4c, #4f8cc9)"></div>`,
      mode: "replace", target: "new", width: 80, height: 80,
    }, 27);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    const paths = svg.match(/<path /g) || [];
    assert.ok(paths.length >= 8, svg);
    assert.match(svg, /clip-path="url\(#htmlclip/);
  });

  it("turns a CSS filter into an SVG filter", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:50px;height:30px;background:#e85d4c;filter:grayscale(1)"></div>`,
      mode: "replace", target: "new", width: 80, height: 60,
    }, 28);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /<feColorMatrix /);
    assert.match(svg, /filter="url\(#htmlfilter/);
  });

  it("keeps background image size, position, and repeat", async () => {
    const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const placed = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:80px;height:40px;background-image:url('${pixel}');background-size:20px 10px;background-position:8px 6px;background-repeat:no-repeat"></div>`,
      mode: "replace", target: "new", width: 100, height: 60,
    }, 29);
    assert.equal(placed.json.result.isError, undefined, JSON.stringify(placed.json));
    const placedSvg = placed.json.result.structuredContent.svg;
    assert.match(placedSvg, /<image /);
    assert.match(placedSvg, /width="20"/);
    assert.match(placedSvg, /height="10"/);
    assert.match(placedSvg, /clip-path="url\(#htmlclip/);

    const repeated = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:80px;height:40px;background-image:url('${pixel}');background-size:20px 10px;background-repeat:repeat"></div>`,
      mode: "replace", target: "new", width: 100, height: 60,
    }, 30);
    assert.equal(repeated.json.result.isError, undefined, JSON.stringify(repeated.json));
    assert.match(repeated.json.result.structuredContent.svg, /<pattern /);
  });

  it("saves a 3D transform as the visible outline", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="margin:30px;width:80px;height:40px;background:#e85d4c;transform:rotateY(35deg)"></div>`,
      mode: "replace", target: "new", width: 180, height: 120,
    }, 31);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const data = res.json.result.structuredContent;
    assert.match(data.svg, /<path /);
    assert.ok(data.warnings.some((warning) => /3D transform/.test(warning)));
  });

  it("turns non-uniform corner radii into a path", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:80px;height:40px;background:#4f8cc9;border-radius:4px 16px 8px 20px"></div>`,
      mode: "replace", target: "new", width: 100, height: 60,
    }, 32);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /<path /);
    assert.match(svg, /A 16 /);
  });

  it("includes parent perspective in a 3D outline", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="perspective:240px"><div style="margin:40px;width:80px;height:40px;background:#e85d4c;transform:rotateY(40deg)"></div></div>`,
      mode: "replace", target: "new", width: 220, height: 160,
    }, 33);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    const path = svg.match(/d="M ([^"]+)"/);
    assert.ok(path, svg);
    const nums = path[1].match(/-?\d*\.?\d+/g).map(Number);
    const left = Math.hypot(nums[6] - nums[0], nums[7] - nums[1]);
    const right = Math.hypot(nums[4] - nums[2], nums[5] - nums[3]);
    assert.ok(Math.abs(left - right) > 1, svg);
  });

  it("sizes a cover background from the picture's natural size", async () => {
    const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const res = await callTool(server.port, session, "apply_html", {
      html: `<div style="width:80px;height:40px;background-image:url('${pixel}');background-size:cover;background-repeat:no-repeat"></div>`,
      mode: "replace", target: "new", width: 100, height: 60,
    }, 34);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const svg = res.json.result.structuredContent.svg;
    assert.match(svg, /<image /);
    assert.match(svg, /width="80"/);
    assert.match(svg, /height="80"/);
  });

  it("blocks script and external fetches", async () => {
    const res = await callTool(server.port, session, "apply_html", {
      html: MALICIOUS, mode: "replace", target: "new", width: 120, height: 80,
    }, 22);
    assert.equal(res.json.result.isError, undefined, JSON.stringify(res.json));
    const data = res.json.result.structuredContent;
    assert.doesNotMatch(data.svg, /<script/i);
    assert.doesNotMatch(data.svg, /onclick/i);
    assert.doesNotMatch(data.svg, /example\.com/);
    assert.doesNotMatch(data.svg, /foreignObject/i);
    assert.doesNotMatch(data.svg, /passwd/);
    assert.ok(Array.isArray(data.blocked));
    assert.ok(data.blocked.some((url) => String(url).includes("example.com")));
    assert.match(data.svg, /<rect /);
  });
});
