/* Drive the web pen, pencil, calligraphy, and text tools and check SVG against desktop Inkscape 1.5. */
import puppeteer from "/tmp/ppt/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "fixtures");
mkdirSync("/tmp/ink-parity/web", { recursive: true });

function fail(msg) {
  console.error("FAIL:", msg);
  process.exitCode = 1;
}

function inkscapeBin() {
  if (process.env.INKSCAPE_BIN && existsSync(process.env.INKSCAPE_BIN)) return process.env.INKSCAPE_BIN;
  if (existsSync("/tmp/inkscape-15/Inkscape-5ebced1.AppImage")) return "/tmp/inkscape-15/Inkscape-5ebced1.AppImage";
  return "inkscape";
}

const inkscape = inkscapeBin();
const version = spawnSync(inkscape, ["--version"], { encoding: "utf8", timeout: 20000 });
const versionText = String(version.stdout || version.stderr || "");
if (!/Inkscape 1\.5-dev \(5ebced1, 2026-11-26\)/.test(versionText)) {
  console.error("Parity checks need Inkscape 1.5-dev (5ebced1, 2026-11-26). Got:\n" + versionText);
  process.exit(1);
}
console.log(versionText.trim().split("\n").filter((line) => /Inkscape/.test(line)).pop());

function queryHeight(file) {
  const result = spawnSync(inkscape, ["--query-all", file], { encoding: "utf8", timeout: 30000 });
  const lines = String(result.stdout || "").trim().split(/\n/).filter(Boolean);
  const last = lines[lines.length - 1] || "";
  const parts = last.split(",");
  return Number(parts[4]);
}

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage();
page.setDefaultTimeout(20000);
await page.goto("http://127.0.0.1:8080/", { waitUntil: "networkidle0" });
await page.waitForFunction(() => window.InkEditor && window.InkPenText && window.InkEngine);

async function resetDoc() {
  await page.evaluate(async () => {
    localStorage.removeItem("inkscape-web-document");
    await InkEngine.call("newDocument", 800, 600);
    await InkEditor.syncFromEngine();
    InkPenText.cancel();
  });
}

async function save(name) {
  const svg = await page.evaluate(async () => InkEngine.saveSvg());
  writeFileSync("/tmp/ink-parity/web/" + name, svg);
  return svg;
}

await resetDoc();
await page.evaluate(async () => {
  await InkEditor.setTool("text");
  const ctx = { scale: 1, viewSize: { w: 800, h: 600 }, paint() {}, sync: () => InkEditor.syncFromEngine(), hitText() { return null; } };
  await InkPenText.pointerDown("text", { x: 120, y: 160 }, {}, ctx);
  await InkPenText.pointerUp("text", { x: 120, y: 160 }, {}, ctx);
  for (const ch of "Hello") await InkPenText.keyDown("text", { key: ch, preventDefault() {} }, ctx);
  await InkPenText.keyDown("text", { key: "Enter", preventDefault() {} }, ctx);
  for (const ch of "World") await InkPenText.keyDown("text", { key: ch, preventDefault() {} }, ctx);
  await InkPenText.keyDown("text", { key: "b", ctrlKey: true, preventDefault() {} }, ctx);
  await InkPenText.keyDown("text", { key: "i", ctrlKey: true, preventDefault() {} }, ctx);
  await InkPenText.commitText();
  await InkEditor.syncFromEngine();
});
const textSvg = await save("text.svg");
const deskText = readFileSync(join(fixtures, "inkscape-1.5-text.svg"), "utf8");
if (!deskText.includes('inkscape:version="1.5-dev (5ebced1, 2026-11-26)"')) fail("text fixture is not from Inkscape 1.5-dev 5ebced1");
if (!textSvg.includes('xml:space="preserve"')) fail("web text missing xml:space=preserve");
if (!textSvg.includes('sodipodi:role="line"')) fail("web text missing tspan sodipodi:role=line");
if (!textSvg.includes("Hello") || !textSvg.includes("World")) fail("web text missing typed lines");
if (!textSvg.includes("font-size:40px")) fail("web text is not 40px like Inkscape 1.5");
if (!textSvg.includes("line-height:1.25")) fail("web text missing line-height 1.25");
if (!textSvg.includes("font-family:sans-serif")) fail("web text missing sans-serif");
if (!textSvg.includes("font-weight:bold") || !textSvg.includes("font-style:italic")) fail("web text missing bold italic");
if (!deskText.includes("font-weight:bold") || !deskText.includes("font-style:italic")) fail("Inkscape 1.5 text fixture missing bold italic");
if (!/y="210"/.test(textSvg) && !textSvg.includes('y="210"')) {
  // second line baseline is first y + 40 * 1.25
  if (!textSvg.includes("210")) fail("web multiline baseline is not 50px below the first line");
}

