/* SPDX-License-Identifier: GPL-3.0-or-later
 * Paint bucket. Matches Inkscape src/ui/tools/flood-tool.cpp:
 * click fills a bounded area by bitmap flood fill and tracing; Ctrl+click
 * applies the current style to the clicked item; threshold default 1.
 */
(function () {
  const T = window.InkTools;

  function threshold() { return Math.max(0, Math.min(100, T.num("bucket-threshold", 1))); }

  function renderPage() {
    const h = T.api();
    const w = Math.max(1, Math.round(h.scene.width));
    const hgt = Math.max(1, Math.round(h.scene.height));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = hgt;
    const ctx = c.getContext("2d");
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
          ctx.strokeStyle = obj.stroke;
          ctx.lineWidth = obj.strokeWidth || 1;
          ctx.stroke(path);
        }
      }
      ctx.restore();
    });
    return { canvas: c, ctx, w, h: hgt };
  }

  function closeColor(a, b, tol) {
    return Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
  }

  function flood(img, x, y, tol) {
    const { w, h } = img;
    const data = img.ctx.getImageData(0, 0, w, h);
    const px = data.data;
    const i0 = (y * w + x) * 4;
    const orig = [px[i0], px[i0 + 1], px[i0 + 2], px[i0 + 3]];
    const seen = new Uint8Array(w * h);
    const stack = [x, y];
    const mask = new Uint8Array(w * h);
    let minx = x, maxx = x, miny = y, maxy = y, count = 0;
    while (stack.length) {
      const cy = stack.pop();
      const cx = stack.pop();
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      const idx = cy * w + cx;
      if (seen[idx]) continue;
      seen[idx] = 1;
      const i = idx * 4;
      if (!closeColor([px[i], px[i + 1], px[i + 2]], orig, tol)) continue;
      mask[idx] = 1;
      count++;
      if (cx < minx) minx = cx;
      if (cx > maxx) maxx = cx;
      if (cy < miny) miny = cy;
      if (cy > maxy) maxy = cy;
      stack.push(cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1);
    }
    return { mask, minx, maxx, miny, maxy, count, w, h };
  }

  function traceMask(fill) {
    const { mask, minx, maxx, miny, maxy, w } = fill;
    const edges = [];
    function on(x, y) {
      if (x < 0 || y < 0 || x >= fill.w || y >= fill.h) return 0;
      return mask[y * w + x];
    }
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        if (!on(x, y)) continue;
        if (!on(x, y - 1)) edges.push([x, y, x + 1, y]);
        if (!on(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
        if (!on(x, y + 1)) edges.push([x + 1, y + 1, x, y + 1]);
        if (!on(x - 1, y)) edges.push([x, y + 1, x, y]);
      }
    }
    if (!edges.length) return "";
    const key = (x, y) => x + "," + y;
    const next = new Map();
    edges.forEach((e) => {
      const k = key(e[0], e[1]);
      if (!next.has(k)) next.set(k, []);
      next.get(k).push([e[2], e[3]]);
    });
    const start = edges[0];
    let cx = start[0], cy = start[1];
    let d = "M " + cx + " " + cy;
    const used = new Set();
    for (let n = 0; n < edges.length + 2; n++) {
      const opts = next.get(key(cx, cy)) || [];
      let found = null;
      for (const p of opts) {
        const uk = key(cx, cy) + ">" + key(p[0], p[1]);
        if (!used.has(uk)) { found = p; used.add(uk); break; }
      }
      if (!found) break;
      cx = found[0]; cy = found[1];
      d += " L " + cx + " " + cy;
      if (cx === start[0] && cy === start[1]) break;
    }
    d += " Z";
    return d;
  }

  T.register("paintbucket", {
    hint: "Click to paint a bounded area, Shift+Click to union the new fill with the current selection, Ctrl+Click to change the clicked object's fill and stroke.",
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const h = T.api();
      if (snap.ctrlKey) {
        const id = h.preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.call("setFill", T.fillColor());
          await InkEngine.call("setStroke", T.strokeColor());
          await h.syncFromEngine();
        }
        return;
      }
      const img = renderPage();
      const x = Math.max(0, Math.min(img.w - 1, Math.round(p.x)));
      const y = Math.max(0, Math.min(img.h - 1, Math.round(p.y)));
      const tol = Math.round(255 * threshold() / 100);
      const filled = flood(img, x, y, tol);
      if (filled.count < 2) {
        h.setStatus("Nothing to fill.");
        return;
      }
      if (filled.count > img.w * img.h * 0.98) {
        h.setStatus("Fill reached the page edge.");
      }
      const d = traceMask(filled);
      if (!d) return;
      await InkEngine.run("addFilledPath", d, T.fillColor());
      await InkEngine.call("setStroke", "none");
      await h.syncFromEngine();
      h.setStatus("Filled area.");
    },
    flood,
    renderPage,
  });
})();
