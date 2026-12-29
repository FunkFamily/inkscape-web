/* SPDX-License-Identifier: GPL-3.0-or-later
 * Paint bucket. Matches Inkscape src/ui/tools/flood-tool.cpp:
 * click flood-fills a bounded area of the rendered page and traces the result;
 * Fill by channels, threshold, grow/shrink, and close-gaps follow the toolbar;
 * Ctrl+click applies the current fill and stroke to the clicked item;
 * Shift+click unions the new fill with the current selection.
 */
(function () {
  const T = window.InkTools;

  function threshold() { return Math.max(0, Math.min(100, T.num("bucket-threshold", 1))); }
  function offset() { return T.num("bucket-offset", 0); }
  function channel() {
    const el = document.getElementById("bucket-channel");
    return (el && el.value) || "rgb";
  }
  function autogap() {
    const el = document.getElementById("bucket-gap");
    return el ? Number(el.value) || 0 : 0;
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return { h: h / 6, s, l };
  }

  function channelMatch(px, i, orig, method, tol) {
    const r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3];
    if (method === "alpha") return Math.abs(a - orig.a) <= tol;
    if (method === "r") return Math.abs(r - orig.r) <= tol;
    if (method === "g") return Math.abs(g - orig.g) <= tol;
    if (method === "b") return Math.abs(b - orig.b) <= tol;
    if (method === "h" || method === "s" || method === "l") {
      const A = rgbToHsl(r, g, b);
      const B = rgbToHsl(orig.r, orig.g, orig.b);
      const key = method;
      return Math.abs(A[key] - B[key]) * 100 <= threshold();
    }
    const diff = (Math.abs(r - orig.r) + Math.abs(g - orig.g) + Math.abs(b - orig.b)) / 3;
    return diff <= (tol * 3) / 4;
  }

  function flood(img, x, y, tol) {
    const { w, h } = img;
    const data = img.ctx.getImageData(0, 0, w, h);
    const px = data.data;
    const i0 = (y * w + x) * 4;
    const orig = { r: px[i0], g: px[i0 + 1], b: px[i0 + 2], a: px[i0 + 3] };
    const method = channel();
    const seen = new Uint8Array(w * h);
    const stack = [x, y];
    const mask = new Uint8Array(w * h);
    let minx = x, maxx = x, miny = y, maxy = y, count = 0;
    const gap = autogap();
    while (stack.length) {
      const cy = stack.pop();
      const cx = stack.pop();
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      const idx = cy * w + cx;
      if (seen[idx]) continue;
      seen[idx] = 1;
      const i = idx * 4;
      let ok = channelMatch(px, i, orig, method, tol);
      if (!ok && gap > 0) {
        let near = false;
        for (let yy = cy - gap; yy <= cy + gap && !near; yy++) {
          for (let xx = cx - gap; xx <= cx + gap; xx++) {
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            if (channelMatch(px, (yy * w + xx) * 4, orig, method, tol)) { near = true; break; }
          }
        }
        ok = near;
      }
      if (!ok) continue;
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

  function morph(fill, delta) {
    if (!delta) return fill;
    const { mask, w, h } = fill;
    const next = new Uint8Array(w * h);
    const rad = Math.abs(Math.round(delta));
    const grow = delta > 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let hit = grow ? 0 : 1;
        for (let yy = y - rad; yy <= y + rad; yy++) {
          for (let xx = x - rad; xx <= x + rad; xx++) {
            const inside = xx >= 0 && yy >= 0 && xx < w && yy < h && mask[yy * w + xx];
            if (grow && inside) { hit = 1; yy = y + rad + 1; break; }
            if (!grow && !inside) { hit = 0; yy = y + rad + 1; break; }
          }
        }
        next[y * w + x] = hit;
      }
    }
    let minx = w, maxx = 0, miny = h, maxy = 0, count = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!next[y * w + x]) continue;
        count++;
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
    }
    return { mask: next, minx, maxx, miny, maxy, count, w, h };
  }

  function on(fill, x, y) {
    if (x < 0 || y < 0 || x >= fill.w || y >= fill.h) return 0;
    return fill.mask[y * fill.w + x];
  }

  function traceMask(fill) {
    const { minx, maxx, miny, maxy } = fill;
    const edges = [];
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        if (!on(fill, x, y)) continue;
        if (!on(fill, x, y - 1)) edges.push([x, y, x + 1, y]);
        if (!on(fill, x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
        if (!on(fill, x, y + 1)) edges.push([x + 1, y + 1, x, y + 1]);
        if (!on(fill, x - 1, y)) edges.push([x, y + 1, x, y]);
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
    const used = new Set();
    let d = "";
    edges.forEach((start) => {
      const first = key(start[0], start[1]) + ">" + key(start[2], start[3]);
      if (used.has(first)) return;
      let cx = start[0], cy = start[1];
      d += (d ? " " : "") + "M " + cx + " " + cy;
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
    });
    return d;
  }

  function douglasPeucker(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length);
    keep[0] = 1;
    keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [start, end] = stack.pop();
      let maxD = 0, idx = start;
      const a = pts[start], b = pts[end];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      for (let i = start + 1; i < end; i++) {
        const d = Math.abs((pts[i].x - a.x) * dy - (pts[i].y - a.y) * dx) / len;
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > eps) {
        keep[idx] = 1;
        stack.push([start, idx], [idx, end]);
      }
    }
    return pts.filter((_, i) => keep[i]);
  }

  function simplifyPath(d) {
    const re = /[ML]\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g;
    const parts = d.split("Z");
    return parts.map((part) => {
      const pts = [];
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(part))) pts.push({ x: Number(m[1]), y: Number(m[2]) });
      if (pts.length < 3) return "";
      const closed = pts[0].x === pts[pts.length - 1].x && pts[0].y === pts[pts.length - 1].y;
      const ring = closed ? pts.slice(0, -1) : pts.slice();
      if (ring.length < 3) return "";
      let far = 1, farD = -1;
      for (let i = 1; i < ring.length; i++) {
        const d = Math.hypot(ring[i].x - ring[0].x, ring[i].y - ring[0].y);
        if (d > farD) { farD = d; far = i; }
      }
      const left = douglasPeucker(ring.slice(0, far + 1), 1.15);
      const right = douglasPeucker(ring.slice(far).concat([ring[0]]), 1.15);
      const simple = left.slice(0, -1).concat(right);
      if (simple.length < 4) return "";
      return "M " + simple.map((p) => p.x + " " + p.y).join(" L ") + " Z";
    }).filter(Boolean).join(" ");
  }

  async function fillAt(p, snap) {
    const h = T.api();
    const img = T.renderPage();
    const x = Math.max(0, Math.min(img.w - 1, Math.round(p.x)));
    const y = Math.max(0, Math.min(img.h - 1, Math.round(p.y)));
    const method = channel();
    const tol = (method === "h" || method === "s" || method === "l")
      ? threshold()
      : Math.round(255 * threshold() / 100);
    let filled = flood(img, x, y, tol);
    if (filled.count < 2) {
      h.setStatus("Nothing to fill.");
      return;
    }
    if (filled.count > img.w * img.h * 0.98) {
      h.setStatus("Fill reached the page edge.");
    }
    filled = morph(filled, offset());
    let d = "";
    try {
      d = await InkPotrace.traceMask(filled.mask, filled.w, filled.h, filled);
    } catch (err) {
      d = "";
    }
    if (!d) d = simplifyPath(traceMask(filled));
    if (!d) return;
    const oldSel = (h.state().selection || []).slice();
    const id = await InkEngine.run("addFilledPath", d, T.fillColor());
    await InkEngine.call("setStroke", "none");
    await InkEngine.run("setAttr", "fill-rule", "evenodd");
    if (snap && snap.shiftKey && oldSel.length) {
      await InkEngine.call("select", oldSel.concat([id]).join(","), 0);
      await InkEngine.call("booleanOp", "union");
    }
    await h.syncFromEngine();
    h.setStatus("Filled area.");
  }

  T.register("paintbucket", {
    hint: "Click to paint a bounded area, Shift+Click to union the new fill with the current selection, Ctrl+Click to change the clicked object's fill and stroke.",
    activate() {
      const reset = document.getElementById("bucket-reset");
      if (reset && !reset._bound) {
        reset._bound = true;
        reset.onclick = () => T.tools.paintbucket.resetDefaults();
      }
    },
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
      await fillAt(p, snap);
    },
    async pointerMove(p, snap, drag) {
      if (!drag || !snap.altKey) return;
      if (!T.movedPastTolerance(drag.startClient, snap)) return;
      await fillAt(p, snap);
    },
    flood,
    renderPage() { return T.renderPage(); },
    resetDefaults() {
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set("bucket-threshold", 1);
      set("bucket-offset", 0);
      set("bucket-channel", "rgb");
      set("bucket-gap", 0);
    },
  });
})();
