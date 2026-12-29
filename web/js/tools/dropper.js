/* SPDX-License-Identifier: GPL-3.0-or-later
 * Dropper tool. Matches Inkscape src/ui/tools/dropper-tool.cpp:
 * click sets fill, Shift+click sets stroke, drag averages a circular area
 * whose radius is the screen distance capped at 400 px, Alt inverts, Ctrl
 * drops the selected colour onto the hovered item, visible colour is composed
 * with the page, Pick/Assign control alpha, Ctrl+C copies the colour.
 */
(function () {
  const T = window.InkTools;
  let centre = null;
  let radius = 0;
  let dragging = false;
  let stored = null;
  let canvasColor = null;

  function pickAlpha() { return T.checked("dropper-pick-alpha", false); }
  function setAlpha() { return T.checked("dropper-set-alpha", true); }

  function composeVisible(c) {
    const a = c.a == null ? 1 : c.a;
    return {
      r: c.r * a + 255 * (1 - a),
      g: c.g * a + 255 * (1 - a),
      b: c.b * a + 255 * (1 - a),
      a: 1,
    };
  }

  function pickPixel(p) {
    const sample = T.renderPage();
    const x = Math.max(0, Math.min(sample.w - 1, Math.floor(p.x)));
    const y = Math.max(0, Math.min(sample.h - 1, Math.floor(p.y)));
    const d = sample.ctx.getImageData(x, y, 1, 1).data;
    let c = { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    if (!pickAlpha() || c.a === 0) c = composeVisible(c);
    return c;
  }

  function averageArea(center, radDoc) {
    const sample = T.renderPage();
    const rad = Math.max(1, radDoc);
    const x0 = Math.max(0, Math.floor(center.x - rad));
    const y0 = Math.max(0, Math.floor(center.y - rad));
    const x1 = Math.min(sample.w, Math.ceil(center.x + rad));
    const y1 = Math.min(sample.h, Math.ceil(center.y + rad));
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    const data = sample.ctx.getImageData(x0, y0, w, h).data;
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x0 + x - center.x;
        const dy = y0 + y - center.y;
        if (dx * dx + dy * dy > rad * rad) continue;
        const i = (y * w + x) * 4;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3];
        n++;
      }
    }
    if (!n) return pickPixel(center);
    let c = { r: r / n, g: g / n, b: b / n, a: a / n / 255 };
    if (!pickAlpha() || c.a === 0) c = composeVisible(c);
    return c;
  }

  function selectionColor(stroke) {
    const sel = T.api().selectedObjects()[0];
    if (!sel) return null;
    const src = stroke ? sel.stroke : sel.fill;
    const c = T.parseHex(src);
    if (!c) return null;
    c.a = sel.opacity == null ? 1 : sel.opacity;
    return c;
  }

  async function applyColor(color, snap, dropTarget) {
    const h = T.api();
    let c = { ...color };
    if (snap.altKey) c = T.invertColor(c);
    if (!pickAlpha()) c.a = 1;
    const hex = T.toHex(c);
    const oldSel = (h.state().selection || []).slice();
    if (snap.ctrlKey && dropTarget) {
      await InkEngine.call("select", dropTarget, 0);
    }
    if (snap.shiftKey) await InkEngine.call("setStroke", hex);
    else await InkEngine.call("setFill", hex);
    if (pickAlpha() && setAlpha()) await InkEngine.call("setOpacity", c.a);
    if (snap.ctrlKey && oldSel.length) await InkEngine.call("select", oldSel.join(","), 0);
    await h.syncFromEngine();
    const fillEl = document.getElementById(snap.shiftKey ? "stroke-color" : "fill-color");
    if (fillEl) fillEl.value = hex;
    h.setStatus("Picked " + hex + (pickAlpha() ? " alpha " + c.a.toFixed(3) : "") +
      (dragging || radius > 0 ? ", averaged with radius " + Math.round(radius * h.view.scale) : " under cursor"));
    stored = c;
  }

  function copyColor() {
    const c = canvasColor || stored;
    if (!c) return "";
    const hex = T.toHex(c);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(hex).catch(() => {});
    T.api().setStatus("Copied " + hex);
    return hex;
  }

  T.register("dropper", {
    hint: "Click to set fill, Shift+Click to set stroke; drag to average color in area; with Alt to pick inverse color; Ctrl+C to copy the color under cursor.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      centre = { x: p.x, y: p.y };
      radius = 0;
      dragging = true;
      T.api()._lastDoc = p;
    },
    pointerMove(p, snap) {
      T.api()._lastDoc = p;
      if (!dragging || !centre) {
        stored = pickPixel(p);
        canvasColor = stored;
        return;
      }
      const screen = T.dist(centre, p) * T.api().view.scale;
      radius = Math.min(screen, 400) / T.api().view.scale;
      stored = averageArea(centre, radius);
      canvasColor = stored;
      T.api().paint();
    },
    async pointerUp(p, snap) {
      if (snap.button !== 0) return;
      dragging = false;
      T.api()._lastDoc = p;
      let color;
      let dropTarget = null;
      if (snap.ctrlKey) {
        color = selectionColor(snap.shiftKey) || pickPixel(p);
        dropTarget = T.api().preciseHit(p.x, p.y);
      } else if (radius > 0) {
        color = averageArea(centre, radius);
      } else {
        color = pickPixel(p);
      }
      canvasColor = pickPixel(p);
      await applyColor(color, snap, dropTarget);
      radius = 0;
      T.api().paint();
    },
    keyDown(evt) {
      if (evt.ctrlKey && (evt.key === "c" || evt.key === "C")) {
        copyColor();
        return true;
      }
      if (evt.key === "Escape") {
        InkEngine.call("clearSelection").then(() => T.api().syncFromEngine());
        return true;
      }
      return false;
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
    copyColor,
  });
})();
