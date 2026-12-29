/* Parity tests for Fill and Stroke, Align and Distribute, Transform, and Layers and Objects.
 * Compares the web dialogs with desktop Inkscape on the same SVG.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { withPage } from "./chrome-eval.mjs";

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
  const r = spawnSync("inkscape", [
    "/tmp/parity/in.svg",
    `--actions=${actions}; export-filename:${out}; export-plain-svg; export-do`,
  ], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr || "inkscape failed");
  return readFileSync(out, "utf8");
}

function query(file, id) {
  const r = spawnSync("inkscape", ["--query-id=" + id, "--query-all", file], { encoding: "utf8" });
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
  })`);
  record("FillStroke", "tabs", JSON.stringify(ui.fillTabs) === JSON.stringify(["Fill", "Stroke paint", "Stroke style", "Advanced"]), ui.fillTabs.join(","));
  record("FillStroke", "paint modes", JSON.stringify(ui.paint) === JSON.stringify(["Flat", "Gradient", "Mesh", "Pattern", "Swatch", "Inherited", "None"]), ui.paint.join(","));
  record("AlignDistribute", "relative targets", ui.alignRel.length === 9, ui.alignRel.join(","));
  record("AlignDistribute", "align/distribute/rearrange buttons", ui.alignButtons === 10 && ui.alignText === 2 && ui.distButtons === 8 && ui.rearrange === 6, `${ui.alignButtons}/${ui.alignText}/${ui.distButtons}/${ui.rearrange}`);
  record("Transform", "tabs", JSON.stringify(ui.xfTabs) === JSON.stringify(["Move", "Scale", "Rotate", "Skew", "Matrix"]), ui.xfTabs.join(","));
  record("Objects", "search and layers-only", ui.layersSearch && ui.layersOnly);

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
