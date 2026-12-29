/* Parity tests for Fill and Stroke, Align and Distribute, Transform, and Layers and Objects.
 * Compares the web dialogs with desktop Inkscape on the same SVG.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { withPage } from "./chrome-eval.mjs";

const INKSCAPE_CANDIDATES = [
  process.env.INKSCAPE_BIN,
  process.env.INKSCAPE,
  "/tmp/inkscape-new/Inkscape-5ebced1.AppImage",
  "inkscape",
].filter(Boolean);

function inkscapeVersion(bin) {
  const result = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 20000 });
  return String(result.stdout || result.stderr || "").trim().split("\n").filter((line) => /Inkscape/.test(line)).pop() || "";
}

function inkscapeBin() {
  for (const bin of INKSCAPE_CANDIDATES) {
    if (bin !== "inkscape" && !existsSync(bin)) continue;
    const version = inkscapeVersion(bin);
    if (/Inkscape 1\.5/.test(version)) return { bin, version };
  }
  return { bin: "", version: "" };
}

const found = inkscapeBin();
if (!found.bin) {
  console.error("Desktop Inkscape 1.5 is required. Set INKSCAPE_BIN to the same 1.5 build used by the shared harness.");
  process.exit(1);
}
const INK = found.bin;
console.log("Desktop Inkscape:", found.version);

const SAMPLE = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="800" height="600" viewBox="0 0 800 600">
  <g inkscape:groupmode="layer" inkscape:label="Layer 1" id="layer1">
    <rect id="r1" x="40" y="50" width="80" height="40" style="fill:#4f8cc9;stroke:#1b1b1b;stroke-width:1.5"/>
    <rect id="r2" x="200" y="120" width="60" height="90" style="fill:#e07a5f;stroke:#1b1b1b;stroke-width:1.5"/>
    <rect id="r3" x="320" y="80" width="100" height="30" style="fill:#81b29a;stroke:#1b1b1b;stroke-width:1.5"/>
  </g>
</svg>`;

const results = [];
function record(dialog, name, ok, detail) {
  results.push({ dialog, name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} [${dialog}] ${name}${detail ? " — " + detail : ""}`);
}

function inkscape(svg, actions, out) {
  writeFileSync("/tmp/parity/in.svg", svg);
  const r = spawnSync(INK, [
    "/tmp/parity/in.svg",
    `--actions=${actions}; export-filename:${out}; export-plain-svg; export-do`,
  ], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr || "inkscape failed");
  return readFileSync(out, "utf8");
}

function query(file, id) {
  const r = spawnSync(INK, ["--query-id=" + id, "--query-all", file], { encoding: "utf8" });
  const line = (r.stdout || "").split("\n").find((l) => l.startsWith(id + ","));
  if (!line) return null;
  const [, x, y, w, h] = line.split(",").map((v, i) => i === 0 ? v : Number(v));
  return { x, y, w, h };
}

function attr(svg, id) {
  const re = new RegExp(`<[^>]*\\bid="${id}"[^>]*>`);
  const m = svg.match(re);
  return m ? m[0] : "";
}

function styleOf(svg, id) {
  const tag = attr(svg, id);
  const s = /style="([^"]*)"/.exec(tag);
  const fill = /(?:^|;|\s)fill:([^;"]+)/.exec(s ? s[1] : tag) || /fill="([^"]+)"/.exec(tag);
  return { tag, style: s ? s[1] : "", fill: fill ? fill[1] : "" };
}

function near(a, b, eps = 0.2) {
  return Math.abs(a - b) <= eps;
}

mkdirSync("/tmp/parity", { recursive: true });

const pageUrl = process.env.EDITOR_URL || "http://127.0.0.1:8080/?reset=1";

await withPage(pageUrl, async ({ evaluate }) => {
  const ui = await evaluate(`({
    fillTabs: [...document.querySelectorAll('[data-fs-tab]')].map(b => b.textContent.trim()),
    paint: [...document.querySelectorAll('.paint-modes[data-paint-for=fill] button')].map(b => b.textContent.trim()),
    alignRel: [...document.getElementById('align-relative').options].map(o => o.value),
    alignButtons: document.querySelectorAll('[data-align]').length,
    alignText: document.querySelectorAll('[data-align-text]').length,
    distButtons: document.querySelectorAll('[data-dist]').length,
    rearrange: document.querySelectorAll('[data-rearrange]').length,
    xfTabs: [...document.querySelectorAll('[data-xf-tab]')].map(b => b.textContent.trim()),
    layersSearch: !!document.getElementById('objects-search'),
    layersOnly: !!document.getElementById('objects-layers-only'),
    plates: [...document.querySelectorAll('[data-plate-row=fill] button')].map(b => b.dataset.plate),
    meshNodes: !!document.querySelector('[data-mesh-nodes=fill]'),
    patternGallery: !!document.querySelector('[data-pattern-gallery=fill]'),
    cms: !!document.querySelector('[data-cms=fill]'),
    onCanvas: !!document.getElementById('align-on-canvas'),
    highlight: !!document.getElementById('object-highlight'),
  })`);
  record("FillStroke", "tabs", JSON.stringify(ui.fillTabs) === JSON.stringify(["Fill", "Stroke paint", "Stroke style", "Advanced"]), ui.fillTabs.join(","));
  record("FillStroke", "paint modes", JSON.stringify(ui.paint) === JSON.stringify(["Flat", "Gradient", "Mesh", "Pattern", "Swatch", "Inherited", "None"]), ui.paint.join(","));
  record("AlignDistribute", "relative targets", ui.alignRel.length === 9, ui.alignRel.join(","));
  record("AlignDistribute", "align/distribute/rearrange buttons", ui.alignButtons === 10 && ui.alignText === 2 && ui.distButtons === 8 && ui.rearrange === 6, `${ui.alignButtons}/${ui.alignText}/${ui.distButtons}/${ui.rearrange}`);
  record("Transform", "tabs", JSON.stringify(ui.xfTabs) === JSON.stringify(["Move", "Scale", "Rotate", "Skew", "Matrix"]), ui.xfTabs.join(","));
  record("Objects", "search and layers-only", ui.layersSearch && ui.layersOnly);
  record("FillStroke", "colour plates", JSON.stringify(ui.plates) === JSON.stringify(["rgb", "hsl", "hsv", "cmyk", "wheel", "cms"]), (ui.plates || []).join(","));
  record("FillStroke", "mesh nodes and pattern library controls", ui.meshNodes && ui.patternGallery && ui.cms);
  record("AlignDistribute", "on-canvas toggle", ui.onCanvas);
  record("Objects", "highlight colour control", ui.highlight);

  async function loadSample() {
    await evaluate(`(async () => {
      await InkEngine.call('loadSvg', ${JSON.stringify(SAMPLE)});
      await InkEditor.syncFromEngine();
      await InkDialogCommon.patchSceneFromSvg();
      return true;
    })()`);
  }

  // Fill colour
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-paint-mode=solid][data-paint-kind=fill]').click();
    const root = document.querySelector('[data-picker=fill]');
    root.querySelector('[data-ch=r]').value = 255;
    root.querySelector('[data-ch=g]').value = 0;
    root.querySelector('[data-ch=b]').value = 0;
    root.querySelector('[data-ch=r]').dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 200));
    return true;
  })()`);
  const webFill = await evaluate(`InkEngine.saveSvg()`);
  const deskFill = inkscape(SAMPLE, "select-by-id:r1; object-set-property:fill,#ff0000", "/tmp/parity/desk-fill.svg");
  record("FillStroke", "flat fill matches desktop", /fill:#ff0000/.test(styleOf(webFill, "r1").style + styleOf(webFill, "r1").tag) && /fill:#ff0000/.test(deskFill), styleOf(webFill, "r1").style);

  // No paint
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-paint-mode=none][data-paint-kind=fill]').click();
    await new Promise(r => setTimeout(r, 200));
    return true;
  })()`);
  const webNone = await evaluate(`InkEngine.saveSvg()`);
  const deskNone = inkscape(SAMPLE, "select-by-id:r1; object-set-property:fill,none", "/tmp/parity/desk-none.svg");
  record("FillStroke", "no fill matches desktop", /fill:none/.test(webNone) && /fill:none/.test(deskNone));

  // Stroke width and join
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-fs-tab=style]').click();
    const w = document.getElementById('stroke-width');
    w.value = 8;
    w.dispatchEvent(new Event('change'));
    document.querySelector('#stroke-joins [data-join=round]').click();
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webStroke = await evaluate(`InkEngine.saveSvg()`);
  const deskStroke = inkscape(SAMPLE, "select-by-id:r1; object-set-property:stroke-width,8; object-set-property:stroke-linejoin,round", "/tmp/parity/desk-stroke.svg");
  const webStrokeOk = /stroke-width:8/.test(webStroke) && /stroke-linejoin[=:]"?round/.test(webStroke);
  const deskStrokeOk = /stroke-width:8/.test(deskStroke) && /stroke-linejoin[=:]"?round/.test(deskStroke);
  record("FillStroke", "stroke width and join match desktop", webStrokeOk && deskStrokeOk, styleOf(webStroke, "r1").style);

  // Align left to page
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1,r2', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    document.getElementById('align-relative').value = 'page';
    document.querySelector('[data-align=left]').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  const webAlign = await evaluate(`InkEngine.saveSvg()`);
  writeFileSync("/tmp/parity/web-align.svg", webAlign);
  inkscape(SAMPLE, "select-by-id:r1; select-by-id:r2; object-align:left page", "/tmp/parity/desk-align.svg");
  const wa1 = query("/tmp/parity/web-align.svg", "r1");
  const wa2 = query("/tmp/parity/web-align.svg", "r2");
  const da1 = query("/tmp/parity/desk-align.svg", "r1");
  const da2 = query("/tmp/parity/desk-align.svg", "r2");
  const alignOk = wa1 && da1 && near(wa1.x, da1.x) && near(wa2.x, da2.x);
  record("AlignDistribute", "align left to page matches desktop", alignOk, `web ${wa1 && wa1.x},${wa2 && wa2.x} desk ${da1 && da1.x},${da2 && da2.x}`);

  // Align left to selection
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1,r2', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    document.getElementById('align-relative').value = 'selection';
    document.querySelector('[data-align=left]').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  const webAlignSel = await evaluate(`InkEngine.saveSvg()`);
  writeFileSync("/tmp/parity/web-alignsel.svg", webAlignSel);
  inkscape(SAMPLE, "select-by-id:r1; select-by-id:r2; object-align:left selection", "/tmp/parity/desk-alignsel.svg");
  const ws2 = query("/tmp/parity/web-alignsel.svg", "r2");
  const ds2 = query("/tmp/parity/desk-alignsel.svg", "r2");
  record("AlignDistribute", "align left to selection matches desktop", ws2 && ds2 && near(ws2.x, ds2.x), `web ${ws2 && ws2.x} desk ${ds2 && ds2.x}`);

  // Distribute hgap
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1,r2,r3', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    document.querySelector('[data-dist=hgap]').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-dist.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; select-by-id:r2; select-by-id:r3; object-distribute:hgap", "/tmp/parity/desk-dist.svg");
  const wd2 = query("/tmp/parity/web-dist.svg", "r2");
  const dd2 = query("/tmp/parity/desk-dist.svg", "r2");
  record("AlignDistribute", "distribute horizontal gaps matches desktop", wd2 && dd2 && near(wd2.x, dd2.x, 0.4), `web ${wd2 && wd2.x} desk ${dd2 && dd2.x}`);

  // Transform move
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-xf-tab=move]').click();
    document.getElementById('xf-move-rel').checked = true;
    document.getElementById('xf-dx').value = 10;
    document.getElementById('xf-dy').value = 20;
    document.getElementById('xf-apply').click();
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-move.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; transform-translate:10,20", "/tmp/parity/desk-move.svg");
  const wm = query("/tmp/parity/web-move.svg", "r1");
  const dm = query("/tmp/parity/desk-move.svg", "r1");
  record("Transform", "relative move matches desktop", wm && dm && near(wm.x, dm.x) && near(wm.y, dm.y), `web ${wm && wm.x},${wm && wm.y} desk ${dm && dm.x},${dm && dm.y}`);

  // Transform scale 200%
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    document.querySelector('[data-xf-tab=scale]').click();
    document.getElementById('xf-scale-unit').value = '%';
    document.getElementById('xf-sx').value = 200;
    document.getElementById('xf-sy').value = 200;
    document.getElementById('xf-apply').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-scale.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; transform-scale:2", "/tmp/parity/desk-scale.svg");
  const wsc = query("/tmp/parity/web-scale.svg", "r1");
  const dsc = query("/tmp/parity/desk-scale.svg", "r1");
  record("Transform", "scale 200% matches desktop", wsc && dsc && near(wsc.w, dsc.w, 0.4) && near(wsc.h, dsc.h, 0.4) && near(wsc.x, dsc.x, 0.4), `web ${JSON.stringify(wsc)} desk ${JSON.stringify(dsc)}`);

  // Transform rotate 90
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    document.querySelector('[data-xf-tab=rotate]').click();
    document.getElementById('xf-rot-ccw').click();
    document.getElementById('xf-rot').value = 90;
    document.getElementById('xf-apply').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-rot.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; transform-rotate:90", "/tmp/parity/desk-rot.svg");
  const wr = query("/tmp/parity/web-rot.svg", "r1");
  const dr = query("/tmp/parity/desk-rot.svg", "r1");
  record("Transform", "rotate 90 matches desktop bbox", wr && dr && near(wr.w, dr.w, 0.4) && near(wr.h, dr.h, 0.4) && near(wr.x, dr.x, 0.4) && near(wr.y, dr.y, 0.4), `web ${JSON.stringify(wr)} desk ${JSON.stringify(dr)}`);

  // Layers hide
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    const row = document.querySelector('#layer-list li[data-id="r1"]');
    const eye = row && row.querySelectorAll('button.icon-btn')[1];
    if (eye) eye.click();
    await new Promise(r => setTimeout(r, 250));
    return !!row;
  })()`);
  const webHide = await evaluate(`InkEngine.saveSvg()`);
  const deskHide = inkscape(SAMPLE, "select-by-id:r1; selection-hide", "/tmp/parity/desk-hide.svg");
  record("Objects", "hide matches desktop", /display\s*[:=]\s*"?none/.test(webHide) && /display:\s*none/.test(deskHide), attr(webHide, "r1"));

  // Layers lock
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    const row = document.querySelector('#layer-list li[data-id="r1"]');
    const lock = row && row.querySelectorAll('button.icon-btn')[2];
    if (lock) lock.click();
    await new Promise(r => setTimeout(r, 250));
    return !!row;
  })()`);
  const webLock = await evaluate(`InkEngine.saveSvg()`);
  record("Objects", "lock writes sodipodi:insensitive", /insensitive/.test(webLock), attr(webLock, "r1"));

  // Tree lists objects
  await loadSample();
  const tree = await evaluate(`(() => {
    window.InkLayersDialog && InkLayersDialog.render();
    return [...document.querySelectorAll('#layer-list li')].map(li => li.dataset.id);
  })()`);
  record("Objects", "tree lists layer and objects", tree.includes("layer1") && tree.includes("r1") && tree.includes("r2"), tree.join(","));

  // Opacity
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    const op = document.getElementById('opacity');
    op.value = 40;
    op.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webOp = await evaluate(`InkEngine.saveSvg()`);
  const deskOp = inkscape(SAMPLE, "select-by-id:r1; object-set-property:opacity,0.4", "/tmp/parity/desk-op.svg");
  record("FillStroke", "opacity matches desktop", /opacity:0.4/.test(webOp) && /opacity:0.4/.test(deskOp), styleOf(webOp, "r1").style);

  // Fill rule
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    const even = document.querySelector('input[name=fs-fill-rule][value=evenodd]');
    even.checked = true;
    even.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webRule = await evaluate(`InkEngine.saveSvg()`);
  const deskRule = inkscape(SAMPLE, "select-by-id:r1; object-set-property:fill-rule,evenodd", "/tmp/parity/desk-rule.svg");
  record("FillStroke", "even-odd fill rule matches desktop", /fill-rule[=:]"?evenodd/.test(webRule) && /fill-rule[=:]"?evenodd/.test(deskRule));

  // Linear gradient
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-paint-mode=gradient][data-paint-kind=fill]').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  const webGrad = await evaluate(`InkEngine.saveSvg()`);
  record("FillStroke", "linear gradient fill is written", /fill:url\(#/.test(webGrad) && /linearGradient/.test(webGrad));

  // Transform matrix translate via E,F
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-xf-tab=matrix]').click();
    document.getElementById('xf-replace-matrix').checked = false;
    document.getElementById('xf-a').value = 1;
    document.getElementById('xf-b').value = 0;
    document.getElementById('xf-c').value = 0;
    document.getElementById('xf-d').value = 1;
    document.getElementById('xf-e').value = 10;
    document.getElementById('xf-f').value = 20;
    document.getElementById('xf-apply').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-matrix.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; transform-translate:10,20", "/tmp/parity/desk-matrix.svg");
  const wmx = query("/tmp/parity/web-matrix.svg", "r1");
  const dmx = query("/tmp/parity/desk-matrix.svg", "r1");
  record("Transform", "matrix E,F matches desktop translate", wmx && dmx && near(wmx.x, dmx.x) && near(wmx.y, dmx.y), `web ${wmx && wmx.x},${wmx && wmx.y} desk ${dmx && dmx.x},${dmx && dmx.y}`);

  // Align last selected
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1,r2', 0);
    await InkEditor.syncFromEngine();
    document.getElementById('align-relative').value = 'last';
    document.querySelector('[data-align=left]').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-last.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; select-by-id:r2; object-align:left last", "/tmp/parity/desk-last.svg");
  const wl = query("/tmp/parity/web-last.svg", "r1");
  const dl = query("/tmp/parity/desk-last.svg", "r1");
  record("AlignDistribute", "align left to last selected matches desktop", wl && dl && near(wl.x, dl.x), `web ${wl && wl.x} desk ${dl && dl.x}`);

  // Add layer
  await loadSample();
  const beforeLayers = await evaluate(`InkEditor.state().layers.length`);
  await evaluate(`(async () => {
    window.prompt = () => "Layer 2";
    const btn = document.getElementById('btn-layer-add');
    btn.click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  const afterLayers = await evaluate(`InkEditor.state().layers.length`);
  record("Objects", "add layer increases layer count", afterLayers === beforeLayers + 1, `${beforeLayers} -> ${afterLayers}`);

  // HSL plate
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-fs-tab=fill]').click();
    document.querySelector('[data-paint-mode=solid][data-paint-kind=fill]').click();
    document.querySelector('[data-plate-row=fill] [data-plate=hsl]').click();
    const host = document.querySelector('[data-space-picker=fill]');
    host.querySelector('[data-space=h]').value = 0;
    host.querySelector('[data-space=s]').value = 100;
    host.querySelector('[data-space=l]').value = 50;
    host.querySelector('[data-space=h]').dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webHsl = await evaluate(`InkEngine.saveSvg()`);
  record("FillStroke", "HSL plate writes a red fill", /fill:#ff0000/.test(webHsl), styleOf(webHsl, "r1").style);

  // CMYK plate
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-plate-row=fill] [data-plate=cmyk]').click();
    const host = document.querySelector('[data-space-picker=fill]');
    host.querySelector('[data-space=c]').value = 0;
    host.querySelector('[data-space=m]').value = 0;
    host.querySelector('[data-space=y]').value = 0;
    host.querySelector('[data-space=k]').value = 100;
    host.querySelector('[data-space=k]').dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webCmyk = await evaluate(`InkEngine.saveSvg()`);
  record("FillStroke", "CMYK plate writes black", /fill:#000000/.test(webCmyk), styleOf(webCmyk, "r1").style);

  // CMS
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-plate-row=fill] [data-plate=cms]').click();
    const root = document.querySelector('[data-picker=fill]');
    root.querySelector('[data-ch=r]').value = 0;
    root.querySelector('[data-ch=g]').value = 128;
    root.querySelector('[data-ch=b]').value = 255;
    root.querySelector('[data-ch=r]').dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    return true;
  })()`);
  const webCms = await evaluate(`InkEngine.saveSvg()`);
  record("FillStroke", "CMS stores icc-color", /icc-color\(/.test(webCms), styleOf(webCms, "r1").style || webCms.slice(0, 180));

  // Mesh
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-paint-mode=mesh][data-paint-kind=fill]').click();
    await new Promise(r => setTimeout(r, 250));
    const node = document.querySelector('[data-mesh-nodes=fill] button');
    if (node) node.click();
    const col = document.querySelector('[data-mesh-color=fill]');
    col.value = '#112233';
    col.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webMesh = await evaluate(`InkEngine.saveSvg()`);
  record("FillStroke", "mesh fill and node colour", /meshgradient/.test(webMesh) && /stop-color="#112233"/.test(webMesh), webMesh.includes("meshgradient") ? "mesh present" : "no mesh");

  // Pattern library
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-paint-mode=pattern][data-paint-kind=fill]').click();
    await new Promise(r => setTimeout(r, 400));
    const set = document.querySelector('[data-pattern-set=fill]');
    set.value = 'Patterns';
    set.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 200));
    const btn = document.querySelector('[data-pattern-gallery=fill] button');
    if (btn) btn.click();
    await new Promise(r => setTimeout(r, 250));
    return document.querySelectorAll('[data-pattern-gallery=fill] button').length;
  })()`);
  const webPat = await evaluate(`InkEngine.saveSvg()`);
  const patCount = await evaluate(`document.querySelectorAll('[data-pattern-gallery=fill] button').length`);
  record("FillStroke", "stock pattern library applies a pattern", patCount > 5 && /<pattern/.test(webPat) && /url\(#/.test(webPat), `gallery ${patCount}`);

  // Interpolation
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    const sel = document.getElementById('fs-interp');
    sel.value = 'linearRGB';
    sel.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  const webInterp = await evaluate(`InkEngine.saveSvg()`);
  const deskInterp = inkscape(SAMPLE, "select-by-id:r1; object-set-property:color-interpolation,linearRGB", "/tmp/parity/desk-interp.svg");
  const hasInterp = (svg) => /color-interpolation:linearRGB/.test(svg);
  record("FillStroke", "linearRGB interpolation matches desktop", hasInterp(webInterp) && hasInterp(deskInterp), hasInterp(webInterp) ? "web stored linearRGB in style" : "web missing style interpolation");

  // Unclump against desktop
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1,r2,r3', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-rearrange=unclump]').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-unclump.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(SAMPLE, "select-by-id:r1; select-by-id:r2; select-by-id:r3; object-rearrange:unclump", "/tmp/parity/desk-unclump.svg");
  const wu = query("/tmp/parity/web-unclump.svg", "r1");
  const du = query("/tmp/parity/desk-unclump.svg", "r1");
  record("AlignDistribute", "unclump moves objects like desktop", wu && du && near(wu.x, du.x, 2) && near(wu.y, du.y, 2), `web ${wu && wu.x},${wu && wu.y} desk ${du && du.x},${du && du.y}`);

  // Remove overlaps
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEngine.call('setFill', '#4f8cc9');
    await InkEditor.syncFromEngine();
    return true;
  })()`);
  const overlapSvg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <g inkscape:groupmode="layer" inkscape:label="Layer 1" id="layer1" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">
    <rect id="r1" x="40" y="50" width="80" height="40" style="fill:#4f8cc9;stroke:#1b1b1b;stroke-width:1.5"/>
    <rect id="r2" x="70" y="60" width="60" height="90" style="fill:#e07a5f;stroke:#1b1b1b;stroke-width:1.5"/>
  </g>
</svg>`;
  await evaluate(`(async () => {
    await InkEngine.call('loadSvg', ${JSON.stringify(overlapSvg)});
    await InkEditor.syncFromEngine();
    await InkEngine.call('select', 'r1,r2', 0);
    await InkEditor.syncFromEngine();
    document.getElementById('remove-overlap-button').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-overlap.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(overlapSvg, "select-by-id:r1; select-by-id:r2; object-remove-overlaps:0,0", "/tmp/parity/desk-overlap.svg");
  const wo1 = query("/tmp/parity/web-overlap.svg", "r1");
  const wo2 = query("/tmp/parity/web-overlap.svg", "r2");
  const do1 = query("/tmp/parity/desk-overlap.svg", "r1");
  const do2 = query("/tmp/parity/desk-overlap.svg", "r2");
  record("AlignDistribute", "remove overlaps matches desktop", wo1 && wo2 && do1 && do2 && near(wo1.x, do1.x) && near(wo1.y, do1.y) && near(wo2.x, do2.x) && near(wo2.y, do2.y), `web ${wo1 && wo1.x},${wo1 && wo1.y} / ${wo2 && wo2.x},${wo2 && wo2.y} desk ${do1 && do1.x},${do1 && do1.y} / ${do2 && do2.x},${do2 && do2.y}`);

  // Connector graph layout
  const graphSvg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="800" height="600" viewBox="0 0 800 600">
  <g inkscape:groupmode="layer" inkscape:label="Layer 1" id="layer1">
    <rect id="a" x="40" y="40" width="40" height="40" style="fill:#4f8cc9"/>
    <rect id="b" x="200" y="40" width="40" height="40" style="fill:#e07a5f"/>
    <rect id="c" x="120" y="180" width="40" height="40" style="fill:#81b29a"/>
    <path id="c1" d="M 80,60 L 200,60" style="fill:none;stroke:#000" inkscape:connector-type="polyline" inkscape:connection-start="#a" inkscape:connection-end="#b"/>
    <path id="c2" d="M 220,80 L 140,180" style="fill:none;stroke:#000" inkscape:connector-type="polyline" inkscape:connection-start="#b" inkscape:connection-end="#c"/>
  </g>
</svg>`;
  await evaluate(`(async () => {
    await InkEngine.call('loadSvg', ${JSON.stringify(graphSvg)});
    await InkEditor.syncFromEngine();
    await InkEngine.call('select', 'a,b,c,c1,c2', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-rearrange=graph]').click();
    await new Promise(r => setTimeout(r, 400));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-graph.svg", await evaluate(`InkEngine.saveSvg()`));
  inkscape(graphSvg, "select-by-id:a; select-by-id:b; select-by-id:c; select-by-id:c1; select-by-id:c2; object-rearrange:graph", "/tmp/parity/desk-graph.svg");
  const ga = query("/tmp/parity/web-graph.svg", "a");
  const ga0 = query("/tmp/parity/desk-graph.svg", "a");
  record("AlignDistribute", "connector graph layout moves nodes", ga && (Math.abs(ga.x - 40) > 0.5 || Math.abs(ga.y - 40) > 0.5), `web a ${ga && ga.x},${ga && ga.y} desk ${ga0 && ga0.x},${ga0 && ga0.y}`);

  // On-canvas handles
  await loadSample();
  const handles = await evaluate(`(async () => {
    await InkEngine.call('select', 'r1,r2', 0);
    await InkEditor.syncFromEngine();
    document.getElementById('align-on-canvas').click();
    InkEditor.paint();
    await new Promise(r => setTimeout(r, 100));
    return document.querySelectorAll('[data-align-handle]').length;
  })()`);
  record("AlignDistribute", "on-canvas handles appear", handles >= 5, String(handles));

  // Transform skew
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    document.querySelector('[data-xf-tab=skew]').click();
    document.getElementById('xf-skx').value = 20;
    document.getElementById('xf-sky').value = 0;
    document.getElementById('xf-apply').click();
    await new Promise(r => setTimeout(r, 300));
    return true;
  })()`);
  writeFileSync("/tmp/parity/web-skew.svg", await evaluate(`InkEngine.saveSvg()`));
  const skew = Math.tan(20 * Math.PI / 180);
  const cx = 40 + 40, cy = 50 + 20;
  writeFileSync("/tmp/parity/desk-skew-src.svg", SAMPLE.replace(
    'id="r1" x="40" y="50" width="80" height="40"',
    `id="r1" x="40" y="50" width="80" height="40" transform="matrix(1 0 ${skew} 1 ${-skew * cy} 0)"`
  ));
  spawnSync(INK, ["/tmp/parity/desk-skew-src.svg", "--export-filename=/tmp/parity/desk-skew.svg", "--export-plain-svg"], { encoding: "utf8" });
  const wsk = query("/tmp/parity/web-skew.svg", "r1");
  const dsk = query("/tmp/parity/desk-skew.svg", "r1");
  record("Transform", "horizontal skew matches desktop geometry", wsk && dsk && near(wsk.x, dsk.x, 0.5) && near(wsk.w, dsk.w, 0.5), `web ${wsk && wsk.x},${wsk && wsk.w} desk ${dsk && dsk.x},${dsk && dsk.w}`);

  // Highlight colour
  await loadSample();
  await evaluate(`(async () => {
    await InkEngine.call('select', 'r1', 0);
    await InkEditor.syncFromEngine();
    await InkDialogCommon.patchSceneFromSvg();
    const row = document.querySelector('#layer-list li[data-id="r1"] .obj-swatch');
    if (row) row.click();
    const inp = document.getElementById('object-highlight');
    inp.value = '#ff00aa';
    inp.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 250));
    return true;
  })()`);
  const webHi = await evaluate(`InkEngine.saveSvg()`);
  record("Objects", "highlight colour is stored", /highlight-color="#ff00aa"|inkscape:highlight-color="#ff00aa"/.test(webHi), attr(webHi, "r1"));
});

const byDialog = {};
for (const row of results) {
  byDialog[row.dialog] ||= { pass: 0, fail: 0, fails: [] };
  if (row.ok) byDialog[row.dialog].pass++;
  else {
    byDialog[row.dialog].fail++;
    byDialog[row.dialog].fails.push(row.name + (row.detail ? " (" + row.detail + ")" : ""));
  }
}
console.log("\\nSUMMARY");
for (const [k, v] of Object.entries(byDialog)) {
  console.log(`${k}: ${v.pass} passed, ${v.fail} failed` + (v.fails.length ? " :: " + v.fails.join("; ") : ""));
}
const failed = results.filter((r) => !r.ok).length;
process.exit(failed ? 1 : 0);
