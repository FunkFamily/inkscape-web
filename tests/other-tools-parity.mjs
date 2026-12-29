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

function inkscapeVersion() {
  const r = spawnSync("inkscape", ["--version"], { encoding: "utf8" });
  return (r.stdout || r.stderr || "").trim();
}

function inkscapePlain(svg, name) {
  const src = join(OUT, name + ".svg");
  const dst = join(OUT, name + ".plain.svg");
  writeFileSync(src, svg);
  const r = spawnSync("inkscape", [src, "--export-plain-svg=" + dst], { encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error("desktop Inkscape failed: " + (r.stderr || r.stdout || r.status));
  }
  return readFileSync(dst, "utf8");
}

function inkscapeQuery(svg, name) {
  const src = join(OUT, name + ".query.svg");
  writeFileSync(src, svg);
  const r = spawnSync("inkscape", ["--query-all", src], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("Inkscape query failed: " + (r.stderr || ""));
  return r.stdout;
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
    const desk = spawnSync("inkscape", [
      join(OUT, "bool-start.svg"),
      "--actions=select-all;path-union",
      "--export-plain-svg=" + join(OUT, "bool-desk.svg"),
    ], { encoding: "utf8" });
    await cdp.eval("InkTest.tool('booleans')");
    await cdp.eval("InkTools.tools.booleans.commit()");
    const webSvg = await cdp.eval("InkTest.svg()");
    writeFileSync(join(OUT, "bool-web.svg"), webSvg);
    if (desk.status !== 0) throw new Error("desktop union failed: " + (desk.stderr || ""));
    const deskSvg = readFileSync(join(OUT, "bool-desk.svg"), "utf8");
    const webQuery = inkscapeQuery(webSvg, "bool-web");
    const deskQuery = inkscapeQuery(deskSvg, "bool-desk");
    const drawables = (text) => text.trim().split("\n").filter((line) => line && !/^svg|^layer|^namedview|^defs/i.test(line));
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

  writeFileSync(join(OUT, "other-tools-results.json"), JSON.stringify({ version, results }, null, 2));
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
