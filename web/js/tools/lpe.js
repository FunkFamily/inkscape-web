/* SPDX-License-Identifier: GPL-3.0-or-later
 * LPE / geometry tool. Matches Inkscape src/ui/tools/lpe-tool.cpp and the
 * geometry effects: line segment defaults to an open line clipped to the
 * page box, and construction handles stay live so dragging a handle changes
 * the drawing.
 */
(function () {
  const T = window.InkTools;
  let pts = [];
  let live = null;
  let dragHandle = null;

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

  function clipLine(a, b) {
    const w = T.api().scene.width;
    const h = T.api().scene.height;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (!dx && !dy) return [a, b];
    const hits = [];
    const tryEdge = (t) => {
      const p = { x: a.x + dx * t, y: a.y + dy * t };
      if (p.x >= -0.5 && p.x <= w + 0.5 && p.y >= -0.5 && p.y <= h + 0.5) hits.push({ t, p });
    };
    if (dx) { tryEdge((0 - a.x) / dx); tryEdge((w - a.x) / dx); }
    if (dy) { tryEdge((0 - a.y) / dy); tryEdge((h - a.y) / dy); }
    hits.sort((p, q) => p.t - q.t);
    if (hits.length < 2) return [a, b];
    return [hits[0].p, hits[hits.length - 1].p];
  }

  function pathFor(kind, points) {
    if (kind === "line" && points.length >= 2) {
      const ends = clipLine(points[0], points[1]);
      return "M " + ends[0].x + " " + ends[0].y + " L " + ends[1].x + " " + ends[1].y;
    }
    if (kind === "circle3" && points.length >= 3) {
      const c = circle3(points[0], points[1], points[2]);
      if (!c) return "";
      return "M " + (c.cx + c.r) + " " + c.cy + " A " + c.r + " " + c.r + " 0 1 0 " + (c.cx - c.r) + " " + c.cy + " A " + c.r + " " + c.r + " 0 1 0 " + (c.cx + c.r) + " " + c.cy;
    }
    if (kind === "radius" && points.length >= 2) {
      const r = T.dist(points[0], points[1]);
      return "M " + (points[0].x + r) + " " + points[0].y + " A " + r + " " + r + " 0 1 0 " + (points[0].x - r) + " " + points[0].y + " A " + r + " " + r + " 0 1 0 " + (points[0].x + r) + " " + points[0].y;
    }
    if (kind === "parallel" && points.length >= 3) {
      const dx = points[1].x - points[0].x, dy = points[1].y - points[0].y;
      return "M " + points[2].x + " " + points[2].y + " L " + (points[2].x + dx) + " " + (points[2].y + dy);
    }
    if (kind === "perp" && points.length >= 2) {
      const mx = (points[0].x + points[1].x) / 2, my = (points[0].y + points[1].y) / 2;
      const dx = points[1].x - points[0].x, dy = points[1].y - points[0].y;
      return "M " + (mx - dy) + " " + (my + dx) + " L " + (mx + dy) + " " + (my - dx);
    }
    if (kind === "angle" && points.length >= 3) {
      const a = points[0], v = points[1], b = points[2];
      const a1 = Math.atan2(a.y - v.y, a.x - v.x);
      const a2 = Math.atan2(b.y - v.y, b.x - v.x);
      const mid = (a1 + a2) / 2;
      const len = Math.max(T.dist(a, v), T.dist(b, v));
      return "M " + v.x + " " + v.y + " L " + (v.x + Math.cos(mid) * len) + " " + (v.y + Math.sin(mid) * len);
    }
    return "";
  }

  function originalPath(points) {
    if (points.length < 2) return "";
    return "M " + points[0].x + " " + points[0].y + " L " + points[1].x + " " + points[1].y;
  }

  async function addPath(d, lpe, kind, points) {
    const id = await InkEngine.call("addPath", d);
    await InkEngine.call("setFill", "none");
    await InkEngine.call("setStroke", "#1b1b1b");
    if (lpe) await InkEngine.run("setAttr", "inkscape:path-effect", lpe);
    await InkEngine.run("setAttr", "data-lpe-kind", kind);
    await InkEngine.run("setAttr", "data-lpe-points", points.map((p) => p.x + "," + p.y).join(" "));
    await InkEngine.run("setAttr", "inkscape:original-d", originalPath(points));
    await T.api().syncFromEngine();
    live = { id, kind, points: points.map((p) => ({ ...p })) };
    return id;
  }

  async function rewriteLive() {
    if (!live) return;
    const d = pathFor(live.kind, live.points);
    if (!d) return;
    await InkEngine.call("select", live.id, 0);
    await InkEngine.run("setAttr", "inkscape:original-d", originalPath(live.points));
    await InkEngine.run("setAttr", "data-lpe-points", live.points.map((p) => p.x + "," + p.y).join(" "));
    await InkEngine.run("setPath", d);
    await T.api().syncFromEngine();
  }

  function hitHandle(p) {
    if (!live) return -1;
    const tol = 8 / T.api().view.scale;
    for (let i = 0; i < live.points.length; i++) {
      if (T.dist(p, live.points[i]) <= tol) return i;
    }
    return -1;
  }

  T.register("lpetool", {
    hint: "Choose a subtool from the toolbar.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const handle = hitHandle(p);
      if (handle >= 0) {
        dragHandle = handle;
        return;
      }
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
    pointerMove(p) {
      if (dragHandle == null || !live) return;
      live.points[dragHandle] = { x: p.x, y: p.y };
      T.api().paint();
    },
    async pointerUp() {
      if (dragHandle != null) {
        dragHandle = null;
        await rewriteLive();
        return;
      }
      const m = mode();
      if (m === "line" && pts.length >= 2) {
        await addPath(pathFor("line", pts), "#lpe-line", "line", pts.slice(0, 2));
        pts = [];
      } else if (m === "circle3" && pts.length >= 3) {
        await addPath(pathFor("circle3", pts), "#lpe-circle3", "circle3", pts.slice(0, 3));
        pts = [];
      } else if (m === "radius" && pts.length >= 2) {
        await addPath(pathFor("radius", pts), "#lpe-radius", "radius", pts.slice(0, 2));
        pts = [];
      } else if (m === "parallel" && pts.length >= 3) {
        await addPath(pathFor("parallel", pts), "#lpe-parallel", "parallel", pts.slice(0, 3));
        pts = [];
      } else if (m === "perp" && pts.length >= 2) {
        await addPath(pathFor("perp", pts), "#lpe-perp", "perp", pts.slice(0, 2));
        pts = [];
      } else if (m === "angle" && pts.length >= 3) {
        await addPath(pathFor("angle", pts), "#lpe-angle", "angle", pts.slice(0, 3));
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
      const h = T.api();
      const marks = live ? live.points : pts;
      marks.forEach((p) => {
        h.overlay.appendChild(h.svgEl("circle", {
          cx: p.x, cy: p.y, r: 4.5 / h.view.scale, fill: "#f6c453", stroke: "#2b6cb0",
        }));
      });
    },
    circle3,
    live() { return live; },
  });
})();
