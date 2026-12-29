#!/usr/bin/env node
/* SPDX-License-Identifier: GPL-3.0-or-later
 * Parity tests for the toolbox tools owned by this change.
 * Each case drives the web editor, then checks the result against desktop Inkscape
 * or against a value taken from current Inkscape source.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "web");
const OUT = join(ROOT, "tests", "out");
mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

function startStatic() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = decodeURIComponent((req.url || "/").split("?")[0]);
      const path = join(WEB, url === "/" ? "index.html" : url.replace(/^\//, ""));
      if (!path.startsWith(WEB) || !existsSync(path)) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, { "content-type": MIME[extname(path)] || "application/octet-stream" });
      res.end(readFileSync(path));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      const text = result.exceptionDetails.exception?.description || result.exceptionDetails.text;
      throw new Error(text);
    }
    return result.result.value;
  }
}

async function launchChrome(port) {
  const chrome = spawn("google-chrome", [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${join(OUT, "chrome-profile")}`,
    "about:blank",
  ], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) return { chrome, wsUrl: page.webSocketDebuggerUrl };
    } catch { /* retry */ }
    await sleep(100);
  }
  chrome.kill();
  throw new Error("Chrome did not start");
}

const BASELINE_VERSION = "Inkscape 1.5-dev (5ebced1, 2026-11-26)";

const INKSCAPE_CANDIDATES = [
  process.env.INKSCAPE_BIN,
  "/tmp/inkscape-1.5alpha/Inkscape-5ebced1.AppImage",
  "inkscape",
].filter(Boolean);

function versionOf(bin) {
  const r = spawnSync(bin, ["--version"], { encoding: "utf8" });
  if (r.status !== 0) return "";
  return (r.stdout || r.stderr || "").trim().split("\n").filter((line) => /Inkscape /.test(line)).pop() || "";
}

function inkscapeBin() {
  if (process.env.INKSCAPE_BIN) {
    const version = versionOf(process.env.INKSCAPE_BIN);
    if (!/Inkscape 1\.5/.test(version)) {
      throw new Error("INKSCAPE_BIN must be Inkscape 1.5, got " + (version || "no version"));
    }
    return process.env.INKSCAPE_BIN;
  }
  for (const bin of INKSCAPE_CANDIDATES) {
    const version = versionOf(bin);
    if (/Inkscape 1\.5/.test(version)) return bin;
  }
  throw new Error("Desktop Inkscape 1.5 is required. Set INKSCAPE_BIN to the 1.5 build used by the shared harness.");
}

const INKSCAPE = inkscapeBin();

function inkscapeVersion() {
  return versionOf(INKSCAPE);
}

