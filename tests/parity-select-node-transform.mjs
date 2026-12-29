/* Compare browser engine results with desktop Inkscape 1.5-dev.
 * Earlier 1.2.2 checks do not count. Transform dialog checks in this file
 * are re-run against 1.5 only so they are not counted from 1.2.2.
 * A PARITY.md row may be marked parity only if the matching checks pass.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const OUT = "/tmp/parity-run";
fs.mkdirSync(OUT, { recursive: true });

const BASELINE = "Inkscape 1.5-dev (5ebced1, 2026-11-26)";
const INK = [process.env.INKSCAPE_BIN, "/tmp/inkscape-15/squashfs-root/AppRun"]
  .filter(Boolean)
  .find((p) => fs.existsSync(p));
if (!INK) {
  throw new Error("Desktop Inkscape 1.5-dev is required. Set INKSCAPE_BIN to the 1.5 AppImage.");
}

function inkscape(args) {
  const r = spawnSync("xvfb-run", ["-a", INK, ...args], { encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error("inkscape failed: " + (r.stderr || r.stdout || r.status));
  }
  return (r.stdout || "").trim();
}

function inkscapeVersion() {
  const text = inkscape(["--version"]);
  return text.split("\n").map((line) => line.trim()).filter((line) => /^Inkscape\b/.test(line)).pop() || text;
}

function desktopTransform(svg, actions, name) {
  const src = `${OUT}/${name}-in.svg`;
  const dst = `${OUT}/${name}-desk.svg`;
  fs.writeFileSync(src, svg);
  inkscape([src, "--actions", actions, "-o", dst, "--export-plain-svg"]);
  const q = inkscape([dst, "--query-all"]);
  return { svg: fs.readFileSync(dst, "utf8"), query: q };
}

function parseQuery(text, id) {
  const line = text.split("\n").find((row) => row.startsWith(id + ","));
  if (!line) throw new Error("missing query for " + id + " in " + text);
  const [, x, y, w, h] = line.split(",").map((v, i) => (i === 0 ? v : Number(v)));
  return { x, y, w, h };
}

function close(a, b, tol = 0.6) {
  return Math.abs(a - b) <= tol;
}

function sameBox(a, b, tol = 0.6) {
  return close(a.x, b.x, tol) && close(a.y, b.y, tol) && close(a.w, b.w, tol) && close(a.h, b.h, tol);
}

const RECT = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <rect id="r1" x="100" y="80" width="40" height="20" fill="#4f8cc9"/>
</svg>`;

const results = [];
function record(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? "PASS" : "FAIL") + " " + name + (detail ? " :: " + detail : ""));
}

const version = inkscapeVersion();
console.log("desktop", version);
if (!version.includes("1.5") || /1\.(2|4)\./.test(version)) {
  throw new Error("Parity checks require " + BASELINE + ". Got: " + version);
}

// Desktop baselines
const deskMove = desktopTransform(RECT, "select-by-id:r1;transform-translate:10,20", "move");
const deskScale = desktopTransform(RECT, "select-by-id:r1;transform-scale:2", "scale");
const deskRot = desktopTransform(RECT, "select-by-id:r1;transform-rotate:90", "rot");
const deskPath = desktopTransform(RECT, "select-by-id:r1;object-to-path", "path");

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
await page.waitForFunction(() => window.InkEditor && window.InkTransform && document.getElementById("status").textContent.includes("Ready"));

async function loadRect() {
  await page.evaluate(async (svg) => {
    await InkEngine.call("loadSvg", svg);
    await window.InkEditor.syncFromEngine();
    await InkEngine.call("select", "r1", 0);
    await window.InkEditor.syncFromEngine();
  }, RECT);
}

async function browserBox() {
  return page.evaluate(() => {
    const obj = window.InkEditor.scene.find("r1") || window.InkEditor.selectedObjects()[0];
    if (!obj) return null;
    if (obj.type === "rect") {
      const m = obj._world || [1, 0, 0, 1, 0, 0];
      const pts = [[obj.x, obj.y], [obj.x + obj.w, obj.y], [obj.x, obj.y + obj.h], [obj.x + obj.w, obj.y + obj.h]]
        .map(([x, y]) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }));
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    const nums = String(obj.d || "").match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const m = obj._world || [1, 0, 0, 1, 0, 0];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = Number(nums[i]), y = Number(nums[i + 1]);
      const wx = m[0] * x + m[2] * y + m[4];
      const wy = m[1] * x + m[3] * y + m[5];
      x0 = Math.min(x0, wx); y0 = Math.min(y0, wy); x1 = Math.max(x1, wx); y1 = Math.max(y1, wy);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
}

await loadRect();
await page.evaluate(async () => {
  document.getElementById("xf-dx").value = "10";
  document.getElementById("xf-dy").value = "-20";
  document.getElementById("xf-move-rel").checked = true;
  await window.InkTransform.applyMove();
});
let box = await browserBox();
let desk = parseQuery(deskMove.query, "r1");
record("transform-move-bbox", sameBox(box, desk), JSON.stringify({ box, desk }));

await loadRect();
await page.evaluate(async () => {
  document.getElementById("xf-sx").value = "200";
  document.getElementById("xf-sy").value = "200";
  await window.InkTransform.applyScale();
});
box = await browserBox();
desk = parseQuery(deskScale.query, "r1");
record("transform-scale-bbox", sameBox(box, desk), JSON.stringify({ box, desk }));

await loadRect();
await page.evaluate(async () => {
  document.getElementById("xf-rot").value = "90";
  await window.InkTransform.applyRotate();
});
box = await browserBox();
desk = parseQuery(deskRot.query, "r1");
record("transform-rotate-bbox", sameBox(box, desk, 1.2), JSON.stringify({ box, desk }));

await loadRect();
await page.evaluate(async () => {
  await InkEngine.call("translate", 10, 20);
  await window.InkEditor.syncFromEngine();
});
box = await browserBox();
desk = parseQuery(deskMove.query, "r1");
record("select-move-bbox", sameBox(box, desk), JSON.stringify({ box, desk }));

await loadRect();
const nodeInfo = await page.evaluate(async () => {
  await InkEngine.call("convertToPath");
  await window.InkEditor.syncFromEngine();
  const nodes = await InkEngine.nodes();
  return nodes.map((n) => ({ i: n.i, x: n.x, y: n.y }));
});
const pathD = /\sd="([^"]+)"/.exec(deskPath.svg);
const corners = nodeInfo.filter((n, i, arr) => i === 0 || n.x !== arr[0].x || n.y !== arr[0].y);
const expect = [[100, 80], [140, 80], [140, 100], [100, 100]];
const cornersMatch = expect.every(([x, y]) => corners.some((n) => Math.abs(n.x - x) < 0.2 && Math.abs(n.y - y) < 0.2));
record("node-object-to-path", Boolean(pathD && cornersMatch), JSON.stringify({ nodeInfo, d: pathD && pathD[1] }));

const movedNode = await page.evaluate(async () => {
  await InkEngine.call("moveNode", 0, 90, 70);
  await window.InkEditor.syncFromEngine();
  const nodes = await InkEngine.nodes();
  return nodes[0];
});
record("node-move-updates-point", movedNode && Math.abs(movedNode.x - 90) < 0.2 && Math.abs(movedNode.y - 70) < 0.2, JSON.stringify(movedNode));

const snap = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true;
  nv.snapGrids = true;
  nv.snapGuides = false;
  nv.snapBBox = false;
  nv.snapPage = false;
  nv.snapNodes = false;
  nv.grids = [{ id: "grid1", enabled: true, visible: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10, empspacing: 5 }];
  return window.InkSnap.snapPoint({ x: 12.2, y: 18.7 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-grid-nearest", snap.snapped && snap.x === 10 && snap.y === 20, JSON.stringify(snap));

await browser.close();

const summary = {
  inkscape: version,
  results,
  transformPass: results.filter((r) => r.name.startsWith("transform-")).every((r) => r.pass),
  selectMovePass: results.find((r) => r.name === "select-move-bbox")?.pass,
  nodePartial: results.filter((r) => r.name.startsWith("node-")).every((r) => r.pass),
  snapGridPass: results.find((r) => r.name === "snap-grid-nearest")?.pass,
};
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!results.every((r) => r.pass)) process.exitCode = 1;
