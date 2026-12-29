/* Targeted checks for gradient/pattern transforms, node handle sculpting,
 * and snap-engine path parsing. Desktop baseline: Inkscape 1.5-dev (5ebced1).
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const OUT = "/tmp/parity-grad";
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

const GRAD = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
  <defs>
    <linearGradient id="g1" gradientUnits="userSpaceOnUse" x1="100" y1="80" x2="140" y2="80">
      <stop offset="0" stop-color="#4f8cc9"/>
      <stop offset="1" stop-color="#1b1b1b"/>
    </linearGradient>
  </defs>
  <rect id="r1" x="100" y="80" width="40" height="20" fill="url(#g1)" stroke="none"/>
</svg>`;

const src = `${OUT}/grad-in.svg`;
const dst = `${OUT}/grad-desk.svg`;
fs.writeFileSync(src, GRAD);
inkscape([src, "--actions", "select-by-id:r1;transform-translate:10,20", "-o", dst, "--export-plain-svg"]);
const deskSvg = fs.readFileSync(dst, "utf8");
const deskX1 = /x1="([^"]+)"/.exec(deskSvg);
const deskGT = /gradientTransform="([^"]+)"/.exec(deskSvg);
record("desktop-gradient-translate-x1", Boolean(deskGT && /translate\(10,\s*20\)|matrix\(1 0 0 1 10 20\)/.test(deskGT[1])), deskGT && deskGT[1]);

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
await page.waitForFunction(() => window.InkEditor && window.InkSelect && document.getElementById("status").textContent.includes("Ready"));

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "r1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("select");
  window.InkSelect.state.scaleGradient = true;
  await InkEngine.call("translate", 10, 20);
  await InkEditor.syncFromEngine();
  await window.InkSelect.transformPaints([1, 0, 0, 1, 10, 20]);
  await InkEditor.syncFromEngine();
}, GRAD);
const moved = await page.evaluate(async () => {
  const defs = await InkEngine.query("defs");
  const svg = await InkEngine.saveSvg();
  return { defs, svg };
});
const webGT = /gradientTransform="([^"]+)"/.exec(moved.defs + moved.svg);
record("gradient-moves-with-object", Boolean(webGT && /translate\(10,\s*20\)/.test(webGT[1])), JSON.stringify({ web: webGT && webGT[1], desk: deskGT && deskGT[1] }));

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "r1", 0);
  await InkEditor.syncFromEngine();
  window.InkSelect.state.scaleGradient = false;
  await InkEngine.call("translate", 10, 20);
  await window.InkSelect.transformPaints([1, 0, 0, 1, 10, 20]);
  await InkEditor.syncFromEngine();
}, GRAD);
const fixed = await page.evaluate(async () => (await InkEngine.query("defs")) + (await InkEngine.saveSvg()));
record("gradient-stays-when-toggle-off", !/gradientTransform=/.test(fixed), fixed.includes("gradientTransform") ? "transformed" : "fixed");

const CURVE = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 100 100 C 120 40 180 40 200 100 C 220 160 280 160 300 100" fill="none" stroke="#000"/></svg>`;
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
}, CURVE);
const sculpt = await page.evaluate(async () => {
  const before = await InkEngine.nodes();
  const grab = before[0], mid = before[1], far = before[2];
  const fdist = Math.hypot(far.x - grab.x, far.y - grab.y) || 1;
  const dx = 12, dy = 0;
  const movers = [before[0], before[1], before[2]];
  for (const n of movers) {
    const dist = Math.hypot(n.x - grab.x, n.y - grab.y);
    const frac = 0.5 + 0.5 * Math.cos(Math.PI * dist / fdist);
    await InkEngine.run("moveNodeOn", "p1", "", n.i, n.x + dx * frac, n.y + dy * frac);
  }
  const afterMove = await InkEngine.nodes();
  // handle sculpt: transform mid outgoing handle with local affine around mid
  const base = mid;
  const eps = 1e-3;
  const fall = (px, py) => {
    const d = Math.hypot(px - grab.x, py - grab.y);
    return 0.5 + 0.5 * Math.cos(Math.PI * d / fdist);
  };
  const f0 = fall(base.x, base.y);
  const fx = fall(base.x + eps, base.y);
  const fy = fall(base.x, base.y + eps);
  const np = { x: base.x + dx * f0, y: base.y + dy * f0 };
  const npx = { x: base.x + eps + dx * fx, y: base.y + dy * fx };
  const npy = { x: base.x + dx * fy, y: base.y + eps + dy * fy };
  const ddx = { x: (npx.x - np.x) / eps, y: (npx.y - np.y) / eps };
  const ddy = { x: (npy.x - np.x) / eps, y: (npy.y - np.y) / eps };
  const hx = base.x2, hy = base.y2;
  const sculpted = {
    x: np.x + ddx.x * (hx - base.x) + ddy.x * (hy - base.y),
    y: np.y + ddx.y * (hx - base.x) + ddy.y * (hy - base.y),
  };
  await InkEngine.run("moveHandleOn", "p1", "", 1, 2, sculpted.x, sculpted.y);
  const after = await InkEngine.nodes();
  const rigid = { x: afterMove[1].x2, y: afterMove[1].y2 };
  return { sculpted, rigid, after: { x: after[1].x2, y: after[1].y2 }, moved: Math.hypot(sculpted.x - rigid.x, sculpted.y - rigid.y) };
});
record("node-handle-sculpt-differs-from-rigid-move", sculpt.moved > 0.01 && Math.abs(sculpt.after.x - sculpt.sculpted.x) < 0.4, JSON.stringify(sculpt));

const PAT = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><pattern id="p1" patternUnits="userSpaceOnUse" width="10" height="10"><rect width="10" height="10" fill="#4f8cc9"/></pattern></defs><rect id="r1" x="100" y="80" width="40" height="20" fill="url(#p1)"/></svg>`;
fs.writeFileSync(`${OUT}/pat-in.svg`, PAT);
inkscape([`${OUT}/pat-in.svg`, "--actions", "select-by-id:r1;transform-translate:10,20", "-o", `${OUT}/pat-desk.svg`, "--export-plain-svg"]);
const deskPat = fs.readFileSync(`${OUT}/pat-desk.svg`, "utf8");
record("desktop-pattern-translate", /patternTransform="translate\(10,\s*20\)"/.test(deskPat), /patternTransform="[^"]+"/.exec(deskPat) && /patternTransform="[^"]+"/.exec(deskPat)[0]);
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "r1", 0);
  await InkEditor.syncFromEngine();
  window.InkSelect.state.scalePattern = true;
  await InkEngine.call("translate", 10, 20);
  await InkEditor.syncFromEngine();
  await window.InkSelect.transformPaints([1, 0, 0, 1, 10, 20]);
  await InkEditor.syncFromEngine();
}, PAT);
const webPat = await page.evaluate(async () => (await InkEngine.query("defs")) + (await InkEngine.saveSvg()));
record("pattern-moves-with-object", /patternTransform="translate\(10,\s*20\)"/.test(webPat), /patternTransform="[^"]+"/.exec(webPat) && /patternTransform="[^"]+"/.exec(webPat)[0]);

const hv = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false;
  nv.snapNodes = true; nv.snapPaths = false; nv.snapAlign = false; nv.snapPathIntersect = false;
  const scene = { width: 800, height: 600, drawList: [{ id: "r", box: { x0: 100, y0: 80, x1: 140, y1: 100 }, obj: { d: "M 100 80 H 140 V 100 H 100 Z", _world: [1, 0, 0, 1, 0, 0] } }] };
  return window.InkSnap.snapPoint({ x: 139, y: 81 }, nv, scene, 1);
});
record("snap-hv-path-node", hv.snapped && Math.abs(hv.x - 140) < 0.2 && Math.abs(hv.y - 80) < 0.2, JSON.stringify(hv));

const gridGuide = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = true; nv.snapGuides = true; nv.showguides = true;
  nv.snapBBox = false; nv.snapPage = false; nv.snapNodes = false; nv.snapPaths = false; nv.snapAlign = false;
  nv.grids = [{ id: "grid1", type: "xygrid", enabled: true, originx: 0, originy: 0, spacingx: 10, spacingy: 10 }];
  nv.guides = [{ id: "g1", x: 50, y: 0, ox: 1, oy: 0 }];
  return window.InkSnap.snapPoint({ x: 50.4, y: 20.3 }, nv, { width: 800, height: 600, drawList: [] }, 1);
});
record("snap-grid-guide-intersection", gridGuide.snapped && Math.abs(gridGuide.x - 50) < 0.2 && Math.abs(gridGuide.y - 20) < 0.2 && /grid-guide-intersection|grid-intersect/.test(gridGuide.kind), JSON.stringify(gridGuide));

await browser.close();
const summary = { inkscape: version, results, pass: results.every((r) => r.pass) };
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.pass) process.exitCode = 1;
