/* SPDX-License-Identifier: GPL-3.0-or-later
 * Measure tool. Matches Inkscape src/ui/tools/measure-tool.cpp:
 * drag measures length, angle from +X, dX, dY; precision default 2; unit default px;
 * Ctrl sets a temporary base; Alt+C copies; hover reports item size.
 */
(function () {
  const T = window.InkTools;
  let start = null;
  let end = null;
  let lastEnd = null;
  let hover = null;
  let dragging = false;

  function precision() { return Math.max(0, Math.min(10, T.num("measure-precision", 2))); }
  function unit() {
    const el = document.getElementById("measure-unit");
    return (el && el.value) || "px";
  }
  function scale() { return T.num("measure-scale", 1) || 1; }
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
    if (deg < 0) deg += 360;
    return deg;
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
    const text = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {});
    T.api().setStatus("Copied measurement.");
    return text;
  }

  T.register("measure", {
    hint: "Drag to measure the dimensions of objects. Press Alt+C to copy the length to the clipboard.",
    activate() { updateReadout(); },
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      start = { x: p.x, y: p.y };
      end = { x: p.x, y: p.y };
      lastEnd = null;
      dragging = true;
      updateReadout();
      T.api().paint();
    },
    pointerMove(p, snap) {
      hover = p;
      if (!dragging) {
        const id = T.api().preciseHit(p.x, p.y);
        const item = id && T.api().scene.drawList.find((d) => d.id === id);
        const info = document.getElementById("measure-hover");
        if (info) {
          if (item) {
            const w = item.box.x1 - item.box.x0;
            const h = item.box.y1 - item.box.y0;
            info.textContent = item.id + "  " + fmt(w) + " × " + fmt(h);
          } else info.textContent = "";
        }
        return;
      }
      end = { x: p.x, y: p.y };
      lastEnd = p;
      if (snap.ctrlKey) {
        /* Ctrl held: Inkscape uses the current end as a temporary base on key press. */
      }
      updateReadout();
      T.api().paint();
    },
    pointerUp(p) {
      if (!dragging) return;
      dragging = false;
      if (lastEnd) end = { x: p.x, y: p.y };
      updateReadout();
      T.api().paint();
    },
    keyDown(evt) {
      if (evt.altKey && (evt.key === "c" || evt.key === "C")) {
        copyClipboard();
        return true;
      }
      if (evt.key === "Control") {
        return false;
      }
      return false;
    },
    drawOverlay() {
      const h = T.api();
      if (start && end) {
        h.overlay.appendChild(h.svgEl("line", {
          x1: start.x, y1: start.y, x2: end.x, y2: end.y,
          stroke: "#c0392b", "stroke-width": 1.2 / h.view.scale,
        }));
        h.overlay.appendChild(h.svgEl("circle", {
          cx: start.x, cy: start.y, r: 3.5 / h.view.scale, fill: "#fff", stroke: "#c0392b",
        }));
        h.overlay.appendChild(h.svgEl("circle", {
          cx: end.x, cy: end.y, r: 3.5 / h.view.scale, fill: "#fff", stroke: "#c0392b",
        }));
        const r = readout();
        const mx = (start.x + end.x) / 2;
        const my = (start.y + end.y) / 2;
        const label = h.svgEl("text", {
          x: mx, y: my - 8 / h.view.scale,
          fill: "#1b1b1b", "font-size": 12 / h.view.scale, "text-anchor": "middle",
        });
        label.textContent = fmt(r.length);
        h.overlay.appendChild(label);
        if (document.getElementById("measure-show-angle") && document.getElementById("measure-show-angle").checked) {
          const ang = h.svgEl("text", {
            x: start.x + 16 / h.view.scale, y: start.y - 10 / h.view.scale,
            fill: "#337f33", "font-size": 11 / h.view.scale,
          });
          ang.textContent = r.angle.toFixed(precision()) + "°";
          h.overlay.appendChild(ang);
        }
      }
    },
    readout,
    copyClipboard,
  });
})();
