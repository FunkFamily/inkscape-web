/* Measured baselines for docs/PERFORMANCE.md. Not a 60 fps claim. */
function makeGridSvg(count) {
  const cols = Math.ceil(Math.sqrt(count));
  const size = 18;
  const gap = 6;
  let body = "";
  for (let i = 0; i < count; i++) {
    const x = 20 + (i % cols) * (size + gap);
    const y = 20 + Math.floor(i / cols) * (size + gap);
    const fill = i % 2 ? "#4f8cc9" : "#e85d4c";
    body += `<rect id="r${i}" x="${x}" y="${y}" width="${size}" height="${size}" style="fill:${fill};stroke:#1b1b1b;stroke-width:1"/>`;
  }
  const dim = 40 + cols * (size + gap);
  return `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}"><g inkscape:groupmode="layer" inkscape:label="Layer 1" id="layer1">${body}</g></svg>`;
}

function median(values) {
  const s = values.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

export async function runBench(ctx) {
  const out = {
    userAgent: navigator.userAgent,
    backend: ctx.backend,
    startupMs: ctx.startupMs,
    notes: [],
  };

  const openCounts = [1000, 5000, 10000];
  out.open = {};
  for (const count of openCounts) {
    const svg = makeGridSvg(count);
    const t0 = performance.now();
    const ok = await InkEngine.call("loadSvg", svg);
    await ctx.syncFromEngine();
    const ms = performance.now() - t0;
    out.open[count] = { ok: !!ok, ms, bytes: svg.length, objects: ctx.scene.drawList.length };
  }

  const panCount = out.open[10000] && out.open[10000].ok ? 10000 : (out.open[5000] && out.open[5000].ok ? 5000 : 1000);
  if (!(out.open[10000] && out.open[10000].ok)) {
    await InkEngine.call("loadSvg", makeGridSvg(panCount));
    await ctx.syncFromEngine();
  }
  ctx.view.scale = 0.35;
  ctx.view.x = 20;
  ctx.view.y = 20;
  ctx.renderer.interacting = true;
  const frames = [];
  for (let i = 0; i < 40; i++) {
    ctx.view.x -= 8;
    ctx.view.y -= 3;
    const t0 = performance.now();
    ctx.paint();
    frames.push(performance.now() - t0);
    await new Promise((r) => requestAnimationFrame(r));
  }
  ctx.renderer.interacting = false;
  out.pan = {
    objects: panCount,
    frames: frames.length,
    medianMs: median(frames),
    p95Ms: frames.slice().sort((a, b) => a - b)[Math.floor(frames.length * 0.95)],
    maxMs: Math.max(...frames),
    lastRasterMs: ctx.renderer.rasterMs,
    lastGpuMs: ctx.renderer.gpuMs,
  };

  await InkEngine.call("newDocument", 800, 600);
  const a = await InkEngine.call("addRect", 0, 0, 80, 80);
  const b = await InkEngine.call("addRect", 40, 40, 80, 80);
  await InkEngine.call("select", a + "," + b, 0);
  const tb = performance.now();
  const boolOk = await InkEngine.call("booleanOp", "union");
  out.booleanMs = performance.now() - tb;
  out.booleanOk = !!boolOk;

  await InkEngine.call("loadSvg", makeGridSvg(panCount));
  await ctx.syncFromEngine();
  const ts = performance.now();
  const svgOut = await InkEngine.saveSvg();
  out.exportSvgMs = performance.now() - ts;
  out.exportSvgBytes = svgOut.length;

  const tp = performance.now();
  try {
    await ctx.exportPng();
    out.exportPngMs = performance.now() - tp;
    out.exportPngOk = true;
  } catch (err) {
    out.exportPngMs = performance.now() - tp;
    out.exportPngOk = false;
    out.exportPngError = String(err);
  }

  out.undoBytes = InkEngine.undoBytes();
  out.undoDepth = InkEngine.undoDepth();
  document.title = "BENCH_DONE";
  const pre = document.createElement("pre");
  pre.id = "bench-results";
  pre.textContent = JSON.stringify(out, null, 2);
  document.body.appendChild(pre);
  window.__BENCH__ = out;
  return out;
}
