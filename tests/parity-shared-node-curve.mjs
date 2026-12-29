/* Targeted checks for shared paint clones, node handle modifiers, and curve snap.
 * Desktop baseline: Inkscape 1.5-dev (5ebced1).
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const OUT = "/tmp/parity-shared-node";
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

const SHARED_PAT = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
  <defs>
    <pattern id="p1" patternUnits="userSpaceOnUse" width="10" height="10">
      <rect width="10" height="10" fill="#4f8cc9"/>
    </pattern>
  </defs>
  <rect id="r1" x="40" y="40" width="40" height="20" fill="url(#p1)"/>
  <rect id="r2" x="140" y="40" width="40" height="20" fill="url(#p1)"/>
</svg>`;
fs.writeFileSync(`${OUT}/shared-pat.svg`, SHARED_PAT);
inkscape([`${OUT}/shared-pat.svg`, "--actions", "select-by-id:r1;transform-translate:10,20", "-o", `${OUT}/shared-pat-desk.svg`, "--export-plain-svg"]);
const deskPat = fs.readFileSync(`${OUT}/shared-pat-desk.svg`, "utf8");
record("desktop-shared-pattern-clones", /xlink:href="#p1"/.test(deskPat) && /patternTransform="translate\(10,\s*20\)"/.test(deskPat) && /id="r2"[\s\S]*fill="url\(#p1\)"/.test(deskPat), "clone");

const SHARED_GRAD = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
  <defs>
    <linearGradient id="g1" gradientUnits="userSpaceOnUse" x1="40" y1="40" x2="80" y2="40">
      <stop offset="0" stop-color="#4f8cc9"/>
      <stop offset="1" stop-color="#1b1b1b"/>
    </linearGradient>
  </defs>
  <rect id="r1" x="40" y="40" width="40" height="20" fill="url(#g1)"/>
  <rect id="r2" x="140" y="40" width="40" height="20" fill="url(#g1)"/>
</svg>`;
fs.writeFileSync(`${OUT}/shared-grad.svg`, SHARED_GRAD);
inkscape([`${OUT}/shared-grad.svg`, "--actions", "select-by-id:r1;transform-translate:10,20", "-o", `${OUT}/shared-grad-desk.svg`, "--export-plain-svg"]);
const deskGrad = fs.readFileSync(`${OUT}/shared-grad-desk.svg`, "utf8");
record("desktop-shared-gradient-clones", /xlink:href="#g1"/.test(deskGrad) && /gradientTransform="translate\(10,\s*20\)"/.test(deskGrad) && !/<linearGradient[^>]*id="g1"[^>]*gradientTransform=/.test(deskGrad), "clone");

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
  window.InkSelect.state.scalePattern = true;
  await InkEngine.call("translate", 10, 20);
  await InkEditor.syncFromEngine();
  await window.InkSelect.transformPaints([1, 0, 0, 1, 10, 20]);
  await InkEditor.syncFromEngine();
}, SHARED_PAT);
const webPat = await page.evaluate(async () => (await InkEngine.query("defs")) + "\n" + (await InkEngine.saveSvg()));
record("shared-pattern-clones", /href="#p1"/.test(webPat) && /patternTransform="translate\(10,\s*20\)"/.test(webPat) && /id="r2"[\s\S]*fill:url\(#p1\)/.test(webPat) && /id="r1"[\s\S]*fill:url\(#pattern1\)/.test(webPat) && !/<pattern[^>]*id="p1"[^>]*patternTransform=/.test(webPat), webPat.slice(0, 500));

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "r1", 0);
  await InkEditor.syncFromEngine();
  window.InkSelect.state.scaleGradient = true;
  await InkEngine.call("translate", 10, 20);
  await InkEditor.syncFromEngine();
  await window.InkSelect.transformPaints([1, 0, 0, 1, 10, 20]);
  await InkEditor.syncFromEngine();
}, SHARED_GRAD);
const webGrad = await page.evaluate(async () => (await InkEngine.query("defs")) + "\n" + (await InkEngine.saveSvg()));
record("shared-gradient-clones", /href="#g1"/.test(webGrad) && /gradientTransform="translate\(10,\s*20\)"/.test(webGrad) && /id="r1"[\s\S]*fill:url\(#linearGradient1\)/.test(webGrad) && /id="r2"[\s\S]*fill:url\(#g1\)/.test(webGrad) && !/<linearGradient[^>]*id="g1"[^>]*gradientTransform=/.test(webGrad), webGrad.slice(0, 500));

const CURVE = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 100 200 C 100 80 220 80 220 200" fill="none" stroke="#000"/></svg>`;
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
}, CURVE);
async function docToClient(x, y) {
  return page.evaluate((x, y) => {
    const wrap = document.getElementById("canvas-wrap");
    const r = wrap.getBoundingClientRect();
    const view = window.InkEditor.view;
    return { x: r.left + view.x + x * view.scale, y: r.top + view.y + y * view.scale };
  }, x, y);
}
await page.evaluate(async () => {
  await InkEditor.setTool("node");
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
});
const beforeHandle = await page.evaluate(async () => InkEngine.nodes());
const startLen = Math.hypot(beforeHandle[1].x1 - beforeHandle[0].x, beforeHandle[1].y1 - beforeHandle[0].y);
await page.evaluate(async () => {
  const list = await InkEngine.nodes();
  window.InkNode.onDown({
    p: { x: list[1].x1, y: list[1].y1 },
    raw: { x: list[1].x1, y: list[1].y1 },
    snapshot: { shiftKey: false, altKey: false, ctrlKey: false },
    data: { node: 0, handle: 1, id: "p1" },
    preciseHit: () => "p1",
    setDrag: (drag) => { window.__drag = drag; },
  });
});
await page.evaluate(async () => {
  const node = (await InkEngine.nodes())[0];
  await window.InkNode.onMove({
    drag: window.__drag,
    p: { x: node.x + 80, y: node.y },
    raw: { x: node.x + 80, y: node.y },
    evt: { altKey: true, ctrlKey: false, shiftKey: false },
  });
});
const afterAlt = await page.evaluate(async () => InkEngine.nodes());
const altLen = Math.hypot(afterAlt[1].x1 - afterAlt[0].x, afterAlt[1].y1 - afterAlt[0].y);
record("node-handle-alt-preserves-length", Math.abs(altLen - startLen) < 0.6 && Math.abs(afterAlt[1].x1 - afterAlt[0].x) > 1, JSON.stringify({ startLen, altLen, handle: { x: afterAlt[1].x1, y: afterAlt[1].y1 } }));

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
}, CURVE);
await page.evaluate(async () => {
  const list = await InkEngine.nodes();
  window.InkNode.onDown({
    p: { x: list[1].x1, y: list[1].y1 },
    raw: { x: list[1].x1, y: list[1].y1 },
    snapshot: { shiftKey: false, altKey: false, ctrlKey: false },
    data: { node: 0, handle: 1, id: "p1" },
    preciseHit: () => "p1",
    setDrag: (drag) => { window.__drag = drag; },
  });
  const node = list[0];
  await window.InkNode.onMove({
    drag: window.__drag,
    p: { x: node.x + 40, y: node.y + 8 },
    raw: { x: node.x + 40, y: node.y + 8 },
    evt: { altKey: false, ctrlKey: true, shiftKey: false },
  });
});
const afterCtrl = await page.evaluate(async () => InkEngine.nodes());
const ctrlAng = Math.atan2(afterCtrl[1].y1 - afterCtrl[0].y, afterCtrl[1].x1 - afterCtrl[0].x);
record("node-handle-ctrl-snaps-15deg", Math.abs(ctrlAng) < 0.05 || Math.abs(Math.abs(ctrlAng) - Math.PI / 12) < 0.05, JSON.stringify({ ctrlAng, handle: { x: afterCtrl[1].x1, y: afterCtrl[1].y1 } }));

const curveSnap = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false;
  nv.snapNodes = false; nv.snapPaths = true; nv.snapAlign = false; nv.snapPathIntersect = false; nv.snapLineMid = false;
  const scene = { width: 800, height: 600, drawList: [{ id: "p", box: { x0: 100, y0: 80, x1: 220, y1: 200 }, obj: { d: "M 100 200 C 100 80 220 80 220 200", _world: [1, 0, 0, 1, 0, 0] } }] };
  // Cubic midpoint is near (160, 110), not on the chord y=200.
  return window.InkSnap.snapPoint({ x: 160, y: 112 }, nv, scene, 1);
});
record("snap-cubic-path-not-chord", curveSnap.snapped && curveSnap.kind === "path" && curveSnap.y < 150, JSON.stringify(curveSnap));

await browser.close();
const summary = { inkscape: version, results, pass: results.every((r) => r.pass) };
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.pass) process.exitCode = 1;
