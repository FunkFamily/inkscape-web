/* SPDX-License-Identifier: GPL-3.0-or-later
 * Measure tool. Matches Inkscape src/ui/tools/measure-tool.cpp:
 * drag measures length, angle from +X, dX, dY; default unit px, precision 2,
 * scale 100%; intersections with shapes are labelled; Ctrl snaps the angle;
 * Alt+C copies; Reverse, To guides, Convert to item, Phantom, and Mark dimension
 * follow the toolbar actions.
 */
(function () {
  const T = window.InkTools;
  let start = null;
  let end = null;
  let lastEnd = null;
  let hover = null;
  let dragging = false;
  let dragKnot = null;
  let explicitBase = null;
  let phantom = null;
  let intersections = [];

  function precision() { return Math.max(0, Math.min(10, T.num("measure-precision", 2))); }
  function unit() {
    const el = document.getElementById("measure-unit");
    return (el && el.value) || "px";
  }
  function scale() { return (T.num("measure-scale", 100) || 100) / 100; }
  function fontSize() { return Math.max(1, T.num("measure-fontsize", 10)); }
  function convert(px) {
    const u = unit();
    if (u === "mm") return px * 25.4 / 96;
    if (u === "cm") return px * 2.54 / 96;
    if (u === "in") return px / 96;
    if (u === "pt") return px * 72 / 96;
    if (u === "pc") return px * 6 / 96;
    return px;
  }
  function fmt(n) { return convert(n * scale()).toFixed(precision()) + unit(); }
  function angleDeg(a, b) {
    let deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    if (explicitBase) {
      deg -= Math.atan2(explicitBase.y - a.y, explicitBase.x - a.x) * 180 / Math.PI;
    }
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    if (!explicitBase && deg < 0) deg += 360;
    return deg;
  }

  function snapAngle(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const ang = Math.atan2(dy, dx);
    const step = Math.PI / 12;
    const snapped = Math.round(ang / step) * step;
    const len = Math.hypot(dx, dy);
    return { x: from.x + Math.cos(snapped) * len, y: from.y + Math.sin(snapped) * len };
  }

  function readout() {
    if (!start || !end) return { length: 0, dx: 0, dy: 0, angle: 0 };
    return {
      length: T.dist(start, end),
      dx: end.x - start.x,
      dy: end.y - start.y,
      angle: angleDeg(start, end),
    };
  }

  function updateReadout() {
    const el = document.getElementById("measure-readout");
    if (!el) return;
    if (!start || !end) {
      el.textContent = "—";
      return;
    }
    const r = readout();
    el.textContent = fmt(r.length) + "  " + r.angle.toFixed(precision()) + "°  Δx " + fmt(r.dx) + "  Δy " + fmt(r.dy);
  }

  function copyClipboard() {
    const r = readout();
    const lines = [
      "Length: " + fmt(r.length),
      "Δx: " + fmt(r.dx),
      "Δy: " + fmt(r.dy),
      "Angle: " + r.angle.toFixed(precision()) + "°",
    ];
    intersections.forEach((seg, i) => {
      lines.push("Segment " + (i + 1) + ": " + fmt(seg.length));
    });
    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {});
    T.api().setStatus("Copied measurement.");
    return text;
  }

  function pathSegments(d) {
    const tokens = String(d || "").match(/[MmLlHhVvCcQqZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const segs = [];
    let i = 0, cx = 0, cy = 0, sx = 0, sy = 0;
    while (i < tokens.length) {
      const t = tokens[i++];
      if (t === "M" || t === "m") {
        const x = Number(tokens[i++]), y = Number(tokens[i++]);
        cx = t === "m" ? cx + x : x;
        cy = t === "m" ? cy + y : y;
        sx = cx; sy = cy;
      } else if (t === "L" || t === "l") {
        const x = Number(tokens[i++]), y = Number(tokens[i++]);
        const nx = t === "l" ? cx + x : x;
        const ny = t === "l" ? cy + y : y;
        segs.push([{ x: cx, y: cy }, { x: nx, y: ny }]);
        cx = nx; cy = ny;
      } else if (t === "H" || t === "h") {
        const x = Number(tokens[i++]);
        const nx = t === "h" ? cx + x : x;
        segs.push([{ x: cx, y: cy }, { x: nx, y: cy }]);
        cx = nx;
      } else if (t === "V" || t === "v") {
        const y = Number(tokens[i++]);
        const ny = t === "v" ? cy + y : y;
        segs.push([{ x: cx, y: cy }, { x: cx, y: ny }]);
        cy = ny;
      } else if (t === "C" || t === "c") {
        const x1 = Number(tokens[i++]), y1 = Number(tokens[i++]);
        const x2 = Number(tokens[i++]), y2 = Number(tokens[i++]);
        const x = Number(tokens[i++]), y = Number(tokens[i++]);
        const p1 = t === "c" ? { x: cx + x1, y: cy + y1 } : { x: x1, y: y1 };
        const p2 = t === "c" ? { x: cx + x2, y: cy + y2 } : { x: x2, y: y2 };
        const p3 = t === "c" ? { x: cx + x, y: cy + y } : { x, y };
        let prev = { x: cx, y: cy };
        for (let s = 1; s <= 12; s++) {
          const u = s / 12, v = 1 - u;
          const pt = {
            x: v * v * v * cx + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u * u * u * p3.x,
            y: v * v * v * cy + 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u * u * u * p3.y,
          };
          segs.push([prev, pt]);
          prev = pt;
        }
        cx = p3.x; cy = p3.y;
      } else if (t === "Z" || t === "z") {
        segs.push([{ x: cx, y: cy }, { x: sx, y: sy }]);
        cx = sx; cy = sy;
      }
    }
    return segs;
  }

  function lineIntersect(a, b, c, d) {
    const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
    if (Math.abs(den) < 1e-9) return null;
    const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
    const u = -((a.x - b.x) * (a.y - c.y) - (a.y - b.y) * (a.x - c.x)) / den;
    if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
    return { t, p: { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) } };
  }

  function collectIntersections() {
    intersections = [];
    if (!start || !end) return;
    const h = T.api();
    const onlySel = T.checked("measure-only-selected", false);
    const sel = h.state().selection || [];
    const hits = [];
    h.scene.drawList.forEach((item) => {
      if (onlySel && !sel.includes(item.id)) return;
      pathSegments(item.obj.d).forEach((seg) => {
        const hit = lineIntersect(start, end, seg[0], seg[1]);
        if (hit) hits.push(hit);
      });
    });
    hits.sort((a, b) => a.t - b.t);
    const pts = [];
    hits.forEach((hit) => {
      if (!pts.length || T.dist(pts[pts.length - 1], hit.p) > 0.4) pts.push(hit.p);
    });
    if (!T.checked("measure-inbetween", true) && pts.length > 1) {
      pts.splice(1, pts.length - 2);
    }
    if (!T.checked("measure-ignore-ends", true)) {
      pts.unshift({ x: start.x, y: start.y });
      pts.push({ x: end.x, y: end.y });
    }
    for (let i = 1; i < pts.length; i++) {
      intersections.push({
        a: pts[i - 1],
        b: pts[i],
        length: T.dist(pts[i - 1], pts[i]),
      });
    }
  }

  function reverse() {
    if (!start || !end) return;
    const tmp = start;
    start = end;
    end = tmp;
    collectIntersections();
    updateReadout();
    T.api().paint();
  }

  async function toGuides() {
    if (!start || !end || T.dist(start, end) < 1e-6) return;
    const h = T.api();
    const nv = h.namedview();
    const ang = Math.atan2(end.y - start.y, end.x - start.x);
    const add = (x, y, ox, oy) => {
      nv.guides.push({ id: "guide" + Date.now() + Math.random().toString(16).slice(2), x, y, ox, oy, locked: false });
    };
    add(start.x, start.y, Math.cos(ang + Math.PI / 2), Math.sin(ang + Math.PI / 2));
    add(start.x, start.y, 0, 1);
    add(start.x, start.y, 1, 0);
    add(end.x, end.y, 0, 1);
    add(end.x, end.y, 1, 0);
    nv.showguides = true;
    await h.saveNamedview();
    h.setStatus("Guides created from measure.");
  }

  async function toItem() {
    if (!start || !end) return;
    const r = readout();
    const d = "M " + start.x + " " + start.y + " L " + end.x + " " + end.y;
    await InkEngine.call("addPath", d);
    await InkEngine.call("setFill", "none");
    await InkEngine.call("setStroke", "#000000");
    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;
    await InkEngine.call("addText", mx, my - 8, fmt(r.length));
    await T.api().syncFromEngine();
    T.api().setStatus("Converted measure to items.");
  }

  function toPhantom() {
    if (!start || !end) return;
    phantom = { start: { ...start }, end: { ...end }, readout: readout() };
    T.api().setStatus("Kept last measure on the canvas.");
    T.api().paint();
  }

  async function markDimension() {
    if (!start || !end) return;
    const offset = T.num("measure-offset", 5);
    const ang = Math.atan2(end.y - start.y, end.x - start.x);
    const nx = Math.cos(ang + Math.PI / 2) * offset;
    const ny = Math.sin(ang + Math.PI / 2) * offset;
    const a = { x: start.x + nx, y: start.y + ny };
    const b = { x: end.x + nx, y: end.y + ny };
    await InkEngine.call("addPath", "M " + a.x + " " + a.y + " L " + b.x + " " + b.y);
    await InkEngine.call("setFill", "none");
    await InkEngine.call("setStroke", "#000000");
    await InkEngine.call("addText", (a.x + b.x) / 2, (a.y + b.y) / 2 - 6, fmt(T.dist(start, end)));
    await T.api().syncFromEngine();
  }

  function bindToolbar() {
    const map = {
      "measure-reverse": reverse,
      "measure-guides": toGuides,
      "measure-item": toItem,
      "measure-phantom": toPhantom,
      "measure-dimension": markDimension,
    };
    Object.keys(map).forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el._bound) {
        el._bound = true;
        el.onclick = () => map[id]();
      }
    });
  }

  function hitKnot(p) {
    if (!start || !end) return null;
    const tol = 8 / T.api().view.scale;
    if (T.dist(p, start) <= tol) return "start";
    if (T.dist(p, end) <= tol) return "end";
    return null;
  }

  T.register("measure", {
    hint: "Drag to measure the dimensions of objects. Press Alt+C to copy the length to the clipboard.",
    activate() { bindToolbar(); updateReadout(); },
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const knot = hitKnot(p);
      if (knot) {
        dragKnot = knot;
        return;
      }
      start = { x: p.x, y: p.y };
      end = { x: p.x, y: p.y };
      lastEnd = null;
      dragging = true;
      explicitBase = null;
      collectIntersections();
      updateReadout();
      T.api().paint();
    },
    pointerMove(p, snap) {
      hover = p;
      if (dragKnot) {
        let pt = { x: p.x, y: p.y };
        if (snap.ctrlKey) pt = snapAngle(dragKnot === "start" ? end : start, pt);
        if (dragKnot === "start") start = pt;
        else end = pt;
        collectIntersections();
        updateReadout();
        T.api().paint();
        return;
      }
      if (!dragging) {
        const id = T.api().preciseHit(p.x, p.y);
        const item = id && T.api().scene.drawList.find((d) => d.id === id);
        const info = document.getElementById("measure-hover");
        if (info) {
          if (item) {
            const w = item.box.x1 - item.box.x0;
            const hh = item.box.y1 - item.box.y0;
            info.textContent = item.id + "  " + fmt(w) + " × " + fmt(hh);
          } else info.textContent = "";
        }
        return;
      }
      end = snap.ctrlKey ? snapAngle(start, { x: p.x, y: p.y }) : { x: p.x, y: p.y };
      lastEnd = p;
      collectIntersections();
      updateReadout();
      T.api().paint();
    },
    pointerUp(p, snap) {
      if (dragKnot) {
        dragKnot = null;
        collectIntersections();
        updateReadout();
        T.api().paint();
        return;
      }
      if (!dragging) return;
      dragging = false;
      if (lastEnd) end = snap && snap.ctrlKey ? snapAngle(start, { x: p.x, y: p.y }) : { x: p.x, y: p.y };
      collectIntersections();
      updateReadout();
      T.api().paint();
    },
    keyDown(evt) {
      if (evt.altKey && (evt.key === "c" || evt.key === "C")) {
        copyClipboard();
        return true;
      }
      if (evt.key === "Control" && end) {
        explicitBase = { x: end.x, y: end.y };
        return false;
      }
      if (evt.key === "Escape") {
        start = null;
        end = null;
        phantom = null;
        updateReadout();
        T.api().paint();
        return true;
      }
      return false;
    },
    drawOverlay() {
      const h = T.api();
      const drawOne = (a, b, faded) => {
        h.overlay.appendChild(h.svgEl("line", {
          x1: a.x, y1: a.y, x2: b.x, y2: b.y,
          stroke: faded ? "#888" : "#c0392b", "stroke-width": 1.2 / h.view.scale,
        }));
        h.overlay.appendChild(h.svgEl("circle", {
          cx: a.x, cy: a.y, r: 3.5 / h.view.scale, fill: "#fff", stroke: "#c0392b",
        }));
        h.overlay.appendChild(h.svgEl("circle", {
          cx: b.x, cy: b.y, r: 3.5 / h.view.scale, fill: "#fff", stroke: "#c0392b",
        }));
        const len = T.dist(a, b);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const label = h.svgEl("text", {
          x: mx, y: my - 8 / h.view.scale,
          fill: "#1b1b1b", "font-size": fontSize() / h.view.scale, "text-anchor": "middle",
        });
        label.textContent = fmt(len);
        h.overlay.appendChild(label);
        if (T.checked("measure-show-angle", true)) {
          const ang = h.svgEl("text", {
            x: a.x + 16 / h.view.scale, y: a.y - 10 / h.view.scale,
            fill: "#337f33", "font-size": (fontSize() - 1) / h.view.scale,
          });
          ang.textContent = angleDeg(a, b).toFixed(precision()) + "°";
          h.overlay.appendChild(ang);
          const r = 18 / h.view.scale;
          const a0 = 0;
          const a1 = Math.atan2(b.y - a.y, b.x - a.x);
          h.overlay.appendChild(h.svgEl("path", {
            d: "M " + (a.x + r) + " " + a.y + " A " + r + " " + r + " 0 " + (Math.abs(a1) > Math.PI ? 1 : 0) +
              " " + (a1 >= 0 ? 1 : 0) + " " + (a.x + Math.cos(a1) * r) + " " + (a.y + Math.sin(a1) * r),
            fill: "none", stroke: "#337f33", "stroke-width": 1 / h.view.scale,
          }));
        }
        if (T.checked("measure-show-deltas", false)) {
          h.overlay.appendChild(h.svgEl("line", {
            x1: a.x, y1: a.y, x2: b.x, y2: a.y,
            stroke: "#555", "stroke-width": 1 / h.view.scale, "stroke-dasharray": "3 2",
          }));
          h.overlay.appendChild(h.svgEl("line", {
            x1: b.x, y1: a.y, x2: b.x, y2: b.y,
            stroke: "#555", "stroke-width": 1 / h.view.scale, "stroke-dasharray": "3 2",
          }));
        }
      };
      if (phantom) drawOne(phantom.start, phantom.end, true);
      if (start && end) {
        drawOne(start, end, false);
        intersections.forEach((seg) => {
          const mx = (seg.a.x + seg.b.x) / 2;
          const my = (seg.a.y + seg.b.y) / 2;
          const label = h.svgEl("text", {
            x: mx, y: my + 12 / h.view.scale,
            fill: "#1a5276", "font-size": (fontSize() - 1) / h.view.scale, "text-anchor": "middle",
          });
          label.textContent = fmt(seg.length);
          h.overlay.appendChild(label);
        });
      }
    },
    readout,
    copyClipboard,
    reverse,
    toGuides,
    toItem,
    intersections() { return intersections; },
  });
})();
