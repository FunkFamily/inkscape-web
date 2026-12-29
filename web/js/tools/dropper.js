/* SPDX-License-Identifier: GPL-3.0-or-later
 * Dropper tool. Matches Inkscape src/ui/tools/dropper-tool.cpp:
 * click sets fill, Shift+click sets stroke, drag averages a circular area,
 * Alt inverts, Ctrl drops the selected colour onto the hovered item.
 */
(function () {
  const T = window.InkTools;
  let centre = null;
  let radius = 0;
  let dragging = false;
  let stored = null;

  function sampleCanvas() {
    const h = T.api();
    const w = Math.max(1, Math.round(h.scene.width));
    const hgt = Math.max(1, Math.round(h.scene.height));
    const off = document.createElement("canvas");
    off.width = w;
    off.height = hgt;
    const ctx = off.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, hgt);
    h.scene.drawList.forEach((item) => {
      const obj = item.obj;
      ctx.save();
      const m = obj._world || [1, 0, 0, 1, 0, 0];
      ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity;
      if (obj.type === "text") {
        ctx.font = (obj.fontSize || 24) + "px " + (obj.fontFamily || "sans-serif");
        ctx.fillStyle = obj.fill && obj.fill !== "none" ? obj.fill : "#000";
        ctx.fillText(obj.text || "", obj.x, obj.y);
      } else {
        const path = new Path2D(obj.d || "");
        if (obj.fill && obj.fill !== "none") {
          ctx.fillStyle = String(obj.fill).startsWith("url(") ? "#4f8cc9" : obj.fill;
          ctx.fill(path);
        }
        if (obj.stroke && obj.stroke !== "none") {
          ctx.strokeStyle = String(obj.stroke).startsWith("url(") ? "#1b1b1b" : obj.stroke;
          ctx.lineWidth = obj.strokeWidth || 1;
          ctx.stroke(path);
        }
      }
      ctx.restore();
    });
    return { canvas: off, ctx, dpr: 1 };
  }

  function docToCanvas(p) {
    return { x: p.x, y: p.y };
  }

  function pickPixel(p) {
    const sample = sampleCanvas();
    if (!sample) {
      const id = T.api().preciseHit(p.x, p.y);
      if (!id) return { r: 255, g: 255, b: 255, a: 1 };
      const obj = T.api().scene.find(id);
      return T.parseHex(obj && obj.fill) || { r: 79, g: 140, b: 201, a: 1 };
    }
    const c = docToCanvas(p);
    const x = Math.max(0, Math.min(sample.canvas.width - 1, Math.floor(c.x)));
    const y = Math.max(0, Math.min(sample.canvas.height - 1, Math.floor(c.y)));
    const d = sample.ctx.getImageData(x, y, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  }

  function averageArea(center, radDoc) {
    const sample = sampleCanvas();
    if (!sample) return pickPixel(center);
    const c = docToCanvas(center);
    const rad = Math.max(1, radDoc);
    const x0 = Math.max(0, Math.floor(c.x - rad));
    const y0 = Math.max(0, Math.floor(c.y - rad));
    const x1 = Math.min(sample.canvas.width, Math.ceil(c.x + rad));
    const y1 = Math.min(sample.canvas.height, Math.ceil(c.y + rad));
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    const data = sample.ctx.getImageData(x0, y0, w, h).data;
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x0 + x - c.x;
        const dy = y0 + y - c.y;
        if (dx * dx + dy * dy > rad * rad) continue;
        const i = (y * w + x) * 4;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3];
        n++;
      }
    }
    if (!n) return pickPixel(center);
    return { r: r / n, g: g / n, b: b / n, a: a / n / 255 };
  }

  async function applyColor(color, snap) {
    const h = T.api();
    let c = color;
    if (snap.altKey) c = T.invertColor(c);
    const hex = T.toHex(c);
    const pickAlpha = T.checked("dropper-pick-alpha", false);
    const setAlpha = T.checked("dropper-set-alpha", true);
    if (snap.ctrlKey) {
      const id = h.preciseHit(h._lastDoc.x, h._lastDoc.y);
      if (id) await InkEngine.call("select", id, 0);
    }
    if (snap.shiftKey) await InkEngine.call("setStroke", hex);
    else await InkEngine.call("setFill", hex);
    if (pickAlpha && setAlpha) await InkEngine.call("setOpacity", c.a);
    await h.syncFromEngine();
    h.setStatus("Picked " + hex + (pickAlpha ? " alpha " + c.a.toFixed(3) : ""));
    stored = c;
  }

  T.register("dropper", {
    hint: "Click to set fill, Shift+Click to set stroke; drag to average color in area; with Alt to pick inverse color.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      centre = { x: p.x, y: p.y };
      radius = 0;
      dragging = true;
      T.api()._lastDoc = p;
    },
    pointerMove(p) {
      T.api()._lastDoc = p;
      if (!dragging || !centre) {
        stored = pickPixel(p);
        return;
      }
      radius = Math.min(T.dist(centre, p), 400 / T.api().view.scale);
      stored = averageArea(centre, radius);
      T.api().paint();
    },
    async pointerUp(p, snap) {
      if (snap.button !== 0) return;
      dragging = false;
      T.api()._lastDoc = p;
      let color;
      if (snap.ctrlKey) {
        const sel = T.api().selectedObjects()[0];
        const src = snap.shiftKey ? (sel && sel.stroke) : (sel && sel.fill);
        color = T.parseHex(src) || pickPixel(p);
      } else if (radius > 0) {
        color = averageArea(centre, radius);
      } else {
        color = pickPixel(p);
      }
      radius = 0;
      await applyColor(color, snap);
      T.api().paint();
    },
    drawOverlay() {
      if (!dragging || !centre || radius <= 0) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("circle", {
        cx: centre.x, cy: centre.y, r: radius,
        fill: "none", stroke: "rgba(0,0,0,0.5)", "stroke-width": 1 / h.view.scale,
      }));
    },
    pickPixel,
    averageArea,
  });
})();