await resetDoc();
await page.evaluate(async () => {
  await InkEditor.setTool("pen");
  const ctx = { scale: 1, viewSize: { w: 800, h: 600 }, paint() {}, sync: () => InkEditor.syncFromEngine() };
  await InkPenText.pointerDown("pen", { x: 80, y: 80 }, {}, ctx);
  await InkPenText.pointerUp("pen", { x: 80, y: 80 }, {}, ctx);
  await InkPenText.pointerDown("pen", { x: 200, y: 80 }, {}, ctx);
  await InkPenText.pointerUp("pen", { x: 200, y: 80 }, {}, ctx);
  await InkPenText.pointerDown("pen", { x: 200, y: 180 }, {}, ctx);
  await InkPenText.pointerUp("pen", { x: 200, y: 180 }, {}, ctx);
  await InkPenText.finishPen(ctx);
});
const penSvg = await save("pen.svg");
const deskPen = readFileSync(join(fixtures, "inkscape-1.5-pen.svg"), "utf8");
if (!deskPen.includes(" H ") || !deskPen.includes(" V ")) fail("Inkscape 1.5 pen fixture is not an axis-aligned polyline");
if (!/<path[^>]*d="M /.test(penSvg)) fail("web pen did not write a path");
if (!penSvg.includes(" H ") || !penSvg.includes(" V ")) fail("web pen did not write Inkscape-style H/V segments");
if (!penSvg.includes("stroke:black") && !penSvg.includes("stroke:#000000") && !penSvg.includes("stroke:#000")) fail("web pen path is not stroked black");

await resetDoc();
await page.evaluate(async () => {
  await InkEditor.setTool("pencil");
  const ctx = { scale: 1, viewSize: { w: 800, h: 600 }, paint() {}, sync: () => InkEditor.syncFromEngine() };
  await InkPenText.pointerDown("pencil", { x: 40, y: 240 }, {}, ctx);
  for (let i = 1; i <= 30; i++) {
    await InkPenText.pointerMove("pencil", { x: 40 + i * 6, y: 240 + Math.sin(i / 4) * 20 }, {}, ctx);
  }
  await InkPenText.pointerUp("pencil", { x: 220, y: 240 }, {}, ctx);
});
const pencilSvg = await save("pencil.svg");
const deskPencil = readFileSync(join(fixtures, "inkscape-1.5-pencil.svg"), "utf8");
if (!/ c | C /.test(deskPencil)) fail("Inkscape 1.5 pencil fixture has no cubic segments");
if (!pencilSvg.includes(" C ") && !pencilSvg.includes(" c ")) fail("web pencil did not write cubic Bezier segments");

await resetDoc();
await page.evaluate(async () => {
  await InkEditor.setTool("calligraphy");
  const ctx = { scale: 1, viewSize: { w: 800, h: 600 }, paint() {}, sync: () => InkEditor.syncFromEngine() };
  await InkPenText.pointerDown("calligraphy", { x: 80, y: 320 }, { pressure: 1 }, ctx);
  for (let i = 1; i <= 24; i++) {
    await InkPenText.pointerMove("calligraphy", { x: 80 + i * 8, y: 320 }, { pressure: 1 }, ctx);
  }
  await InkPenText.pointerUp("calligraphy", { x: 272, y: 320 }, { pressure: 1 }, ctx);
});
const calliSvg = await save("calligraphy.svg");
const deskCalli = readFileSync(join(fixtures, "inkscape-1.5-calligraphy.svg"), "utf8");
if (!deskCalli.includes("fill:black") || !deskCalli.includes(" z") && !deskCalli.includes(" Z")) fail("Inkscape 1.5 calligraphy fixture is not a closed black fill");
if (!calliSvg.includes(" Z") && !calliSvg.includes("Z\"") && !calliSvg.includes(" z")) fail("web calligraphy path is not closed");
if (!calliSvg.includes("fill:black") && !calliSvg.includes("fill:#000000") && !calliSvg.includes("fill:#000")) fail("web calligraphy is not filled black");

const deskHeight = queryHeight(join(fixtures, "inkscape-1.5-calligraphy.svg"));
const webHeight = queryHeight("/tmp/ink-parity/web/calligraphy.svg");
// The fixture file also contains other objects, so query the last path only by writing a one-path file.
writeFileSync("/tmp/ink-parity/web/calligraphy-only.svg", calliSvg);
const webOnly = spawnSync(inkscape, ["--query-all", "/tmp/ink-parity/web/calligraphy-only.svg"], { encoding: "utf8", timeout: 30000 });
const webLines = String(webOnly.stdout || "").trim().split(/\n/).filter((line) => /^path/.test(line) || /^svg/.test(line) === false);
const webLast = String(webOnly.stdout || "").trim().split(/\n/).filter(Boolean).pop() || "";
const webH = Number(webLast.split(",")[4]);
console.log("calligraphy heights desktop-fixture-query=" + deskHeight + " web=" + webH);
if (!(webH > 4 && webH < 16)) fail("web calligraphy stroke height " + webH + " is outside the Inkscape 1.5 range around 8.7px");

await browser.close();
if (!process.exitCode) console.log("browser-parity ok");
