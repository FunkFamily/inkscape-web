/* Targeted checks for the next Select, Node, and snap differences.
 * Desktop baseline: Inkscape 1.5-dev (5ebced1, 2026-11-26).
 * Does not re-run the earlier 43-check suite.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const BASELINE = "Inkscape 1.5-dev (5ebced1, 2026-11-26)";
const INK = [process.env.INKSCAPE_BIN, "/tmp/inkscape-15/squashfs-root/AppRun"]
  .filter(Boolean)
  .find((p) => fs.existsSync(p));
if (!INK) throw new Error("Desktop Inkscape 1.5-dev is required.");

function inkscapeVersion() {
  const r = spawnSync("xvfb-run", ["-a", INK, "--version"], { encoding: "utf8" });
  const text = (r.stdout || "").trim();
  return text.split("\n").map((line) => line.trim()).filter((line) => /^Inkscape\b/.test(line)).pop() || text;
}

const version = inkscapeVersion();
console.log("desktop", version);
if (!version.includes("1.5") || /1\.(2|4)\./.test(version) || !version.includes("5ebced1")) {
  throw new Error("Checks require " + BASELINE + ". Got: " + version);
}

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail });
  console.log((pass ? "PASS" : "FAIL") + " " + name + (detail ? " :: " + detail : ""));
}

const browser = await puppeteer.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--use-gl=swiftshader", "--window-size=1400,900"],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
page.on("pageerror", (err) => console.log("PAGEERROR", err.message));
await page.goto("http://127.0.0.1:8080/?reset=1", { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.goto("http://127.0.0.1:8080/?reset=1", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.InkEditor && window.InkSelect && window.InkNode && document.getElementById("status").textContent.includes("Ready"));

const toolbar = await page.evaluate(() => ({
  corners: Boolean(document.getElementById("sel-corners")),
  gradient: Boolean(document.getElementById("sel-gradient")),
  pattern: Boolean(document.getElementById("sel-pattern")),
  unit: Boolean(document.getElementById("sel-unit")),
  top: Boolean(document.getElementById("sel-front")),
  stroke: Boolean(document.getElementById("sel-stroke")),
  lock: Boolean(document.getElementById("sel-lock")),
}));
record("select-toolbar-desktop-controls", toolbar.corners && toolbar.gradient && toolbar.pattern && toolbar.unit && toolbar.top && toolbar.stroke && toolbar.lock, JSON.stringify(toolbar));

const RECT = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect id="r1" x="100" y="80" width="40" height="20" fill="#4f8cc9" stroke="none"/></svg>`;
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("select");
  await InkEngine.call("select", "r1", 0);
  await InkEditor.syncFromEngine();
}, RECT);
const enabled = await page.evaluate(() => !document.getElementById("sel-x").disabled && document.getElementById("sel-w").value !== "");
record("select-toolbar-enables-with-selection", enabled, String(enabled));

await page.evaluate(async () => {
  await InkEngine.call("clearSelection");
  await InkEditor.syncFromEngine();
});
const disabled = await page.evaluate(() => document.getElementById("sel-x").disabled && document.getElementById("sel-rot-cw").disabled);
record("select-toolbar-disables-without-selection", disabled, String(disabled));

const CURVE = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 100 100 C 120 40 180 40 200 100" fill="none" stroke="#000"/></svg>`;
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
}, CURVE);
const handleMove = await page.evaluate(async () => {
  const before = await InkEngine.nodes();
  const start = before[0];
  const end = before[1];
  await InkEngine.run("moveHandleOn", "p1", "", 0, 1, 130, 20);
  const after = await InkEngine.nodes();
  return { start, end, afterStart: after[0], afterEnd: after[1] };
});
record(
  "node-outgoing-handle-moves-first-control",
  handleMove.afterEnd && Math.abs(handleMove.afterEnd.x1 - 130) < 0.4 && Math.abs(handleMove.afterEnd.y1 - 20) < 0.4
    && Math.abs(handleMove.afterEnd.x2 - handleMove.end.x2) < 0.4,
  JSON.stringify(handleMove)
);

const TWO = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="a" d="M 40 40 L 80 40 L 80 70 Z" fill="#4f8cc9"/><path id="b" d="M 140 40 L 180 40 L 180 70 Z" fill="#c94f4f"/></svg>`;
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "a,b", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
}, TWO);
const multi = await page.evaluate(async () => {
  const nodes = await InkEngine.nodes();
  const ids = [...new Set(nodes.map((n) => n.id))];
  const a0 = nodes.find((n) => n.id === "a" && n.i === 0);
  await InkEngine.run("moveNodeOn", "a", "", 0, 30, 30);
  const after = await InkEngine.nodes();
  const moved = after.find((n) => n.id === "a" && n.i === 0);
  const other = after.find((n) => n.id === "b" && n.i === 0);
  return { ids, count: nodes.length, a0, moved, other };
});
record("node-multi-path-nodes", multi.ids.includes("a") && multi.ids.includes("b") && multi.count >= 6, JSON.stringify(multi.ids));
record("node-multi-path-move", multi.moved && Math.abs(multi.moved.x - 30) < 0.4 && multi.other && Math.abs(multi.other.x - 140) < 0.4, JSON.stringify(multi));

const snapIntersect = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false;
  nv.snapNodes = false; nv.snapPaths = false; nv.snapAlign = false; nv.snapPathIntersect = true;
  const scene = {
    width: 800, height: 600,
    drawList: [
      { id: "h", box: { x0: 0, y0: 50, x1: 100, y1: 50 }, obj: { d: "M 0 50 L 100 50", _world: [1, 0, 0, 1, 0, 0] } },
      { id: "v", box: { x0: 40, y0: 0, x1: 40, y1: 100 }, obj: { d: "M 40 0 L 40 100", _world: [1, 0, 0, 1, 0, 0] } },
    ],
  };
  return window.InkSnap.snapPoint({ x: 42, y: 52 }, nv, scene, 1);
});
record("snap-path-intersection", snapIntersect.snapped && Math.abs(snapIntersect.x - 40) < 0.2 && Math.abs(snapIntersect.y - 50) < 0.2 && snapIntersect.kind === "path-intersection", JSON.stringify(snapIntersect));

const label = await page.evaluate(() => window.InkSnap.snapLabel("path-intersection"));
record("snap-indicator-label", label === "Snap to path intersection", label);

await browser.close();
const summary = { inkscape: version, results, pass: results.every((r) => r.pass) };
fs.writeFileSync("/tmp/parity-next.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.pass) process.exitCode = 1;