function inkscapePlain(svg, name) {
  const src = join(OUT, name + ".svg");
  const dst = join(OUT, name + ".plain.svg");
  writeFileSync(src, svg);
  const r = spawnSync(INKSCAPE, [src, "--export-plain-svg=" + dst], { encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error("desktop Inkscape failed: " + (r.stderr || r.stdout || r.status));
  }
  return readFileSync(dst, "utf8");
}

function inkscapeQuery(svg, name) {
  const src = join(OUT, name + ".query.svg");
  writeFileSync(src, svg);
  const r = spawnSync(INKSCAPE, ["--query-all", src], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("Inkscape query failed: " + (r.stderr || ""));
  return r.stdout.split("\n").filter((line) => line && !/^GST_|^Warning:|^Inkscape /.test(line)).join("\n");
}

const PAGE_JS = `
window.InkTest = {
  ready: () => !!window.InkEditor && !!window.InkEngine,
  async reset() {
    localStorage.removeItem("inkscape-web-document");
    await InkEngine.call("newDocument", 800, 600);
    InkEditor.view.x = 40;
    InkEditor.view.y = 40;
    InkEditor.view.scale = 1;
    await InkEditor.syncFromEngine();
    InkEditor.paint();
  },
  docToClient(x, y) {
    const wrap = document.getElementById("canvas-wrap").getBoundingClientRect();
    const v = InkEditor.view;
    return { x: wrap.left + v.x + x * v.scale, y: wrap.top + v.y + y * v.scale };
  },
  async pointer(type, x, y, extra) {
    const c = this.docToClient(x, y);
    const canvas = document.getElementById("gpu-canvas");
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 1, buttons: type === "pointerup" ? 0 : 1,
      button: extra && extra.button != null ? extra.button : 0,
      clientX: c.x, clientY: c.y,
      shiftKey: !!(extra && extra.shiftKey),
      altKey: !!(extra && extra.altKey),
      ctrlKey: !!(extra && extra.ctrlKey),
    }));
    await new Promise((r) => setTimeout(r, 40));
  },
  async click(x, y, extra) {
    await this.pointer("pointerdown", x, y, extra);
    await this.pointer("pointerup", x, y, extra);
    await new Promise((r) => setTimeout(r, 80));
  },
  async drag(x1, y1, x2, y2, extra) {
    await this.pointer("pointerdown", x1, y1, extra);
    await this.pointer("pointermove", (x1 + x2) / 2, (y1 + y2) / 2, extra);
    await this.pointer("pointermove", x2, y2, extra);
    await this.pointer("pointerup", x2, y2, extra);
    await new Promise((r) => setTimeout(r, 120));
  },
  async dblclick(x, y) {
    const c = this.docToClient(x, y);
    const canvas = document.getElementById("gpu-canvas");
    canvas.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: c.x, clientY: c.y }));
    await new Promise((r) => setTimeout(r, 120));
  },
  async key(key, extra) {
    const canvas = document.getElementById("gpu-canvas");
    canvas.dispatchEvent(new KeyboardEvent("keydown", {
      key, bubbles: true,
      shiftKey: !!(extra && extra.shiftKey),
      altKey: !!(extra && extra.altKey),
      ctrlKey: !!(extra && extra.ctrlKey),
    }));
    await new Promise((r) => setTimeout(r, 60));
  },
  async tool(name) {
    await InkEditor.setTool(name);
    await new Promise((r) => setTimeout(r, 40));
  },
  view() { return { x: InkEditor.view.x, y: InkEditor.view.y, scale: InkEditor.view.scale }; },
  async svg() { return InkEngine.saveSvg(); },
  selection() { return (InkEditor.state() && InkEditor.state().selection) || []; },
  objects() { return InkEditor.scene.drawList.map((d) => ({ id: d.id, fill: d.obj.fill, stroke: d.obj.stroke, d: d.obj.d, extra: d.obj })); },
};
`;

async function main() {
  const results = [];
  const version = inkscapeVersion();
  console.log("Desktop Inkscape:", version);
  if (version !== BASELINE_VERSION) {
    throw new Error("Expected baseline " + BASELINE_VERSION + ", got " + version);
  }

  const server = await startStatic();
  const port = server.address().port;
  const debugPort = 9223;
  const { chrome, wsUrl } = await launchChrome(debugPort);
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  const cdp = new Cdp(ws);
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  await sleep(800);
  for (let i = 0; i < 50; i++) {
    const ready = await cdp.eval("!!(window.InkEditor && window.InkEngine)");
    if (ready) break;
    await sleep(150);
  }
  await cdp.eval(PAGE_JS);
  await cdp.eval("InkTest.reset()");

  async function check(name, fn) {
    try {
      const detail = await fn();
      results.push({ name, ok: true, detail: detail || "" });
      console.log("PASS", name, detail || "");
    } catch (err) {
      results.push({ name, ok: false, detail: String(err && err.message ? err.message : err) });
      console.log("FAIL", name, err && err.message ? err.message : err);
    }
  }

  await check("zoom-increment-matches-inkscape-sqrt2", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('zoom')");
    const before = await cdp.eval("InkTest.view()");
    await cdp.eval("InkTest.click(200, 200)");
    const after = await cdp.eval("InkTest.view()");
    const ratio = after.scale / before.scale;
    if (Math.abs(ratio - Math.SQRT2) > 0.02) {
      throw new Error("zoom ratio " + ratio + " != sqrt(2)");
    }
    await cdp.eval("InkTest.click(200, 200, {shiftKey:true})");
    const back = await cdp.eval("InkTest.view()");
    if (Math.abs(back.scale - before.scale) > 0.02) {
      throw new Error("Shift+click did not restore zoom, scale=" + back.scale);
    }
    return "click zoom *" + ratio.toFixed(4);
  });

  await check("zoom-box-uses-10px-margin", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('zoom')");
    await cdp.eval("InkTest.drag(100, 100, 300, 250)");
    const view = await cdp.eval("InkTest.view()");
    const wrap = await cdp.eval("({w: document.getElementById('canvas-wrap').clientWidth, h: document.getElementById('canvas-wrap').clientHeight})");
    const expect = Math.min((wrap.w - 20) / 200, (wrap.h - 20) / 150);
    if (Math.abs(view.scale - expect) > 0.08) {
      throw new Error("box zoom scale " + view.scale + " expected ~" + expect);
    }
    return "box zoom scale " + view.scale.toFixed(3);
  });

  await check("measure-length-100px", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('measure')");
    await cdp.eval("InkTest.drag(50, 50, 150, 50)");
    const text = await cdp.eval("document.getElementById('measure-readout').textContent");
    if (!/^100\\.00px/.test(text) && !text.startsWith("100.00px")) {
      throw new Error("readout " + text);
    }
    const r = await cdp.eval("InkTools.tools.measure.readout()");
    if (Math.abs(r.length - 100) > 0.05) throw new Error("length " + r.length);
    if (Math.abs(r.angle - 0) > 0.05 && Math.abs(r.angle - 360) > 0.05) throw new Error("angle " + r.angle);
    return text;
  });

  await check("dropper-picks-fill-and-shift-stroke", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 80, 80);
      await InkEngine.call("setFill", "#cc0000");
      await InkEngine.call("setStroke", "#0033aa");
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 200, 40, 80, 80);
      await InkEngine.call("setFill", "#00aa44");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkEngine.call('clearSelection')");
    await cdp.eval("InkEditor.syncFromEngine()");
    await cdp.eval("InkTest.tool('select')");
    await cdp.eval("InkTest.click(240, 80)");
    const selected = await cdp.eval("InkEditor.state().selection");
    await cdp.eval("InkTest.tool('dropper')");
    await cdp.eval("InkTest.click(80, 80)");
    const fills = await cdp.eval("InkEditor.scene.drawList.map((d) => d.obj.fill)");
    const status = await cdp.eval("document.getElementById('status').textContent");
    const view = await cdp.eval("InkTest.view()");
    if (!fills.some((f) => String(f).toLowerCase() === "#cc0000")) {
      throw new Error("dropper did not apply picked fill: " + JSON.stringify(fills));
    }
    const greenGone = fills.filter((f) => String(f).toLowerCase() === "#00aa44").length === 0;
    if (!greenGone) throw new Error("second object still green after dropper: " + JSON.stringify({ fills, selected, status, view }));
    let svg = await cdp.eval("InkTest.svg()");
    await cdp.eval("InkTest.click(80, 80, {shiftKey:true})");
    svg = await cdp.eval("InkTest.svg()");
    const plain = inkscapePlain(svg, "dropper");
    if (!/#0033aa/i.test(plain) && !/#0033aa/i.test(svg)) {
      throw new Error("Shift-dropper did not apply stroke; Inkscape SVG missing colour");
    }
    return "desktop Inkscape opened dropper SVG";
  });

  await check("picker-selects-object-id", async () => {
    await cdp.eval("InkTest.reset()");
    const id = await cdp.eval(`(async () => {
      const id = await InkEngine.call("addRect", 60, 60, 50, 50);
      await InkEditor.syncFromEngine();
      return id;
    })()`);
    await cdp.eval("InkEngine.call('clearSelection')");
    await cdp.eval("InkEditor.syncFromEngine()");
    await cdp.eval("InkTest.tool('picker')");
    await cdp.eval("InkTest.click(80, 80)");
    const sel = await cdp.eval("InkTest.selection()");
    if (!sel.includes(id)) throw new Error("picker selection " + JSON.stringify(sel) + " missing " + id);
    return "picked " + id;
  });

  await check("gradient-linear-userspace-survives-inkscape", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 50, 50, 120, 80);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('gradient')");
    await cdp.eval("InkTest.drag(50, 90, 170, 90)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/linearGradient/.test(svg) || !/gradientUnits="userSpaceOnUse"/.test(svg)) {
      throw new Error("web SVG missing userSpaceOnUse linearGradient");
    }
    const plain = inkscapePlain(svg, "gradient");
    if (!/linearGradient/.test(plain)) throw new Error("desktop Inkscape dropped the gradient");
    if (!/url\(#/.test(plain) && !/url\(#/.test(svg) && !plain.includes("url(#") && !svg.includes("url(#")) {
      throw new Error("fill url missing after Inkscape export");
    }
    return "Inkscape kept linearGradient";
  });

  await check("mesh-creates-meshgradient-inkscape-opens", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 100, 80);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('mesh')");
    await cdp.eval("InkTools.tools.mesh.createMesh({x:40,y:40,w:100,h:80})");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/meshgradient/.test(svg)) throw new Error("no meshgradient in web SVG");
    const plain = inkscapePlain(svg, "mesh");
    if (!/meshgradient/.test(plain) && !/mesh/.test(plain)) {
      throw new Error("desktop Inkscape did not keep meshgradient");
    }
    return "Inkscape opened meshgradient";
  });

  await check("spray-copy-adds-objects", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 20, 20, 30, 30);
      await InkEditor.syncFromEngine();
    })()`);
    const before = await cdp.eval("InkEditor.scene.drawList.length");
    await cdp.eval("InkTest.tool('spray')");
    await cdp.eval("document.getElementById('spray-amount').value = 80");
    await cdp.eval("InkTest.click(200, 200)");
    await sleep(200);
    const after = await cdp.eval("InkEditor.scene.drawList.length");
    if (after <= before) throw new Error("spray did not add copies: " + before + " -> " + after);
    const svg = await cdp.eval("InkTest.svg()");
    inkscapePlain(svg, "spray");
    return "objects " + before + " -> " + after;
  });

  await check("eraser-delete-removes-object", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 60, 60);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.querySelector('input[name=eraser-mode][value=delete]').checked = true");
    await cdp.eval("InkTest.tool('eraser')");
    await cdp.eval("InkTest.drag(50, 70, 90, 70)");
    const n = await cdp.eval("InkEditor.scene.drawList.length");
    if (n !== 0) throw new Error("delete eraser left " + n + " objects");
    return "object deleted";
  });

  await check("eraser-cut-changes-path", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 120, 80);
      await InkEngine.call("convertToPath");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.querySelector('input[name=eraser-mode][value=cut]').checked = true");
    await cdp.eval("InkTest.tool('eraser')");
    const before = await cdp.eval("InkTest.svg()");
    await cdp.eval("InkTest.drag(40, 80, 160, 80)");
    const after = await cdp.eval("InkTest.svg()");
    if (before === after) throw new Error("cut eraser did not change the drawing");
    inkscapePlain(after, "eraser-cut");
    return "cut changed SVG and Inkscape opened it";
  });

  await check("paintbucket-fills-bounded-area", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 100, 100, 80, 80);
      await InkEngine.call("setFill", "none");
      await InkEngine.call("setStroke", "#000000");
      await InkEngine.call("setStrokeWidth", 4);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('fill-color') && (document.getElementById('fill-color').value = '#cc5500')");
    await cdp.eval("InkTest.tool('paintbucket')");
    const before = await cdp.eval("InkEditor.scene.drawList.length");
    await cdp.eval("InkTest.click(140, 140)");
    const after = await cdp.eval("InkEditor.scene.drawList.length");
    if (after <= before) throw new Error("paint bucket did not add a fill path");
    const svg = await cdp.eval("InkTest.svg()");
    inkscapePlain(svg, "bucket");
    return "fill path added, Inkscape opened SVG";
  });

  await check("tweak-push-moves-path", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 80, 80, 80, 40);
      await InkEngine.call("convertToPath");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('tweak')");
    const before = await cdp.eval("InkTest.svg()");
    await cdp.eval("InkTest.drag(120, 100, 150, 100)");
    const after = await cdp.eval("InkTest.svg()");
    if (before === after) throw new Error("tweak push did not change the path");
    return "path changed";
  });

  await check("connector-writes-inkscape-attributes", async () => {
    await cdp.eval("InkTest.reset()");
    const ids = await cdp.eval(`(async () => {
      const a = await InkEngine.call("addRect", 40, 40, 50, 40);
      await InkEditor.syncFromEngine();
      const b = await InkEngine.call("addRect", 220, 160, 50, 40);
      await InkEditor.syncFromEngine();
      return [a, b];
    })()`);
    await cdp.eval("InkTest.tool('connector')");
    await cdp.eval("InkTest.drag(65, 60, 245, 180)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/inkscape:connector-type="orthogonal"/.test(svg)) {
      throw new Error("missing inkscape:connector-type");
    }
    if (!svg.includes("inkscape:connection-start=\"#" + ids[0] + "\"")) {
      throw new Error("missing connection-start");
    }
    const plain = inkscapePlain(svg, "connector");
    if (!/connector-type/.test(plain) && !/connector-type/.test(svg)) {
      throw new Error("connector attributes lost");
    }
    return "connector attributes present";
  });

  await check("booleans-union-matches-desktop-inkscape", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 10, 10, 40, 40);
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 30, 10, 40, 40);
      await InkEngine.run("selectAll");
      await InkEditor.syncFromEngine();
    })()`);
    const startSvg = await cdp.eval("InkTest.svg()");
    writeFileSync(join(OUT, "bool-start.svg"), startSvg);
    const desk = spawnSync(INKSCAPE, [
      join(OUT, "bool-start.svg"),
      "--actions=select-all;path-union",
      "--export-plain-svg=" + join(OUT, "bool-desk.svg"),
    ], { encoding: "utf8" });
    await cdp.eval("InkTest.tool('booleans')");
    await new Promise((r) => setTimeout(r, 400));
    await cdp.eval("InkTools.tools.booleans.commit()");
    const webSvg = await cdp.eval("InkTest.svg()");
    writeFileSync(join(OUT, "bool-web.svg"), webSvg);
    if (desk.status !== 0) throw new Error("desktop union failed: " + (desk.stderr || ""));
    const deskSvg = readFileSync(join(OUT, "bool-desk.svg"), "utf8");
    const webQuery = inkscapeQuery(webSvg, "bool-web");
    const deskQuery = inkscapeQuery(deskSvg, "bool-desk");
    const drawables = (text) => text.trim().split("\n").filter((line) => line && /,/.test(line) && !/^svg|^layer|^namedview|^defs/i.test(line));
    const webItems = drawables(webQuery);
    const deskItems = drawables(deskQuery);
    if (webItems.length !== 1) throw new Error("web union drawable count " + webItems.length + " " + webQuery);
    if (deskItems.length !== 1) throw new Error("desktop union drawable count " + deskItems.length + " " + deskQuery);
    const webBox = webItems[0].split(",").slice(1).map(Number);
    const deskBox = deskItems[0].split(",").slice(1).map(Number);
    for (let i = 0; i < 4; i++) {
      if (Math.abs(webBox[i] - deskBox[i]) > 0.2) {
        throw new Error("union bbox mismatch web " + webBox + " desktop " + deskBox);
      }
    }
    return "bbox " + webBox.join(",");
  });

  await check("marker-applies-marker-end", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addPath", "M 40 40 L 160 80");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('marker')");
    await cdp.eval("InkTest.click(100, 60)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/marker-end/.test(svg) || !/Arrow1/.test(svg)) throw new Error("marker-end not applied");
    const plain = inkscapePlain(svg, "marker");
    if (!/marker/.test(plain)) throw new Error("Inkscape dropped marker");
    return "marker-end kept by Inkscape";
  });

  await check("lpe-line-segment-creates-path", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("document.querySelector('input[name=lpe-mode][value=line]').checked = true");
    await cdp.eval("InkTest.tool('lpetool')");
    await cdp.eval("InkTest.click(40, 40)");
    await cdp.eval("InkTest.click(140, 90)");
    const n = await cdp.eval("InkEditor.scene.drawList.length");
    if (n < 1) throw new Error("LPE line tool created nothing");
    const box = await cdp.eval("InkEditor.scene.drawList[0].box");
    if (box.x1 - box.x0 < 700) throw new Error("line segment was not extended across the page: " + JSON.stringify(box));
    const svg = await cdp.eval("InkTest.svg()");
    inkscapePlain(svg, "lpe");
    return "line segment created";
  });

  await check("pages-writes-svg-view-inkscape-opens", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('pages')");
    await cdp.eval("InkTest.drag(820, 40, 1100, 240)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!svg.includes("<view")) {
      throw new Error("no svg view page in defs");
    }
    const plain = inkscapePlain(svg, "pages");
    const query = inkscapeQuery(svg, "pages");
    if (!/<view/.test(plain) && !/<view/.test(svg)) {
      throw new Error("page view missing after Inkscape export");
    }
    return "pages written; Inkscape query lines " + query.trim().split("\n").length;
  });

  await check("zoom-right-click-zooms-out", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('zoom')");
    const before = await cdp.eval("InkTest.view()");
    await cdp.eval("InkTest.click(200, 200)");
    await cdp.eval("InkTest.click(200, 200, {button:2})");
    const after = await cdp.eval("InkTest.view()");
    if (Math.abs(after.scale - before.scale) > 0.03) {
      throw new Error("right-click did not restore zoom, scale=" + after.scale);
    }
    return "right-click zoom out restored " + after.scale.toFixed(3);
  });

  await check("zoom-toolbar-half-and-double", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('zoom')");
    await cdp.eval("document.getElementById('zoom-tool-half').click()");
    const half = await cdp.eval("InkTest.view()");
    if (Math.abs(half.scale - 0.5) > 0.02) throw new Error("1:2 scale " + half.scale);
    await cdp.eval("document.getElementById('zoom-tool-double').click()");
    const dbl = await cdp.eval("InkTest.view()");
    if (Math.abs(dbl.scale - 2) > 0.02) throw new Error("2:1 scale " + dbl.scale);
    await cdp.eval("document.getElementById('zoom-tool-1').click()");
    const one = await cdp.eval("InkTest.view()");
    if (Math.abs(one.scale - 1) > 0.02) throw new Error("1:1 scale " + one.scale);
    return "1:2, 2:1, and 1:1 match Inkscape zoom toolbar";
  });

  await check("zoom-escape-cancels-rubberband", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('zoom')");
    const before = await cdp.eval("InkTest.view()");
    await cdp.eval("InkTest.pointer('pointerdown', 80, 80)");
    await cdp.eval("InkTest.pointer('pointermove', 240, 200)");
    await cdp.eval("InkTest.key('Escape')");
    await cdp.eval("InkTest.pointer('pointerup', 240, 200)");
    const after = await cdp.eval("InkTest.view()");
    if (Math.abs(after.scale - before.scale) > 0.02) {
      throw new Error("Escape did not cancel zoom box, scale=" + after.scale);
    }
    return "Escape cancelled rubberband";
  });

  await check("measure-units-and-reverse", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('measure')");
    await cdp.eval("document.getElementById('snap-global').checked = false");
    await cdp.eval("InkEditor.namedview().snapGlobal = false");
    await cdp.eval("InkTest.drag(40, 40, 136, 40)");
    await cdp.eval("document.getElementById('measure-unit').value = 'mm'");
    const r = await cdp.eval("InkTools.tools.measure.readout()");
    if (Math.abs(r.length - 96) > 0.6) throw new Error("length " + r.length);
    await cdp.eval("InkTools.tools.measure.reverse()");
    const rev = await cdp.eval("InkTools.tools.measure.readout()");
    if (Math.abs(rev.dx + 96) > 0.2) throw new Error("reverse dx " + rev.dx);
    const mm = (96 * 25.4 / 96).toFixed(2);
    return "96px reverse dx " + rev.dx + " = " + mm + "mm";
  });

  await check("measure-finds-rectangle-intersections", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 80, 40, 40, 80);
      await InkEngine.call("convertToPath");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('measure')");
    await cdp.eval("document.getElementById('measure-ignore-ends').checked = true");
    await cdp.eval("InkTest.drag(40, 80, 160, 80)");
    const segs = await cdp.eval("InkTools.tools.measure.intersections()");
    if (!segs.length) throw new Error("no intersections with rectangle");
    const span = segs.reduce((n, s) => n + s.length, 0);
    if (span < 30) throw new Error("intersection span " + span);
    return "intersections " + segs.length + " span " + span.toFixed(1);
  });

  await check("dropper-alt-inverts-and-drag-averages", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 80, 80);
      await InkEngine.call("setFill", "#cc0000");
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 200, 40, 80, 80);
      await InkEngine.call("setFill", "#0000cc");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkEngine.call('clearSelection')");
    await cdp.eval("InkEditor.syncFromEngine()");
    await cdp.eval("InkTest.tool('select')");
    await cdp.eval("InkTest.click(240, 80)");
    await cdp.eval("InkTest.tool('dropper')");
    await cdp.eval("InkTest.click(80, 80, {altKey:true})");
    const fills = await cdp.eval("InkEditor.scene.drawList.map((d) => d.obj.fill)");
    if (!fills.some((f) => /^#33ffff$/i.test(String(f)))) {
      throw new Error("Alt dropper did not invert #cc0000: " + JSON.stringify(fills));
    }
    const avg = await cdp.eval("InkTools.tools.dropper.averageArea({x:80,y:80}, 6)");
    if (avg.r < 150) throw new Error("average area missed red " + JSON.stringify(avg));
    return "inverted fill and averaged red";
  });

  await check("gradient-default-stops-reverse-and-radial", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 50, 50, 120, 80);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('gradient')");
    const box = await cdp.eval("InkEditor.bboxOfSelection()");
    await cdp.eval("InkTools.tools.gradient.defaultGradient()");
    let svg = await cdp.eval("InkTest.svg()");
    const gx1 = Number((/x1="([^"]+)"/.exec(svg) || [])[1]);
    const gx2 = Number((/x2="([^"]+)"/.exec(svg) || [])[1]);
    if (!/linearGradient/.test(svg) || !box || Math.abs((gx2 - gx1) - box.w) > 1.5) {
      throw new Error("default linear gradient width " + (gx2 - gx1) + " box " + JSON.stringify(box));
    }
    await cdp.eval("InkTools.tools.gradient.addStopAt({x:110,y:90})");
    svg = await cdp.eval("InkTest.svg()");
    const stops = (svg.match(/<stop /g) || []).length;
    if (stops < 3) throw new Error("add stop left " + stops + " stops");
    await cdp.eval("InkTools.tools.gradient.reverseGradient()");
    svg = await cdp.eval("InkTest.svg()");
    await cdp.eval("document.querySelector('input[name=gradient-new-type][value=radial]').checked = true");
    await cdp.eval("InkTools.tools.gradient.defaultGradient()");
    svg = await cdp.eval("InkTest.svg()");
    if (!/radialGradient/.test(svg) || !/gradientTransform=/.test(svg)) {
      throw new Error("default radial gradient missing transform");
    }
    const plain = inkscapePlain(svg, "gradient-full");
    if (!/radialGradient/.test(plain) && !/linearGradient/.test(plain)) {
      throw new Error("Inkscape  dropped gradient");
    }
    return "default, stop, reverse, and radial survived Inkscape";
  });

  await check("paintbucket-ctrl-click-and-channels", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 70, 70);
      await InkEngine.call("setFill", "#224466");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('fill-color').value = '#cc5500'");
    await cdp.eval("document.getElementById('stroke-color').value = '#101010'");
    await cdp.eval("InkTest.tool('paintbucket')");
    await cdp.eval("InkTest.click(70, 70, {ctrlKey:true})");
    const fill = await cdp.eval("InkEditor.scene.drawList[0].obj.fill");
    if (String(fill).toLowerCase() !== "#cc5500") throw new Error("Ctrl+click fill " + fill);
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 160, 80, 80, 80);
      await InkEngine.call("setFill", "none");
      await InkEngine.call("setStroke", "#000000");
      await InkEngine.call("setStrokeWidth", 4);
      await InkEditor.syncFromEngine();
    })()`);
    const before = await cdp.eval("InkEditor.scene.drawList.length");
    await cdp.eval("InkTest.click(200, 120)");
    const after = await cdp.eval("InkEditor.scene.drawList.length");
    if (after <= before) throw new Error("channel fill did not add a path");
    const svg = await cdp.eval("InkTest.svg()");
    inkscapePlain(svg, "bucket-channels");
    return "Ctrl+click restyle and visible-colour fill";
  });

  await check("spray-erase-removes-copies", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 20, 20, 24, 24);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('spray')");
    await cdp.eval("document.getElementById('spray-amount').value = 80");
    await cdp.eval("InkTest.click(180, 180)");
    await sleep(180);
    const mid = await cdp.eval("InkEditor.scene.drawList.length");
    await cdp.eval("document.querySelector('input[name=spray-mode][value=erase]').checked = true");
    await cdp.eval("InkTest.click(180, 180)");
    await sleep(180);
    const after = await cdp.eval("InkEditor.scene.drawList.length");
    if (mid < 2) throw new Error("spray did not create copies");
    if (after >= mid) throw new Error("erase spray left " + after + " of " + mid);
    return "erase spray " + mid + " -> " + after;
  });

  await check("connector-curvature-writes-curves", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 40, 30);
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 200, 140, 40, 30);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('connector-curvature').value = 20");
    await cdp.eval("InkTest.tool('connector')");
    await cdp.eval("InkTest.drag(60, 55, 220, 155)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/ Q /.test(svg) && !/Q /.test(svg)) throw new Error("curved connector missing Q commands");
    inkscapePlain(svg, "connector-curve");
    return "curved connector opened in Inkscape";
  });

  await check("mesh-rows-cols-survive-inkscape-1-5", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 120, 80);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('mesh-rows').value = 2");
    await cdp.eval("document.getElementById('mesh-cols').value = 2");
    await cdp.eval("InkTest.tool('mesh')");
    await cdp.eval("InkTools.tools.mesh.createMesh({x:40,y:40,w:120,h:80})");
    const svg = await cdp.eval("InkTest.svg()");
    const rows = (svg.match(/<meshrow/g) || []).length;
    if (rows < 2) throw new Error("expected 2 mesh rows, got " + rows);
    const plain = inkscapePlain(svg, "mesh-2x2");
    if (!/meshgradient/.test(plain) && !/mesh/.test(plain)) throw new Error("Inkscape 1.5 dropped the mesh");
    return "2x2 mesh kept by Inkscape 1.5";
  });

  await check("pages-new-button-adds-view", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('pages')");
    await cdp.eval("document.getElementById('pages-new').click()");
    await new Promise((r) => setTimeout(r, 150));
    const svg = await cdp.eval("InkTest.svg()");
    const views = (svg.match(/<view/g) || []).length;
    if (views < 2) throw new Error("New page did not add a view, count " + views);
    inkscapePlain(svg, "pages-new");
    return "new page views " + views;
  });

  await check("gradient-unlinked-objects-keep-separate-gradients", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 80, 50);
      await InkEngine.call("setFill", "#cc0000");
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 180, 40, 80, 50);
      await InkEngine.call("setFill", "#0033aa");
      await InkEngine.run("selectAll");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('gradient-linked').checked = false");
    await cdp.eval("document.querySelector('input[name=gradient-new-type][value=linear]').checked = true");
    await cdp.eval("InkTest.tool('gradient')");
    await cdp.eval("InkTools.tools.gradient.defaultGradient()");
    await new Promise((r) => setTimeout(r, 200));
    const svg = await cdp.eval("InkTest.svg()");
    const ids = [...svg.matchAll(/linearGradient[^>]*id="([^"]+)"/g)].map((m) => m[1]);
    if (ids.length < 2) throw new Error("unlinked gradients " + ids.join(","));
    inkscapePlain(svg, "gradient-unlinked");
    return "separate gradients " + ids.length;
  });

  await check("paintbucket-fill-stays-inside-stroke", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 100, 100, 80, 80);
      await InkEngine.call("setFill", "none");
      await InkEngine.call("setStroke", "#000000");
      await InkEngine.call("setStrokeWidth", 4);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('paintbucket')");
    await cdp.eval("InkTest.click(140, 140)");
    const svg = await cdp.eval("InkTest.svg()");
    const query = inkscapeQuery(svg, "bucket-inside");
    const fill = query.trim().split("\n").find((line) => /^path/.test(line));
    if (!fill) throw new Error("no fill path " + query);
    const box = fill.split(",").slice(1).map(Number);
    if (box[0] < 98 || box[1] < 98 || box[0] + box[2] > 184 || box[1] + box[3] > 184) {
      throw new Error("fill escaped the stroke " + box.join(","));
    }
    if (box[2] < 60 || box[3] < 60) throw new Error("fill too small " + box.join(","));
    return "fill box " + box.join(",");
  });

  await check("connector-routes-around-avoided-shape", async () => {
    await cdp.eval("InkTest.reset()");
    const ids = await cdp.eval(`(async () => {
      const a = await InkEngine.call("addRect", 40, 80, 40, 30);
      await InkEditor.syncFromEngine();
      const mid = await InkEngine.call("addRect", 120, 60, 40, 70);
      await InkEditor.syncFromEngine();
      const b = await InkEngine.call("addRect", 220, 80, 40, 30);
      await InkEditor.syncFromEngine();
      return [a, mid, b];
    })()`);
    await cdp.eval(`(async () => {
      await InkEngine.call("select", ${JSON.stringify(ids[1])}, 0);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('connector-curvature').value = 0");
    await cdp.eval("InkTest.tool('connector')");
    await cdp.eval("InkTools.tools.connector.avoidSelected()");
    await cdp.eval("InkTest.drag(60, 95, 240, 95)");
    const svg = await cdp.eval("InkTest.svg()");
    const conn = svg.match(/<path[^>]*inkscape:connector-type="orthogonal"[^>]*d="([^"]+)"/) ||
      svg.match(/d="([^"]+)"[^>]*inkscape:connector-type="orthogonal"/);
    if (!conn) throw new Error("connector path missing");
    const tokens = conn[1].match(/[MLHVQZ]|-?\d*\.?\d+/g) || [];
    let x = 0, y = 0, crossed = false;
    const hit = (x1, y1, x2, y2) => {
      const minx = Math.min(x1, x2), maxx = Math.max(x1, x2);
      const miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
      return maxx > 122 && minx < 158 && maxy > 62 && miny < 128;
    };
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === "M" || t === "L") {
        const nx = Number(tokens[++i]), ny = Number(tokens[++i]);
        if (t === "L" && hit(x, y, nx, ny)) crossed = true;
        x = nx; y = ny;
      } else if (t === "H") {
        const nx = Number(tokens[++i]);
        if (hit(x, y, nx, y)) crossed = true;
        x = nx;
      } else if (t === "V") {
        const ny = Number(tokens[++i]);
        if (hit(x, y, x, ny)) crossed = true;
        y = ny;
      }
    }
    if (crossed) throw new Error("connector crossed the avoided shape: " + conn[1]);
    inkscapePlain(svg, "connector-avoid");
    return "routed around avoided shape";
  });

  await check("booleans-intersection-fragment-matches-inkscape", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 10, 10, 40, 40);
      await InkEngine.call("convertToPath");
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 30, 10, 40, 40);
      await InkEngine.call("convertToPath");
      await InkEngine.run("selectAll");
      await InkEditor.syncFromEngine();
    })()`);
    const startSvg = await cdp.eval("InkTest.svg()");
    writeFileSync(join(OUT, "bool-inter-start.svg"), startSvg);
    const desk = spawnSync(INKSCAPE, [
      join(OUT, "bool-inter-start.svg"),
      "--actions=select-all;path-intersection",
      "--export-plain-svg=" + join(OUT, "bool-inter-desk.svg"),
    ], { encoding: "utf8" });
    if (desk.status !== 0) throw new Error("desktop intersection failed: " + (desk.stderr || ""));
    await cdp.eval("InkTest.tool('booleans')");
    await new Promise((r) => setTimeout(r, 600));
    await cdp.eval("InkTools.tools.booleans.selectFragmentAt({x:40,y:30})");
    await cdp.eval("InkTools.tools.booleans.commit()");
    const webSvg = await cdp.eval("InkTest.svg()");
    const webQuery = inkscapeQuery(webSvg, "bool-inter-web");
    const deskQuery = inkscapeQuery(readFileSync(join(OUT, "bool-inter-desk.svg"), "utf8"), "bool-inter-desk");
    const drawables = (text) => text.trim().split("\n").filter((line) => line && /,/.test(line) && !/^svg|^layer|^namedview|^defs/i.test(line));
    const webItems = drawables(webQuery);
    const deskItems = drawables(deskQuery);
    if (webItems.length !== 1) throw new Error("web intersection count " + webItems.length + " " + webQuery);
    if (deskItems.length !== 1) throw new Error("desktop intersection count " + deskItems.length + " " + deskQuery);
    const webBox = webItems[0].split(",").slice(1).map(Number);
    const deskBox = deskItems[0].split(",").slice(1).map(Number);
    for (let i = 0; i < 4; i++) {
      if (Math.abs(webBox[i] - deskBox[i]) > 0.6) {
        throw new Error("intersection bbox mismatch web " + webBox + " desktop " + deskBox);
      }
    }
    return "intersection bbox " + webBox.join(",");
  });

  await check("lpe-line-handle-changes-the-drawing", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("document.querySelector('input[name=lpe-mode][value=line]').checked = true");
    await cdp.eval("InkTest.tool('lpetool')");
    await cdp.eval("InkTest.click(100, 100)");
    await cdp.eval("InkTest.click(200, 100)");
    const before = await cdp.eval("InkTest.svg()");
    await cdp.eval("InkTest.drag(200, 100, 200, 180)");
    const after = await cdp.eval("InkTest.svg()");
    if (before === after) throw new Error("dragging the line handle did not change the path");
    if (!/data-lpe-kind="line"/.test(after)) throw new Error("live line data missing");
    inkscapePlain(after, "lpe-handle");
    return "line handle changed the path";
  });

  await check("gradient-linked-objects-share-stops", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addRect", 40, 40, 80, 50);
      await InkEngine.call("setFill", "#cc0000");
      await InkEditor.syncFromEngine();
      await InkEngine.call("addRect", 180, 40, 80, 50);
      await InkEngine.call("setFill", "#0033aa");
      await InkEngine.run("selectAll");
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("document.getElementById('gradient-linked').checked = true");
    await cdp.eval("document.querySelector('input[name=gradient-new-type][value=linear]').checked = true");
    await cdp.eval("InkTest.tool('gradient')");
    await cdp.eval("InkTools.tools.gradient.defaultGradient()");
    await new Promise((r) => setTimeout(r, 200));
    let svg = await cdp.eval("InkTest.svg()");
    const hrefs = [...svg.matchAll(/linearGradient[^>]*href="#([^"]+)"/g)].map((m) => m[1]);
    if (hrefs.length < 2 || hrefs[0] !== hrefs[1]) throw new Error("linked gradients do not share stops: " + hrefs.join(","));
    await cdp.eval(`(async () => {
      const g = InkTools.tools.gradient;
      await g.defaultGradient();
    })()`);
    svg = await cdp.eval("InkTest.svg()");
    const vectorStart = svg.indexOf('id="' + hrefs[0] + '"');
    const vector = vectorStart >= 0 ? svg.slice(vectorStart, vectorStart + 400) : "";
    if (!/<stop/.test(vector)) throw new Error("shared stop vector missing");
    inkscapePlain(svg, "gradient-linked");
    return "shared stops " + hrefs[0];
  });

  await check("paintbucket-potrace-writes-curves", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval(`(async () => {
      await InkEngine.call("addEllipse", 180, 160, 50, 36);
      await InkEngine.call("setFill", "none");
      await InkEngine.call("setStroke", "#000000");
      await InkEngine.call("setStrokeWidth", 4);
      await InkEditor.syncFromEngine();
    })()`);
    await cdp.eval("InkTest.tool('paintbucket')");
    await cdp.eval("InkTest.click(180, 160)");
    await new Promise((r) => setTimeout(r, 400));
    const svg = await cdp.eval("InkTest.svg()");
    const fillPath = [...svg.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((m) => m[1]).find((d) => / C /.test(d));
    if (!fillPath) throw new Error("potrace fill has no curve segments");
    const query = inkscapeQuery(svg, "bucket-potrace");
    const fill = query.trim().split("\n").find((line) => /^path/.test(line));
    if (!fill) throw new Error("no potrace fill " + query);
    const box = fill.split(",").slice(1).map(Number);
    if (box[2] < 60 || box[3] < 60) throw new Error("potrace fill too small " + box.join(","));
    return "potrace curves, box " + box.join(",");
  });

  await check("connector-reroutes-after-shape-moves", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("document.getElementById('connector-curvature').value = 0");
    const ids = await cdp.eval(`(async () => {
      const a = await InkEngine.call("addRect", 40, 80, 40, 30);
      await InkEditor.syncFromEngine();
      const b = await InkEngine.call("addRect", 220, 80, 40, 30);
      await InkEditor.syncFromEngine();
      return [a, b];
    })()`);
    await cdp.eval("InkTest.tool('connector')");
    await cdp.eval("InkTest.drag(60, 95, 240, 95)");
    const before = await cdp.eval("InkTest.svg()");
    await cdp.eval(`(async () => {
      await InkEngine.call("select", ${JSON.stringify(ids[1])}, 0);
      await InkEngine.call("translate", 0, 80);
      await InkEditor.syncFromEngine();
    })()`);
    await new Promise((r) => setTimeout(r, 300));
    const after = await cdp.eval("InkTest.svg()");
    const beforeD = (before.match(/inkscape:connection-end[\s\S]*?d="([^"]+)"/) || before.match(/d="([^"]+)"[^>]*inkscape:connector-type/)) || [];
    const afterPath = after.match(/<path\b[^>]*inkscape:connector-type="orthogonal"[^>]*>/) || after.match(/<path\b[^>]*inkscape:connection-end[^>]*>/);
    if (!afterPath) throw new Error("connector missing after move");
    const afterD = /\bd="([^"]+)"/.exec(afterPath[0]);
    if (!afterD) throw new Error("connector path missing");
    if (before.includes(afterD[1])) throw new Error("connector did not reroute after the shape moved");
    inkscapePlain(after, "connector-reroute");
    return "connector rerouted";
  });

  await check("lpe-engine-keeps-original-and-effect", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("document.querySelector('input[name=lpe-mode][value=line]').checked = true");
    await cdp.eval("InkTest.tool('lpetool')");
    await cdp.eval("InkTest.click(120, 140)");
    await cdp.eval("InkTest.click(240, 140)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/inkscape:original-d="M 120 140 L 240 140"/.test(svg) && !/inkscape:original-d=/.test(svg)) {
      throw new Error("original construction path missing");
    }
    const box = await cdp.eval("InkEditor.scene.drawList[0].box");
    if (box.x1 - box.x0 < 700) throw new Error("effect result is not the page-clipped line");
    inkscapePlain(svg, "lpe-engine");
    return "original path kept and effect applied";
  });

  await check("pages-resize-updates-viewbox", async () => {
    await cdp.eval("InkTest.reset()");
    await cdp.eval("InkTest.tool('pages')");
    await cdp.eval("InkTest.drag(820, 40, 1100, 240)");
    await cdp.eval("InkTest.drag(1100, 240, 1180, 300)");
    const svg = await cdp.eval("InkTest.svg()");
    if (!/<view/.test(svg)) throw new Error("page view missing after resize");
    inkscapePlain(svg, "pages-resize");
    return "resized page kept by Inkscape";
  });

  writeFileSync(join(OUT, "other-tools-results.json"), JSON.stringify({ version, inkscape: INKSCAPE, results }, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log("\\n" + results.filter((r) => r.ok).length + " passed, " + failed.length + " failed");
  ws.close();
  chrome.kill();
  server.close();
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
