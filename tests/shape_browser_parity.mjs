/* Compare the shapes the browser tools actually draw with desktop Inkscape.
 * Baseline: Inkscape 1.5-dev (5ebced1, 2026-11-26).
 * A PARITY.md row may be marked parity only if every check for that tool passes.
 * The older geometry scripts are not used here.
 */
import { spawn, spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import puppeteer from "/tmp/pptr/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = "/tmp/shape-browser-parity";
const INK = process.env.INKSCAPE_BIN || "/tmp/inkscape-1.5/squashfs-root/AppRun";
const REQUIRED = "Inkscape 1.5-dev (5ebced1, 2026-11-26)";
const DISPLAY = process.env.SHAPE_INK_DISPLAY || ":98";
const BLANK = `${OUT}/blank.svg`;
const DRAG_TOL = 1.6;
const EDIT_TOL = 1.0;

fs.mkdirSync(OUT, { recursive: true });

const results = [];
function record(tool, name, pass, detail) {
  results.push({ tool, name, pass: Boolean(pass), detail: detail || "" });
  console.log(`${pass ? "PASS" : "FAIL"} ${tool} ${name}${detail ? " :: " + detail : ""}`);
}

function inkVersion() {
  const r = spawnSync(INK, ["--version"], { encoding: "utf8" });
  const text = `${r.stdout || ""}\n${r.stderr || ""}`;
  const line = text.split("\n").find((row) => row.startsWith("Inkscape "));
  return (line || text).trim();
}

function requireBaseline() {
  const version = inkVersion();
  if (version !== REQUIRED) {
    throw new Error(`Parity checks must use ${REQUIRED}. Found: ${version || "unknown"}`);
  }
  return version;
}

function blankSvg() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="800" height="600" viewBox="0 0 800 600">
  <sodipodi:namedview id="namedview1" inkscape:document-units="px" units="px" inkscape:snap-global="false" showgrid="false" inkscape:current-layer="layer1" />
  <g inkscape:groupmode="layer" id="layer1" inkscape:label="Layer 1" />
</svg>
`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function xdo(args) {
  const r = spawnSync("xdotool", args, { encoding: "utf8", env: { ...process.env, DISPLAY } });
  if (r.status !== 0) throw new Error(`xdotool ${args.join(" ")} failed: ${r.stderr || r.stdout}`);
  return (r.stdout || "").trim();
}

function inkCli(args) {
  const r = spawnSync(INK, args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`inkscape ${args.join(" ")} failed: ${r.stderr || r.stdout}`);
  return `${r.stdout || ""}`;
}

function tokens(d) {
  return d.replace(/,/g, " ").match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
}

function samplePath(d, step = 4) {
  const toks = tokens(d);
  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCx = 0;
  let lastCy = 0;
  const pts = [];
  const num = () => Number(toks[i++]);
  const add = (x, y) => {
    if (pts.length > 20000) throw new Error("path sample overflow");
    pts.push([x, y]);
  };
  const line = (x, y) => {
    const dist = Math.hypot(x - cx, y - cy);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let k = 1; k <= n; k++) add(cx + (x - cx) * k / n, cy + (y - cy) * k / n);
    cx = x;
    cy = y;
  };
  const sampleArc = (x1, y1, rx, ry, phi, large, sweep, x2, y2) => {
    if (rx < 1e-9 || ry < 1e-9) {
      line(x2, y2);
      return;
    }
    const cos = Math.cos(phi), sin = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const x1p = cos * dx + sin * dy;
    const y1p = -sin * dx + cos * dy;
    let rxs = rx * rx, rys = ry * ry;
    const lam = (x1p * x1p) / rxs + (y1p * y1p) / rys;
    if (lam > 1) {
      rx *= Math.sqrt(lam);
      ry *= Math.sqrt(lam);
      rxs = rx * rx;
      rys = ry * ry;
    }
    const sign = large === sweep ? -1 : 1;
    const nume = Math.max(0, rxs * rys - rxs * y1p * y1p - rys * x1p * x1p);
    const den = rxs * y1p * y1p + rys * x1p * x1p;
    const coef = den < 1e-12 ? 0 : sign * Math.sqrt(nume / den);
    const cxp = coef * (rx * y1p) / ry;
    const cyp = coef * -(ry * x1p) / rx;
    const cx0 = cos * cxp - sin * cyp + (x1 + x2) / 2;
    const cy0 = sin * cxp + cos * cyp + (y1 + y2) / 2;
    const angle = (ux, uy, vx, vy) => {
      const dot = ux * vx + uy * vy;
      const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      let a = Math.acos(Math.max(-1, Math.min(1, dot / (len || 1))));
      if (ux * vy - uy * vx < 0) a = -a;
      return a;
    };
    const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let delta = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sweep && delta > 0) delta -= 2 * Math.PI;
    if (sweep && delta < 0) delta += 2 * Math.PI;
    const steps = Math.max(8, Math.ceil(Math.abs(delta) / (Math.PI / 12)));
    for (let k = 1; k <= steps; k++) {
      const t = theta1 + delta * k / steps;
      const px = cos * rx * Math.cos(t) - sin * ry * Math.sin(t) + cx0;
      const py = sin * rx * Math.cos(t) + cos * ry * Math.sin(t) + cy0;
      add(px, py);
    }
  };
  const cubic = (x1, y1, x2, y2, x, y) => {
    const n = 8;
    const x0 = cx;
    const y0 = cy;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const u = 1 - t;
      add(
        u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
      );
    }
    cx = x;
    cy = y;
    lastCx = x2;
    lastCy = y2;
  };
  while (i < toks.length) {
    if (/^[MmLlHhVvCcSsQqTtAaZz]$/.test(toks[i])) {
      cmd = toks[i++];
      if (cmd === "Z" || cmd === "z") {
        line(sx, sy);
        continue;
      }
    }
    if (cmd === "M") {
      cx = num(); cy = num(); sx = cx; sy = cy; add(cx, cy); cmd = "L";
    } else if (cmd === "m") {
      cx += num(); cy += num(); sx = cx; sy = cy; add(cx, cy); cmd = "l";
    } else if (cmd === "L") line(num(), num());
    else if (cmd === "l") line(cx + num(), cy + num());
    else if (cmd === "H") line(num(), cy);
    else if (cmd === "h") line(cx + num(), cy);
    else if (cmd === "V") line(cx, num());
    else if (cmd === "v") line(cx, cy + num());
    else if (cmd === "C") cubic(num(), num(), num(), num(), num(), num());
    else if (cmd === "c") {
      const x1 = cx + num(), y1 = cy + num(), x2 = cx + num(), y2 = cy + num();
      cubic(x1, y1, x2, y2, cx + num(), cy + num());
    }     else if (cmd === "Q") {
      num(); num(); line(num(), num());
    } else if (cmd === "q") {
      num(); num(); line(cx + num(), cy + num());
    } else if (cmd === "S") {
      const x2 = num(), y2 = num(), x = num(), y = num();
      cubic(2 * cx - lastCx, 2 * cy - lastCy, x2, y2, x, y);
    } else if (cmd === "s") {
      const x2 = cx + num(), y2 = cy + num(), x = cx + num(), y = cy + num();
      cubic(2 * cx - lastCx, 2 * cy - lastCy, x2, y2, x, y);
    } else if (cmd === "T") line(num(), num());
    else if (cmd === "t") line(cx + num(), cy + num());
    else if (cmd === "A" || cmd === "a") {
      const rx = Math.abs(num()), ry = Math.abs(num());
      const rot = num() * Math.PI / 180;
      const large = num(), sweep = num();
      const x = cmd === "A" ? num() : cx + num();
      const y = cmd === "A" ? num() : cy + num();
      sampleArc(cx, cy, rx, ry, rot, large, sweep, x, y);
      cx = x;
      cy = y;
    } else if (i < toks.length && !/^[MmLlHhVvCcSsQqTtAaZz]$/.test(toks[i])) {
      throw new Error(`unsupported path command ${cmd} in ${d.slice(0, 80)}`);
    } else {
      break;
    }
  }
  return pts;
}

function pathData(svgText) {
  return [...svgText.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
}

function withoutStroke(svgText) {
  return svgText
    .replace(/stroke:[^;"]+/g, "stroke:none")
    .replace(/\sstroke="[^"]*"/g, ' stroke="none"')
    .replace(/stroke-width:[^;"]+/g, "stroke-width:0");
}

function objectToPath(svgText, name) {
  const src = `${OUT}/${name}-in.svg`;
  const dst = `${OUT}/${name}-path.svg`;
  fs.writeFileSync(src, withoutStroke(svgText));
  inkCli([src, "--actions=select-all;object-to-path;export-filename:" + dst + ";export-type:svg;export-do", "--export-overwrite"]);
  return fs.readFileSync(dst, "utf8");
}

function segmentDistance(pt, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-12) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * vx + (pt[1] - a[1]) * vy) / len2));
  return Math.hypot(pt[0] - (a[0] + t * vx), pt[1] - (a[1] + t * vy));
}

function nearest(pt, cloud) {
  let best = Infinity;
  for (let i = 0; i < cloud.length - 1; i++) {
    best = Math.min(best, segmentDistance(pt, cloud[i], cloud[i + 1]));
  }
  if (cloud.length === 1) best = Math.hypot(pt[0] - cloud[0][0], pt[1] - cloud[0][1]);
  return best;
}

function shapeError(browserSvg, desktopSvg, name) {
  const bPath = objectToPath(browserSvg, `${name}-browser`);
  const dPath = objectToPath(desktopSvg, `${name}-desktop`);
  const bClouds = pathData(bPath).map((d) => samplePath(d)).filter((pts) => pts.length);
  const dClouds = pathData(dPath).map((d) => samplePath(d)).filter((pts) => pts.length);
  if (!bClouds.length || !dClouds.length) return { error: 1e9, detail: `missing path points browser=${bClouds.length} desktop=${dClouds.length}` };
  const bPts = bClouds.flat();
  const dPts = dClouds.flat();
  let worst = 0;
  for (const pt of bPts) worst = Math.max(worst, Math.min(...dClouds.map((cloud) => nearest(pt, cloud))));
  for (const pt of dPts) worst = Math.max(worst, Math.min(...bClouds.map((cloud) => nearest(pt, cloud))));
  return { error: worst, detail: `max outline error ${worst.toFixed(3)}` };
}

function ensureDisplay() {
  const probe = spawnSync("xdpyinfo", [], { encoding: "utf8", env: { ...process.env, DISPLAY } });
  if (probe.status === 0) return;
  spawn("Xvfb", [DISPLAY, "-screen", "0", "1600x1000x24", "-ac"], { detached: true, stdio: "ignore" }).unref();
}

async function ensureServer() {
  const probe = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", "http://127.0.0.1:8080/"], { encoding: "utf8" });
  if ((probe.stdout || "").trim() === "200") return null;
  const child = spawn("python3", ["-m", "http.server", "8080"], { cwd: path.join(ROOT, "web"), stdio: "ignore" });
  for (let i = 0; i < 20; i++) {
    await sleep(150);
    const again = spawnSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", "http://127.0.0.1:8080/"], { encoding: "utf8" });
    if ((again.stdout || "").trim() === "200") return child;
  }
  throw new Error("editor server did not start");
}

class Desktop {
  constructor() {
    this.proc = null;
    this.win = "";
    this.map = null;
  }

  async start() {
    fs.writeFileSync(BLANK, blankSvg());
    spawnSync("pkill", ["-f", "usr/bin/inkscape /tmp/shape-browser-parity/blank.svg"]);
    await sleep(300);
    this.proc = spawn(INK, [BLANK], {
      env: { ...process.env, DISPLAY, INKSCAPE_PROFILE_DIR: `${OUT}/profile` },
      stdio: "ignore",
    });
    for (let i = 0; i < 40; i++) {
      await sleep(250);
      try {
        const found = xdo(["search", "--name", "blank.svg - Inkscape"]);
        if (found) {
          this.win = found.split("\n")[0];
          break;
        }
      } catch (err) { /* window not up yet */ }
    }
    if (!this.win) throw new Error("Inkscape window did not open");
    xdo(["windowmove", this.win, "0", "0"]);
    xdo(["windowsize", this.win, "1600", "1000"]);
    await sleep(400);
    xdo(["key", "--window", this.win, "5"]);
    await sleep(400);
    xdo(["windowfocus", this.win]);
  }

  screenOf(x, y) {
    const m = this.map;
    return {
      x: Math.round((x - m.ax) / m.sx),
      y: Math.round((y - m.ay) / m.sy),
    };
  }

  async save() {
    xdo(["key", "--window", this.win, "ctrl+s"]);
    await sleep(500);
    return fs.readFileSync(BLANK, "utf8");
  }

  async clear() {
    xdo(["key", "--window", this.win, "ctrl+a"]);
    await sleep(80);
    xdo(["key", "--window", this.win, "Delete"]);
    await sleep(200);
  }

  async tool(key) {
    xdo(["key", "--window", this.win, key]);
    await sleep(200);
  }

  async drag(x1, y1, x2, y2, mods = {}) {
    const a = this.screenOf(x1, y1);
    const b = this.screenOf(x2, y2);
    if (mods.ctrl) xdo(["keydown", "ctrl"]);
    if (mods.shift) xdo(["keydown", "shift"]);
    xdo(["mousemove", "--sync", String(a.x), String(a.y)]);
    xdo(["mousedown", "1"]);
    xdo(["mousemove", "--sync", String(b.x), String(b.y)]);
    await sleep(80);
    xdo(["mouseup", "1"]);
    if (mods.shift) xdo(["keyup", "shift"]);
    if (mods.ctrl) xdo(["keyup", "ctrl"]);
    await sleep(250);
  }

  async clickScreen(x, y) {
    xdo(["mousemove", "--sync", String(x), String(y)]);
    xdo(["click", "1"]);
    await sleep(120);
  }

  async typeField(x, y, value) {
    await this.clickScreen(x, y);
    xdo(["key", "--window", this.win, "ctrl+a"]);
    xdo(["type", "--window", this.win, String(value)]);
    xdo(["key", "--window", this.win, "Return"]);
    await sleep(250);
  }

  async calibrate() {
    await this.tool("r");
    // Temporary map from the page rectangle measured on this window layout.
    this.map = { sx: 1008 / 800, sy: 756 / 600, ax: 111 - 0 * (1008 / 800), ay: 140 };
    // The formula above used origin incorrectly. Use a direct first guess, then refine.
    this.map = {
      sx: 0.7926,
      sy: 0.7926,
      ax: -88.0,
      ay: -111.0,
    };
    await this.drag(120, 90, 220, 160);
    const svg = await this.save();
    const query = inkCli([BLANK, "--query-all"]);
    const line = query.split("\n").find((row) => row.startsWith("rect"));
    if (!line) throw new Error("calibration rectangle was not created: " + query);
    const [, x, y, w, h] = line.split(",").map((v, i) => (i === 0 ? v : Number(v)));
    const a = this.screenOf(120, 90);
    const b = this.screenOf(220, 160);
    this.map.sx = w / (b.x - a.x);
    this.map.sy = h / (b.y - a.y);
    this.map.ax = x - a.x * this.map.sx;
    this.map.ay = y - a.y * this.map.sy;
    await this.clear();
    void svg;
  }

  stop() {
    if (this.proc) this.proc.kill("SIGTERM");
  }
}

async function openBrowser() {
  const browser = await puppeteer.launch({
    executablePath: "/usr/local/bin/google-chrome",
    headless: "new",
    userDataDir: `${OUT}/chrome-profile`,
    args: ["--no-sandbox", "--disable-gpu", "--use-gl=swiftshader", "--window-size=1400,900", "--disable-application-cache"],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.setCacheEnabled(false);
  page.on("pageerror", (err) => console.log("PAGEERROR", err.message));
  await page.goto("http://127.0.0.1:8080/?reset=1&v=" + Date.now(), { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.clear());
  await page.goto("http://127.0.0.1:8080/?reset=1&v=" + Date.now(), { waitUntil: "networkidle0" });
  await page.waitForFunction(() => window.InkEditor && window.InkShapeTools && document.getElementById("status").textContent.includes("Ready"), { timeout: 20000 });
  return { browser, page };
}

async function browserReset(page, tool) {
  await page.evaluate(async (toolName) => {
    localStorage.clear();
    await InkEngine.call("newDocument", 800, 600);
    await window.InkEditor.syncFromEngine();
    const snap = document.getElementById("snap-global");
    if (snap && snap.checked) {
      snap.checked = false;
      snap.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const button = document.querySelector(`.tool[data-tool="${toolName}"]`);
    if (button) button.click();
    else await window.InkEditor.setTool(toolName);
  }, tool);
  await sleep(150);
}

async function clientOf(page, x, y) {
  return page.evaluate((x, y) => {
    const wrap = document.getElementById("canvas-wrap");
    const r = wrap.getBoundingClientRect();
    const v = window.InkEditor.view;
    return { x: r.left + v.x + x * v.scale, y: r.top + v.y + y * v.scale };
  }, x, y);
}

async function browserDrag(page, x1, y1, x2, y2, mods = {}) {
  const a = await clientOf(page, x1, y1);
  const b = await clientOf(page, x2, y2);
  if (mods.ctrl) await page.keyboard.down("Control");
  if (mods.shift) await page.keyboard.down("Shift");
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
  if (mods.shift) await page.keyboard.up("Shift");
  if (mods.ctrl) await page.keyboard.up("Control");
  await sleep(250);
}

async function browserSave(page) {
  return page.evaluate(() => InkEngine.saveSvg());
}

async function browserHandleDrag(page, handle, x2, y2) {
  const start = await page.evaluate((name) => {
    const el = document.querySelector(`[data-shape-handle="${name}"]`);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }, handle);
  if (!start) return { ok: false, detail: "browser handle " + handle + " is missing" };
  const end = await clientOf(page, x2, y2);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await sleep(250);
  return { ok: true };
}

async function browserToolbar(page, id, value) {
  const found = await page.evaluate((field, next) => {
    const el = document.getElementById(field);
    if (!el) return false;
    el.value = String(next);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, id, value);
  await sleep(300);
  return found;
}

async function compareCase(tool, name, browserSvg, desktopSvg, tol) {
  fs.writeFileSync(`${OUT}/${name}-browser.svg`, browserSvg);
  fs.writeFileSync(`${OUT}/${name}-desktop.svg`, desktopSvg);
  const drawn = /<(rect|ellipse|circle|path|g)\b/.test(browserSvg);
  if (!drawn) {
    record(tool, name, false, "browser tool drew nothing");
    return;
  }
  const { error, detail } = shapeError(browserSvg, desktopSvg, name);
  record(tool, name, error <= tol, detail);
}

async function main() {
  const version = requireBaseline();
  console.log("baseline", version);
  ensureDisplay();
  const server = await ensureServer();
  const desk = new Desktop();
  const { browser, page } = await openBrowser();
  try {
    await desk.start();
    await desk.calibrate();
    console.log("desktop map", desk.map);

    // Rect drag, Ctrl, Shift, handle, toolbar.
    await browserReset(page, "rect");
    await browserDrag(page, 120, 90, 240, 170);
    let browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("r");
    await desk.drag(120, 90, 240, 170);
    await compareCase("Rect", "rect-drag", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "rect");
    await browserDrag(page, 120, 90, 250, 160, { ctrl: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("r");
    await desk.drag(120, 90, 250, 160, { ctrl: true });
    await compareCase("Rect", "rect-ctrl", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "rect");
    await browserDrag(page, 200, 160, 260, 200, { shift: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("r");
    await desk.drag(200, 160, 260, 200, { shift: true });
    await compareCase("Rect", "rect-shift", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "rect");
    await browserDrag(page, 140, 120, 260, 200);
    const rectHandle = await browserHandleDrag(page, "rect-rx", 230, 120);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("r");
    await desk.drag(140, 120, 260, 200);
    await desk.drag(260, 120, 230, 120);
    if (!rectHandle.ok) record("Rect", "rect-handle", false, rectHandle.detail);
    else await compareCase("Rect", "rect-handle", browserSvg, await desk.save(), EDIT_TOL);

    await browserReset(page, "rect");
    await browserDrag(page, 140, 120, 260, 200);
    const rectBar = await browserToolbar(page, "shape-rect-rx", 12);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("r");
    await desk.drag(140, 120, 260, 200);
    await desk.typeField(345, 88, 12);
    if (!rectBar) record("Rect", "rect-toolbar", false, "browser Rx control missing");
    else await compareCase("Rect", "rect-toolbar", browserSvg, await desk.save(), EDIT_TOL);

    // Ellipse / arc.
    await browserReset(page, "arc");
    await browserDrag(page, 160, 140, 280, 220);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("e");
    await desk.drag(160, 140, 280, 220);
    await compareCase("Arc", "arc-drag", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "arc");
    await browserDrag(page, 160, 140, 280, 205, { ctrl: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("e");
    await desk.drag(160, 140, 280, 205, { ctrl: true });
    await compareCase("Arc", "arc-ctrl", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "arc");
    await browserDrag(page, 220, 180, 290, 230, { shift: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("e");
    await desk.drag(220, 180, 290, 230, { shift: true });
    await compareCase("Arc", "arc-shift", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "arc");
    await browserDrag(page, 200, 180, 280, 230);
    const arcHandle = await browserHandleDrag(page, "arc-rx", 300, 180);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("e");
    await desk.drag(200, 180, 280, 230);
    await desk.drag(280, 180, 300, 180);
    if (!arcHandle.ok) record("Arc", "arc-handle", false, arcHandle.detail);
    else await compareCase("Arc", "arc-handle", browserSvg, await desk.save(), EDIT_TOL);

    await browserReset(page, "arc");
    await browserDrag(page, 200, 180, 280, 230);
    await page.evaluate(() => {
      const start = document.getElementById("shape-arc-start");
      const end = document.getElementById("shape-arc-end");
      if (start) { start.value = "20"; start.dispatchEvent(new Event("change", { bubbles: true })); }
      if (end) { end.value = "140"; end.dispatchEvent(new Event("change", { bubbles: true })); }
    });
    await sleep(300);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("e");
    await desk.drag(200, 180, 280, 230);
    // Arc toolbar start/end sit to the right of Rx/Ry. Use a saved desktop file after
    // setting the same start and end through the toolbar if the fields can be reached.
    await desk.typeField(430, 88, 20);
    await desk.typeField(520, 88, 140);
    await compareCase("Arc", "arc-toolbar", browserSvg, await desk.save(), EDIT_TOL);

    // Star.
    await browserReset(page, "star");
    await browserDrag(page, 220, 200, 300, 150);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("asterisk");
    await desk.drag(220, 200, 300, 150);
    await compareCase("Star", "star-drag", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "star");
    await browserDrag(page, 220, 200, 310, 145, { ctrl: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("asterisk");
    await desk.drag(220, 200, 310, 145, { ctrl: true });
    await compareCase("Star", "star-ctrl", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "star");
    await browserDrag(page, 220, 200, 300, 150);
    const starHandle = await browserHandleDrag(page, "star-r1", 320, 200);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("asterisk");
    await desk.drag(220, 200, 300, 150);
    // Outer tip of a default star points up from the drag end, so drag that tip outward.
    const starSvg = await desk.save();
    const starQuery = inkCli([BLANK, "--query-all"]);
    void starQuery;
    const tip = (() => {
      const m = starSvg.match(/sodipodi:cx="([^"]+)".*sodipodi:cy="([^"]+)".*sodipodi:r1="([^"]+)".*sodipodi:arg1="([^"]+)"/);
      if (!m) return { x: 300, y: 150 };
      const cx = Number(m[1]), cy = Number(m[2]), r1 = Number(m[3]), arg = Number(m[4]);
      return { x: cx + r1 * Math.cos(arg), y: cy + r1 * Math.sin(arg) };
    })();
    await desk.drag(tip.x, tip.y, 320, 200);
    if (!starHandle.ok) record("Star", "star-handle", false, starHandle.detail);
    else await compareCase("Star", "star-handle", browserSvg, await desk.save(), EDIT_TOL);

    await browserReset(page, "star");
    await browserDrag(page, 220, 200, 300, 150);
    const starBar = await browserToolbar(page, "shape-star-sides", 7);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("asterisk");
    await desk.drag(220, 200, 300, 150);
    await desk.typeField(250, 88, 7);
    if (!starBar) record("Star", "star-toolbar", false, "browser Corners control missing");
    else await compareCase("Star", "star-toolbar", browserSvg, await desk.save(), EDIT_TOL);

    // Spiral.
    await browserReset(page, "spiral");
    await browserDrag(page, 240, 220, 330, 180);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("i");
    await desk.drag(240, 220, 330, 180);
    await compareCase("Spiral", "spiral-drag", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "spiral");
    await browserDrag(page, 240, 220, 340, 175, { ctrl: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("i");
    await desk.drag(240, 220, 340, 175, { ctrl: true });
    await compareCase("Spiral", "spiral-ctrl", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "spiral");
    await browserDrag(page, 240, 220, 330, 180);
    const spiralHandle = await browserHandleDrag(page, "spiral-outer", 360, 220);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("i");
    await desk.drag(240, 220, 330, 180);
    const spiralSvg = await desk.save();
    const outer = (() => {
      const m = spiralSvg.match(/sodipodi:cx="([^"]+)".*sodipodi:cy="([^"]+)".*sodipodi:radius="([^"]+)".*sodipodi:argument="([^"]+)"/);
      if (!m) return { x: 330, y: 180 };
      const cx = Number(m[1]), cy = Number(m[2]), rad = Number(m[3]), arg = Number(m[4]);
      const revo = Number((spiralSvg.match(/sodipodi:revolution="([^"]+)"/) || [])[1] || 3);
      const ang = arg + 2 * Math.PI * revo;
      return { x: cx + rad * Math.cos(ang), y: cy + rad * Math.sin(ang) };
    })();
    await desk.drag(outer.x, outer.y, 360, 220);
    if (!spiralHandle.ok) record("Spiral", "spiral-handle", false, spiralHandle.detail);
    else await compareCase("Spiral", "spiral-handle", browserSvg, await desk.save(), EDIT_TOL);

    await browserReset(page, "spiral");
    await browserDrag(page, 240, 220, 330, 180);
    const spiralBar = await browserToolbar(page, "shape-spiral-revo", 5);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("i");
    await desk.drag(240, 220, 330, 180);
    await desk.typeField(180, 88, 5);
    if (!spiralBar) record("Spiral", "spiral-toolbar", false, "browser Turns control missing");
    else await compareCase("Spiral", "spiral-toolbar", browserSvg, await desk.save(), EDIT_TOL);

    // 3D box.
    await browserReset(page, "box3d");
    await browserDrag(page, 180, 160, 300, 250);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("shift+F4");
    await desk.drag(180, 160, 300, 250);
    await compareCase("3DBox", "box-drag", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "box3d");
    await browserDrag(page, 180, 160, 300, 250, { shift: true });
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("shift+F4");
    await desk.drag(180, 160, 300, 250, { shift: true });
    await compareCase("3DBox", "box-shift", browserSvg, await desk.save(), DRAG_TOL);

    await browserReset(page, "box3d");
    await browserDrag(page, 180, 160, 300, 250);
    const boxHandle = await browserHandleDrag(page, "box", 320, 270);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("shift+F4");
    await desk.drag(180, 160, 300, 250);
    await desk.drag(300, 250, 320, 270);
    if (!boxHandle.ok) record("3DBox", "box-handle", false, boxHandle.detail);
    else await compareCase("3DBox", "box-handle", browserSvg, await desk.save(), EDIT_TOL);

    await browserReset(page, "box3d");
    await browserDrag(page, 180, 160, 300, 250);
    const boxBar = await browserToolbar(page, "shape-box-ax", 160);
    browserSvg = await browserSave(page);
    await desk.clear();
    await desk.tool("shift+F4");
    await desk.drag(180, 160, 300, 250);
    await desk.typeField(200, 88, 160);
    if (!boxBar) record("3DBox", "box-toolbar", false, "browser Angle X control missing");
    else await compareCase("3DBox", "box-toolbar", browserSvg, await desk.save(), EDIT_TOL);
  } finally {
    await browser.close();
    desk.stop();
    if (server) server.kill("SIGTERM");
  }

  const tools = ["Rect", "Arc", "Star", "Spiral", "3DBox"];
  const summary = {};
  for (const tool of tools) {
    const rows = results.filter((row) => row.tool === tool);
    summary[tool] = {
      passed: rows.filter((row) => row.pass).length,
      total: rows.length,
      parity: rows.length > 0 && rows.every((row) => row.pass),
      failed: rows.filter((row) => !row.pass).map((row) => row.name),
    };
  }
  console.log(JSON.stringify(summary, null, 2));
  const failed = results.filter((row) => !row.pass).length;
  return failed ? 1 : 0;
}

main().then((code) => process.exit(code)).catch((err) => {
  console.error(err);
  process.exit(1);
});
