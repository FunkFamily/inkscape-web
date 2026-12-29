/* Targeted checks for node join vs join-segment, Shift snap postpone,
 * rotation-center snap, and arc path snap. Desktop baseline: Inkscape 1.5-dev.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const OUT = "/tmp/parity-node-join";
fs.mkdirSync(OUT, { recursive: true });
const BASELINE = "Inkscape 1.5-dev (5ebced1, 2026-11-26)";
const INK = [process.env.INKSCAPE_BIN, "/tmp/inkscape-15/squashfs-root/AppRun"]
  .filter(Boolean)
  .find((p) => fs.existsSync(p));
if (!INK) throw new Error("Desktop Inkscape 1.5-dev is required.");

function inkscape(args) {
  const r = spawnSync("xvfb-run", ["-a", INK, ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("inkscape failed: " + (r.stderr || r.stdout || r.status));
  return (r.stdout || "").trim();
}
function inkscapeVersion() {
  return inkscape(["--version"]).split("\n").map((l) => l.trim()).filter((l) => /^Inkscape\b/.test(l)).pop();
}

const version = inkscapeVersion();
console.log("desktop", version);
if (!version.includes("5ebced1") || /1\.(2|4)\./.test(version)) {
  throw new Error("Checks require " + BASELINE + ". Got: " + version);
}

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail });
  console.log((pass ? "PASS" : "FAIL") + " " + name + (detail ? " :: " + detail : ""));
}

record("desktop-baseline", version.includes("5ebced1"), version);

const browser = await puppeteer.launch({
  executablePath: "/usr/local/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--use-gl=swiftshader"],
  defaultViewport: { width: 1400, height: 900 },
});
const page = await browser.newPage();
page.on("pageerror", (err) => console.log("PAGEERROR", err.message));
await page.goto("http://127.0.0.1:8080/?reset=1", { waitUntil: "networkidle0" });
await page.evaluate(() => localStorage.clear());
await page.goto("http://127.0.0.1:8080/?reset=1", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.InkEditor && window.InkNode && document.getElementById("status").textContent.includes("Ready"));

const OPEN = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 40 40 L 120 40 M 120 100 L 40 100" fill="none" stroke="#000"/></svg>`;

async function loadOpen() {
  await page.evaluate(async (svg) => {
    await InkEngine.call("loadSvg", svg);
    await InkEngine.call("select", "p1", 0);
    await InkEditor.syncFromEngine();
    await InkEditor.setTool("node");
  }, OPEN);
}

await loadOpen();
await page.evaluate(async () => {
  const list = await InkEngine.nodes();
  window.InkNode.onDown({
    p: { x: list[1].x, y: list[1].y }, raw: { x: list[1].x, y: list[1].y },
    snapshot: { shiftKey: false }, data: { node: 1, id: "p1" },
    preciseHit: () => "p1", setDrag: () => {},
  });
  window.InkNode.onDown({
    p: { x: list[2].x, y: list[2].y }, raw: { x: list[2].x, y: list[2].y },
    snapshot: { shiftKey: true }, data: { node: 2, id: "p1" },
    preciseHit: () => "p1", setDrag: () => {},
  });
  document.getElementById("node-join").click();
});
await page.waitForFunction(async () => (await InkEngine.nodes()).length === 3);
const joined = await page.evaluate(async () => ({ nodes: await InkEngine.nodes(), svg: await InkEngine.saveSvg() }));
record("node-join-averages-endnodes", joined.nodes.length === 3 && Math.abs(joined.nodes[1].x - 120) < 0.2 && Math.abs(joined.nodes[1].y - 70) < 0.2, JSON.stringify(joined.nodes));

await loadOpen();
await page.evaluate(async () => {
  const list = await InkEngine.nodes();
  window.InkNode.onDown({
    p: { x: list[1].x, y: list[1].y }, raw: { x: list[1].x, y: list[1].y },
    snapshot: { shiftKey: false }, data: { node: 1, id: "p1" },
    preciseHit: () => "p1", setDrag: () => {},
  });
  window.InkNode.onDown({
    p: { x: list[2].x, y: list[2].y }, raw: { x: list[2].x, y: list[2].y },
    snapshot: { shiftKey: true }, data: { node: 2, id: "p1" },
    preciseHit: () => "p1", setDrag: () => {},
  });
  document.getElementById("node-joinseg").click();
});
await page.waitForFunction(async () => {
  const svg = await InkEngine.saveSvg();
  return /L 120 100/.test(svg) || (await InkEngine.nodes()).length === 4;
});
const segmented = await page.evaluate(async () => ({ nodes: await InkEngine.nodes(), svg: await InkEngine.saveSvg() }));
record("node-join-segment-keeps-endnodes", segmented.nodes.length === 4 && Math.abs(segmented.nodes[1].y - 40) < 0.2 && Math.abs(segmented.nodes[2].y - 100) < 0.2 && /L 120 100|L 120,100/.test(segmented.svg), JSON.stringify({ count: segmented.nodes.length, d: (segmented.svg.match(/ d="([^"]+)"/) || [])[1] }));

const handles = await page.evaluate(() => Boolean(document.getElementById("node-handles")));
record("node-show-handles-toggle", handles, String(handles));

const rot = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false;
  nv.snapNodes = false; nv.snapPaths = false; nv.snapAlign = false; nv.snapRotation = true; nv.snapObjectMid = false;
  const scene = { width: 800, height: 600, drawList: [{ id: "r", box: { x0: 40, y0: 40, x1: 80, y1: 80 }, obj: { d: "M 40 40 H 80 V 80 H 40 Z", _world: [1, 0, 0, 1, 0, 0] } }] };
  return window.InkSnap.snapPoint({ x: 61, y: 59 }, nv, scene, 1);
});
record("snap-rotation-center", rot.snapped && rot.kind === "rotation-center" && Math.abs(rot.x - 60) < 0.2 && Math.abs(rot.y - 60) < 0.2, JSON.stringify(rot));
record("snap-rotation-center-label", await page.evaluate(() => window.InkSnap.snapLabel("rotation-center") === "Snap to rotation center"), "label");

const arc = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false;
  nv.snapNodes = false; nv.snapPaths = true; nv.snapAlign = false; nv.snapLineMid = false;
  const scene = { width: 800, height: 600, drawList: [{ id: "a", box: { x0: 100, y0: 100, x1: 200, y1: 200 }, obj: { d: "M 100 150 A 50 50 0 0 1 200 150", _world: [1, 0, 0, 1, 0, 0] } }] };
  // Semicircle midpoint is near (150, 100) or (150, 200), not on the chord y=150.
  const up = window.InkSnap.snapPoint({ x: 150, y: 102 }, nv, scene, 1);
  const down = window.InkSnap.snapPoint({ x: 150, y: 198 }, nv, scene, 1);
  return { up, down };
});
record("snap-arc-path-not-chord", (arc.up.snapped && Math.abs(arc.up.y - 150) > 20) || (arc.down.snapped && Math.abs(arc.down.y - 150) > 20), JSON.stringify(arc));

await page.evaluate(async () => {
  await InkEngine.call("loadSvg", `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect id="r1" x="100" y="100" width="40" height="40" fill="#4f8cc9"/></svg>`);
  await InkEditor.syncFromEngine();
  const nv = InkEditor.namedview();
  nv.snapGlobal = true; nv.snapGrids = true; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false; nv.snapNodes = false;
  nv.grids = [{ id: "grid1", type: "xygrid", enabled: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10 }];
});
const wrapBox = await page.evaluate(() => {
  const wrap = document.getElementById("canvas-wrap");
  const r = wrap.getBoundingClientRect();
  const view = window.InkEditor.view;
  return { x: r.left + view.x + 101, y: r.top + view.y + 101 };
});
const snapStatuses = await page.evaluate(async (box) => {
  const wrap = document.getElementById("canvas-wrap");
  wrap.dispatchEvent(new PointerEvent("pointermove", { clientX: box.x, clientY: box.y, bubbles: true, shiftKey: false }));
  await new Promise((r) => setTimeout(r, 80));
  const snappedStatus = document.getElementById("status").textContent;
  wrap.dispatchEvent(new PointerEvent("pointermove", { clientX: box.x + 1, clientY: box.y + 1, bubbles: true, shiftKey: true }));
  await new Promise((r) => setTimeout(r, 80));
  return { snappedStatus, shiftStatus: document.getElementById("status").textContent };
}, wrapBox);
record("shift-postpones-snap", /Snap to/.test(snapStatuses.snappedStatus) && snapStatuses.shiftStatus === "Snap postponed", JSON.stringify(snapStatuses));

await browser.close();
const summary = { inkscape: version, results, pass: results.every((r) => r.pass) };
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.pass) process.exitCode = 1;
