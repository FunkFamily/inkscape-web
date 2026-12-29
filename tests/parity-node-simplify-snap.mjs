/* Targeted checks for node simplify, stroke-to-path, insert direction,
 * nodetype persistence, and snap weights. Desktop baseline: Inkscape 1.5-dev.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import puppeteer from "/tmp/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const OUT = "/tmp/parity-node-more";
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

const SIMP = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 40 40 L 60 40.2 L 80 39.8 L 100 40 L 100 100" fill="none" stroke="#000"/></svg>`;
fs.writeFileSync(`${OUT}/simplify-in.svg`, SIMP);
inkscape([`${OUT}/simplify-in.svg`, "--actions", "select-by-id:p1;path-simplify", "-o", `${OUT}/simplify-out.svg`, "--export-plain-svg"]);
const deskSimp = fs.readFileSync(`${OUT}/simplify-out.svg`, "utf8");
record("desktop-simplify-reduces-nodes", /d="/.test(deskSimp) && !/60 40\.2|60,40/.test(deskSimp), (deskSimp.match(/ d="[^"]+"/) || [])[0]);

const STROKE = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 40 40 L 120 40" fill="none" stroke="#000" stroke-width="10"/></svg>`;
fs.writeFileSync(`${OUT}/stroke-in.svg`, STROKE);
inkscape([`${OUT}/stroke-in.svg`, "--actions", "select-by-id:p1;object-stroke-to-path", "-o", `${OUT}/stroke-out.svg`, "--export-plain-svg"]);
const deskStroke = fs.readFileSync(`${OUT}/stroke-out.svg`, "utf8");
record("desktop-stroke-to-path-box", /v 10 h 80|v10h80|h 80/.test(deskStroke.replace(/\s+/g, " ")), (deskStroke.match(/ d="[^"]+"/) || [])[0]);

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

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
  document.getElementById("node-simplify").click();
}, SIMP);
await page.waitForFunction(async () => (await InkEngine.nodes()).length <= 3);
const simp = await page.evaluate(async () => InkEngine.nodes());
record("node-simplify-drops-collinear", simp.length === 3 && Math.abs(simp[1].x - 100) < 0.2, JSON.stringify(simp));

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEngine.call("convertToPath");
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
  document.getElementById("node-stroke-path").click();
}, STROKE);
await page.waitForFunction(async () => /Z/.test(await InkEngine.saveSvg()));
const stroke = await page.evaluate(async () => InkEngine.saveSvg());
record("stroke-to-path-makes-outline", /Z/.test(stroke) && /35/.test(stroke) && /45/.test(stroke), (stroke.match(/ d="[^"]+"/) || [])[0]);

const LINE = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><path id="p1" d="M 40 80 L 160 80 L 160 160" fill="none" stroke="#000"/></svg>`;
await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
  const list = await InkEngine.nodes();
  window.InkNode.onDown({
    p: { x: list[1].x, y: list[1].y }, raw: { x: list[1].x, y: list[1].y },
    snapshot: { shiftKey: false }, data: { node: 1, id: "p1" },
    preciseHit: () => "p1", setDrag: () => {},
  });
  document.getElementById("node-insert-left").click();
}, LINE);
await page.waitForFunction(async () => (await InkEngine.nodes()).length === 4);
const inserted = await page.evaluate(async () => InkEngine.nodes());
record("insert-node-left", inserted.length === 4 && inserted[1].x > 40 && inserted[1].x < 160, JSON.stringify(inserted.map((n) => ({ i: n.i, x: n.x, y: n.y }))));

await page.evaluate(async (svg) => {
  await InkEngine.call("loadSvg", svg);
  await InkEngine.call("select", "p1", 0);
  await InkEditor.syncFromEngine();
  await InkEditor.setTool("node");
  const list = await InkEngine.nodes();
  window.InkNode.onDown({
    p: { x: list[1].x, y: list[1].y }, raw: { x: list[1].x, y: list[1].y },
    snapshot: { shiftKey: false }, data: { node: 1, id: "p1" },
    preciseHit: () => "p1", setDrag: () => {},
  });
  document.getElementById("node-smooth").click();
}, LINE);
await new Promise((r) => setTimeout(r, 200));
const typed = await page.evaluate(async () => (await InkEngine.saveSvg()).includes("sodipodi:nodetypes"));
record("node-types-persist", typed, String(typed));

const weight = await page.evaluate(() => {
  const nv = window.InkSnap.parseNamedview("");
  nv.snapGlobal = true; nv.snapGrids = false; nv.snapGuides = false; nv.snapBBox = false; nv.snapPage = false;
  nv.snapNodes = true; nv.snapPaths = true; nv.snapAlign = false; nv.snapLineMid = false;
  const scene = { width: 800, height: 600, drawList: [{ id: "p", box: { x0: 40, y0: 40, x1: 120, y1: 40 }, obj: { d: "M 40 40 L 120 40", _world: [1, 0, 0, 1, 0, 0] } }] };
  // Point is equally near the end node (40,40) and the path. Node should win the tie.
  return window.InkSnap.snapPoint({ x: 40, y: 40.3 }, nv, scene, 1);
});
record("snap-weight-prefers-node", weight.snapped && weight.kind === "node", JSON.stringify(weight));

await browser.close();
const summary = { inkscape: version, results, pass: results.every((r) => r.pass) };
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.pass) process.exitCode = 1;
