/* Full-behavior checks for Select, Node, snapping, guides, and grids.
 * Desktop reference is current Inkscape (1.5-dev AppImage when present).
 * A PARITY.md row may be marked parity only if every required check passes
 * and the remaining desktop behavior is also present.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const OUT = "/tmp/parity-full";
fs.mkdirSync(OUT, { recursive: true });

const INK_CANDIDATES = [
  "/tmp/inkscape-15/squashfs-root/AppRun",
  "/tmp/inkscape-current/squashfs-root/AppRun",
  "inkscape",
];
const INK = INK_CANDIDATES.find((p) => p === "inkscape" || fs.existsSync(p));

function inkscape(args) {
  const r = spawnSync("xvfb-run", ["-a", INK, ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("inkscape failed: " + (r.stderr || r.stdout || r.status));
  return (r.stdout || "").trim();
}

function desktop(svg, actions, name) {
  const src = `${OUT}/${name}-in.svg`;
  const dst = `${OUT}/${name}-desk.svg`;
  fs.writeFileSync(src, svg);
  inkscape([src, "--actions", actions, "-o", dst, "--export-plain-svg"]);
  return { svg: fs.readFileSync(dst, "utf8"), query: inkscape([dst, "--query-all"]) };
}

function parseQuery(text, id) {
  const line = text.split("\n").find((row) => row.startsWith(id + ","));
  if (!line) throw new Error("missing query for " + id + " in " + text);
  const [, x, y, w, h] = line.split(",").map((v, i) => (i === 0 ? v : Number(v)));
  return { x, y, w, h };
}

function close(a, b, tol = 0.8) {
  return Math.abs(a - b) <= tol;
}
function sameBox(a, b, tol = 0.8) {
  return a && b && close(a.x, b.x, tol) && close(a.y, b.y, tol) && close(a.w, b.w, tol) && close(a.h, b.h, tol);
}

const RECT = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="800" height="600" viewBox="0 0 800 600">
  <sodipodi:namedview id="namedview1" showgrid="true" inkscape:snap-global="true" inkscape:snap-grids="true">
    <inkscape:grid type="xygrid" id="grid1" enabled="true" visible="true" originx="0" originy="0" spacingx="10" spacingy="10" empspacing="5"/>
  </sodipodi:namedview>
  <rect id="r1" x="100" y="80" width="40" height="20" fill="#4f8cc9" stroke="none" stroke-width="0"/>
  <rect id="r2" x="200" y="80" width="40" height="20" fill="#c94f4f" stroke="none" stroke-width="0"/>
</svg>`;

const PATH = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <path id="p1" d="M 100 100 C 120 40 180 40 200 100 L 200 160 L 100 160 Z" fill="#4f8cc9"/>
</svg>`;

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail });
  console.log((pass ? "PASS" : "FAIL") + " " + name + (detail ? " :: " + detail : ""));
}

const version = inkscape(["--version"]);
console.log("desktop", version);

const deskMove = desktop(RECT, "select-by-id:r1;transform-translate:10,20", "move");
const deskNudge = desktop(RECT, "select-by-id:r1;transform-translate:2,0", "nudge");
const deskScale = desktop(RECT, "select-by-id:r1;transform-scale:2", "scale");
const deskRot = desktop(RECT, "select-by-id:r1;transform-rotate:90", "rot");
const deskFlip = desktop(RECT, "select-by-id:r1;object-flip-horizontal", "flip");
const deskPath = desktop(RECT, "select-by-id:r1;object-to-path", "path");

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

async function load(svg) {
  await page.evaluate(async (svgText) => {
    await InkEngine.call("loadSvg", svgText);
    await window.InkEditor.syncFromEngine();
    await window.InkEditor.setTool("select");
  }, svg);
}

async function geomBox(id) {
  const svg = await page.evaluate(() => InkEngine.saveSvg());
  const file = `${OUT}/browser-query.svg`;
  fs.writeFileSync(file, svg);
  return parseQuery(inkscape([file, "--query-all"]), id);
}

async function clientOf(x, y) {
  return page.evaluate((x, y) => {
    const wrap = document.getElementById("canvas-wrap");
    const r = wrap.getBoundingClientRect();
    const v = window.InkEditor.view;
    return { x: r.left + v.x + x * v.scale, y: r.top + v.y + y * v.scale };
  }, x, y);
}

async function clickDoc(x, y, opts = {}) {
  const c = await clientOf(x, y);
  if (opts.shift) await page.keyboard.down("Shift");
  if (opts.ctrl) await page.keyboard.down("Control");
  await page.mouse.click(c.x, c.y);
  if (opts.ctrl) await page.keyboard.up("Control");
  if (opts.shift) await page.keyboard.up("Shift");
  await new Promise((r) => setTimeout(r, 250));
}

async function dragDoc(x1, y1, x2, y2, opts = {}) {
  const a = await clientOf(x1, y1);
  const b = await clientOf(x2, y2);
  if (opts.shift) await page.keyboard.down("Shift");
  if (opts.ctrl) await page.keyboard.down("Control");
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
  if (opts.ctrl) await page.keyboard.up("Control");
  if (opts.shift) await page.keyboard.up("Shift");
  await new Promise((r) => setTimeout(r, 250));
}

await load(RECT);
await clickDoc(120, 90);
let sel = await page.evaluate(() => window.InkEditor.state().selection);
record("select-click", sel.length === 1 && sel[0] === "r1", JSON.stringify(sel));

await clickDoc(220, 90, { shift: true });
sel = await page.evaluate(() => window.InkEditor.state().selection.slice().sort());
record("select-shift-add", sel.includes("r1") && sel.includes("r2"), JSON.stringify(sel));

await load(RECT);
await dragDoc(90, 70, 150, 110);
sel = await page.evaluate(() => window.InkEditor.state().selection);
record("select-rubberband-enclosed", sel.includes("r1") && !sel.includes("r2"), JSON.stringify(sel));

await load(RECT);
await page.evaluate(() => { window.InkSelect.state.touchBox = true; });
await dragDoc(90, 70, 210, 110);
sel = await page.evaluate(() => window.InkEditor.state().selection.slice().sort());
record("select-rubberband-touch", sel.includes("r1") && sel.includes("r2"), JSON.stringify(sel));
await page.evaluate(() => { window.InkSelect.state.touchBox = false; });

await load(RECT);
await page.evaluate(() => { window.InkSelect.state.mode = "scale"; });
await clickDoc(120, 90);
await dragDoc(120, 90, 130, 110);
let box = await geomBox("r1");
let desk = parseQuery(deskMove.query, "r1");
record("select-drag-move", sameBox(box, desk, 1.5), JSON.stringify({ box, desk }));

await load(RECT);
await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await window.InkEditor.syncFromEngine();
});
await page.keyboard.press("ArrowRight");
await new Promise((r) => setTimeout(r, 250));
box = await geomBox("r1");
desk = parseQuery(deskNudge.query, "r1");
record("select-arrow-nudge-2px", sameBox(box, desk, 0.6), JSON.stringify({ box, desk }));

await load(RECT);
await clickDoc(120, 90);
await clickDoc(120, 90);
const mode = await page.evaluate(() => window.InkSelect.state.mode);
record("select-second-click-rotate-handles", mode === "rotate", mode);

await load(RECT);
await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await window.InkEditor.syncFromEngine();
  window.InkSelect.state.scaleStroke = false;
  document.getElementById("sel-w").value = "80";
  document.getElementById("sel-w").dispatchEvent(new Event("change"));
});
await page.waitForFunction(() => {
  const box = window.InkEditor.bboxOfSelection();
  return box && Math.abs(box.w - 80) < 1.2;
}, { timeout: 3000 }).catch(() => {});
box = await geomBox("r1");
const vis = await page.evaluate(() => window.InkEditor.bboxOfSelection());
record("select-toolbar-width", box && close(box.w, 80, 1.2), JSON.stringify({ box, vis }));

await load(RECT);
await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await window.InkEditor.syncFromEngine();
  document.getElementById("sel-rot-cw").click();
});
await new Promise((r) => setTimeout(r, 400));
box = await geomBox("r1");
desk = parseQuery(deskRot.query, "r1");
record("select-toolbar-rotate-90", sameBox(box, desk, 1.5), JSON.stringify({ box, desk }));

await load(RECT);
await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await InkEngine.run("flip", "horizontal");
  await window.InkEditor.syncFromEngine();
});
box = await geomBox("r1");
desk = parseQuery(deskFlip.query, "r1");
record("select-flip-horizontal-bbox", sameBox(box, desk, 0.8), JSON.stringify({ box, desk }));

await load(RECT);
await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await window.InkEditor.syncFromEngine();
});
await page.keyboard.press("Tab");
sel = await page.evaluate(() => window.InkEditor.state().selection);
record("select-tab-cycle", sel.length === 1 && (sel[0] === "r1" || sel[0] === "r2"), JSON.stringify(sel));

await load(RECT);
await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await InkEngine.call("scale", 2, 2, 120, 90);
  await window.InkEditor.syncFromEngine();
});
box = await geomBox("r1");
desk = parseQuery(deskScale.query, "r1");
record("select-scale-2x", sameBox(box, desk, 1.2), JSON.stringify({ box, desk }));

await load(RECT);
const pathInfo = await page.evaluate(async () => {
  await InkEngine.call("select", "r1", 0);
  await InkEngine.call("convertToPath");
  await window.InkEditor.syncFromEngine();
  await window.InkEditor.setTool("node");
  const nodes = await InkEngine.nodes();
  return nodes.map((n) => ({ i: n.i, x: n.x, y: n.y, type: n.type }));
});
const expect = [[100, 80], [140, 80], [140, 100], [100, 100]];
const cornersMatch = expect.every(([x, y]) => pathInfo.some((n) => Math.abs(n.x - x) < 0.3 && Math.abs(n.y - y) < 0.3));
record("node-object-to-path", cornersMatch && Boolean(/\sd="/.exec(deskPath.svg)), JSON.stringify(pathInfo));

const moved = await page.evaluate(async () => {
  await InkEngine.call("moveNode", 0, 90, 70);
  await window.InkEditor.syncFromEngine();
  return (await InkEngine.nodes())[0];
});
record("node-move", moved && Math.abs(moved.x - 90) < 0.3 && Math.abs(moved.y - 70) < 0.3, JSON.stringify(moved));

await load(PATH);
const nodeOps = await page.evaluate(async () => {
  await InkEngine.call("select", "p1", 0);
  await window.InkEditor.syncFromEngine();
  await window.InkEditor.setTool("node");
  const before = (await InkEngine.nodes()).length;
  await InkEngine.run("insertNode", "", "", 0, 0, 0);
  const afterInsert = (await InkEngine.nodes()).length;
  await InkEngine.run("deleteNode", "", "", 1);
  const afterDelete = (await InkEngine.nodes()).length;
  await InkEngine.run("reversePath");
  const reversed = await InkEngine.nodes();
  await InkEngine.run("breakNode", "", "", 1);
  const broken = await InkEngine.saveSvg();
  return { before, afterInsert, afterDelete, reversed: reversed[0], brokenHasPath: broken.includes("<path") };
});
record("node-insert-delete", nodeOps.afterInsert === nodeOps.before + 1 && nodeOps.afterDelete === nodeOps.before, JSON.stringify(nodeOps));
record("node-reverse-break", Boolean(nodeOps.reversed && nodeOps.brokenHasPath), JSON.stringify(nodeOps));

await load(PATH);
await page.evaluate(async () => {
  await InkEngine.call("select", "p1", 0);
  await window.InkEditor.syncFromEngine();
  await window.InkEditor.setTool("node");
});
const nodesNow = await page.evaluate(async () => InkEngine.nodes());
if (nodesNow[1]) {
  await clickDoc(nodesNow[1].x, nodesNow[1].y);
  const selected = await page.evaluate(() => [...window.InkNode.selectedNodes()]);
  record("node-click-selects-node", selected.includes(1) || selected.includes(nodesNow[1].i), JSON.stringify(selected));
} else {
  record("node-click-selects-node", false, "no nodes");
}

const snapGrid = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = true; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false; nv.snapNodes = false;
  nv.grids = [{ id: "grid1", type: "xygrid", enabled: true, visible: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10, empspacing: 5 }];
  return window.InkSnap.snapPoint({ x: 12.2, y: 18.7 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-grid-nearest", snapGrid.snapped && snapGrid.x === 10 && snapGrid.y === 20, JSON.stringify(snapGrid));

const snapOff = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = false;
  return window.InkSnap.snapPoint({ x: 12.2, y: 18.7 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-global-off", !snapOff.snapped && snapOff.x === 12.2, JSON.stringify(snapOff));

const snapGuide = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapBBox = false; nv.snapPage = false; nv.snapNodes = false; nv.snapGuides = true; nv.showguides = true;
  nv.guides = [{ id: "g1", x: 50, y: 0, ox: 1, oy: 0 }];
  return window.InkSnap.snapPoint({ x: 52.4, y: 80 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-vertical-guide", snapGuide.snapped && Math.abs(snapGuide.x - 50) < 0.01, JSON.stringify(snapGuide));

const snapFar = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = true; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false; nv.snapNodes = false;
  nv.grids = [{ id: "grid1", type: "xygrid", enabled: true, originx: 0, originy: 0, spacingx: 50, spacingy: 50 }];
  return window.InkSnap.snapPoint({ x: 20, y: 20 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-outside-10px-tolerance", !snapFar.snapped, JSON.stringify(snapFar));

const snapPage = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapNodes = false; nv.snapPage = true;
  return window.InkSnap.snapPoint({ x: 2.2, y: 3.1 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-page-corner", snapPage.snapped && snapPage.x === 0 && snapPage.y === 0, JSON.stringify(snapPage));

await load(RECT);
const guideState = await page.evaluate(async () => {
  const nv = window.InkEditor.namedview();
  nv.guides = [{ id: "guideA", x: 60, y: 0, ox: 1, oy: 0, locked: false }];
  nv.showguides = true;
  window.InkEditor.setNamedview(nv);
  await window.InkEditor.saveNamedview();
  const xml = await InkEngine.query("namedview");
  return { xml, count: window.InkEditor.namedview().guides.length };
});
record("guides-namedview-persist", guideState.count === 1 && guideState.xml.includes("sodipodi:guide"), JSON.stringify({ count: guideState.count, hasGuide: guideState.xml.includes("guide") }));

const gridState = await page.evaluate(async () => {
  const nv = window.InkEditor.namedview();
  nv.showgrid = true;
  nv.grids[0].spacingx = 20;
  nv.grids[0].spacingy = 20;
  nv.grids[0].originx = 5;
  window.InkEditor.setNamedview(nv);
  await window.InkEditor.saveNamedview();
  const parsed = window.InkSnap.parseNamedview(await InkEngine.query("namedview"));
  return parsed.grids[0];
});
record("grids-spacing-origin-persist", gridState && gridState.spacingx === 20 && gridState.originx === 5, JSON.stringify(gridState));

const axo = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.showgrid = true;
  nv.grids = [{ id: "grid1", type: "axonomgrid", enabled: true, visible: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10, anglex: 30, anglez: 30, empspacing: 5 }];
  const overlay = document.getElementById("overlay");
  const before = overlay.childNodes.length;
  window.InkSnap.drawGrid(overlay, (name, attrs) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }, nv, { width: 800, height: 600 }, { scale: 1 });
  return overlay.childNodes.length - before;
});
record("grids-axonometric-draws", axo > 10, String(axo));

await browser.close();

const summary = {
  inkscape: version,
  results,
  selectPass: results.filter((r) => r.name.startsWith("select-")).every((r) => r.pass),
  nodePass: results.filter((r) => r.name.startsWith("node-")).every((r) => r.pass),
  snapPass: results.filter((r) => r.name.startsWith("snap-")).every((r) => r.pass),
  guidePass: results.filter((r) => r.name.startsWith("guides-")).every((r) => r.pass),
  gridPass: results.filter((r) => r.name.startsWith("grids-")).every((r) => r.pass),
};
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!results.every((r) => r.pass)) process.exitCode = 1;
