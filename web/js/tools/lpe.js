/* SPDX-License-Identifier: GPL-3.0-or-later
 * LPE / geometry tool. Matches Inkscape src/ui/tools/lpe-tool.cpp subtools:
 * line segment, circle by 3 points, circle with radius, parallel, perpendicular
 * bisector, angle bisector, mirror symmetry.
 */
(function () {
  const T = window.InkTools;
  let pts = [];

  function mode() {
    const el = document.querySelector('input[name="lpe-mode"]:checked');
    return (el && el.value) || "none";
  }

  function circle3(a, b, c) {
    const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(d) < 1e-9) return null;
    const ux = ((a.x * a.x + a.y * a.y) * (b.y - c.y) + (b.x * b.x + b.y * b.y) * (c.y - a.y) + (c.x * c.x + c.y * c.y) * (a.y - b.y)) / d;
    const uy = ((a.x * a.x + a.y * a.y) * (c.x - b.x) + (b.x * b.x + b.y * b.y) * (a.x - c.x) + (c.x * c.x + c.y * c.y) * (b.x - a.x)) / d;
    const r = Math.hypot(a.x - ux, a.y - uy);
    return { cx: ux, cy: uy, r };
  }

  async function addPath(d, lpe) {
    const id = await InkEngine.call("addPath", d);
    await InkEngine.call("setFill", "none");
    await InkEngine.call("setStroke", "#1b1b1b");
    if (lpe) await InkEngine.run("setAttr", "inkscape:path-effect", lpe);
    await T.api().syncFromEngine();
  }

  T.register("lpetool", {
    hint: "Choose a subtool from the toolbar.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const m = mode();
      if (m === "none") {
        const id = T.api().preciseHit(p.x, p.y);
        if (id) {
          InkEngine.call("select", id, 0).then(() => T.api().syncFromEngine());
          T.api().setStatus("Path selected for a live path effect.");
        }
        return;
      }
      pts.push({ x: p.x, y: p.y });
      T.api().paint();
    },
    async pointerUp() {
      const m = mode();
      if (m === "line" && pts.length >= 2) {
        await addPath("M " + pts[0].x + " " + pts[0].y + " L " + pts[1].x + " " + pts[1].y, "#lpe-line");
        pts = [];
      } else if (m === "circle3" && pts.length >= 3) {
        const c = circle3(pts[0], pts[1], pts[2]);
        if (c) await addPath("M " + (c.cx + c.r) + " " + c.cy + " A " + c.r + " " + c.r + " 0 1 0 " + (c.cx - c.r) + " " + c.cy + " A " + c.r + " " + c.r + " 0 1 0 " + (c.cx + c.r) + " " + c.cy, "#lpe-circle3");
        pts = [];
      } else if (m === "radius" && pts.length >= 2) {
        const r = T.dist(pts[0], pts[1]);
        await addPath("M " + (pts[0].x + r) + " " + pts[0].y + " A " + r + " " + r + " 0 1 0 " + (pts[0].x - r) + " " + pts[0].y + " A " + r + " " + r + " 0 1 0 " + (pts[0].x + r) + " " + pts[0].y, "#lpe-radius");
        pts = [];
      } else if (m === "parallel" && pts.length >= 3) {
        const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
        const ox = pts[2].x - pts[0].x, oy = pts[2].y - pts[0].y;
        await addPath("M " + pts[2].x + " " + pts[2].y + " L " + (pts[2].x + dx) + " " + (pts[2].y + dy), "#lpe-parallel");
        pts = [];
      } else if (m === "perp" && pts.length >= 2) {
        const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
        const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y;
        await addPath("M " + (mx - dy) + " " + (my + dx) + " L " + (mx + dy) + " " + (my - dx), "#lpe-perp");
        pts = [];
      } else if (m === "angle" && pts.length >= 3) {
        const a = pts[0], v = pts[1], b = pts[2];
        const a1 = Math.atan2(a.y - v.y, a.x - v.x);
        const a2 = Math.atan2(b.y - v.y, b.x - v.x);
        const mid = (a1 + a2) / 2;
        const len = Math.max(T.dist(a, v), T.dist(b, v));
        await addPath("M " + v.x + " " + v.y + " L " + (v.x + Math.cos(mid) * len) + " " + (v.y + Math.sin(mid) * len), "#lpe-angle");
        pts = [];
      } else if (m === "mirror" && pts.length >= 2) {
        const sel = T.api().selectedObjects()[0];
        if (sel && sel.d) {
          await InkEngine.run("duplicate");
          await InkEngine.run("flip", "horizontal");
        }
        pts = [];
      }
      T.api().paint();
    },
    keyDown(evt) {
      if (evt.key === "Escape") {
        pts = [];
        T.api().paint();
        return true;
      }
      return false;
    },
    drawOverlay() {
      if (!pts.length) return;
      const h = T.api();
      pts.forEach((p) => {
        h.overlay.appendChild(h.svgEl("circle", {
          cx: p.x, cy: p.y, r: 3.5 / h.view.scale, fill: "#f6c453", stroke: "#2b6cb0",
        }));
      });
    },
    circle3,
  });
})();
