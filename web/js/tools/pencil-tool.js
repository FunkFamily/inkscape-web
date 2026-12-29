/* SPDX-License-Identifier: GPL-2.0-or-later
 * Pencil tool modeled on Inkscape src/ui/tools/pencil-tool.cpp
 * (commit 4c39eccb3adaa568a8b535c4a522058c57405a65).
 */
(function (global) {
  function fmt(n) {
    return String(Math.round(n * 1e6) / 1e6);
  }

  function polylinePath(points) {
    if (points.length < 2) return "";
    let d = "M " + fmt(points[0].x) + " " + fmt(points[0].y);
    for (let i = 1; i < points.length; i++) d += " L " + fmt(points[i].x) + " " + fmt(points[i].y);
    return d;
  }

  function paraxialize(points) {
    if (!points.length) return [];
    const out = [{ x: points[0].x, y: points[0].y }];
    for (let i = 1; i < points.length; i++) {
      const prev = out[out.length - 1];
      const p = points[i];
      if (Math.abs(p.x - prev.x) >= Math.abs(p.y - prev.y)) out.push({ x: p.x, y: prev.y });
      else out.push({ x: prev.x, y: p.y });
    }
    return out;
  }

  function toleranceSq(tol, zoom) {
    // Inkscape: 0.02 * sqr(w2d.descrim() * tol) * exp(0.2 * tol - 2)
    // w2d.descrim is 1/zoom. Pencil interpolate uses tolerance * 0.4.
    const t = tol * 0.4;
    const descrim = 1 / Math.max(zoom || 1, 0.01);
    return 0.02 * Math.pow(descrim * t, 2) * Math.exp(0.2 * t - 2);
  }

  function fitPath(points, tol, zoom, mode) {
    if (!points || points.length < 2) return "";
    if (mode === 3) return polylinePath(points);
    if (mode === 4) return polylinePath(paraxialize(points));
    const error = toleranceSq(tol, zoom);
    const fit = global.InkBezierFit.bezierFitCubicR(points, error, 4 * points.length);
    if (fit.n <= 0) return polylinePath(points);
    if (mode === 2) {
      let d = "M " + fmt(fit.pts[0].x) + " " + fmt(fit.pts[0].y);
      for (let c = 0; c < fit.n; c++) {
        const a = fit.pts[4 * c];
        const b = fit.pts[4 * c + 3];
        const p1 = { x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 };
        const p2 = { x: b.x + (a.x - b.x) / 3, y: b.y + (a.y - b.y) / 3 };
        d += " C " + fmt(p1.x) + " " + fmt(p1.y) + " " + fmt(p2.x) + " " + fmt(p2.y) + " " + fmt(b.x) + " " + fmt(b.y);
      }
      return d;
    }
    return global.InkBezierFit.pathFromFit(fit);
  }

  function create() {
    const state = {
      mode: 0,
      tolerance: 15,
      points: [],
      drawing: false,
      sketch: false,
      sketches: [],
    };
    return {
      state,
      setMode(mode) { state.mode = Number(mode) || 0; },
      setTolerance(tol) { state.tolerance = Math.max(0, Math.min(100, Number(tol) || 0)); },
      reset() {
        state.points = [];
        state.drawing = false;
      },
      pointerDown(p) {
        state.drawing = true;
        state.points = [{ x: p.x, y: p.y }];
      },
      pointerMove(p) {
        if (!state.drawing) return;
        const last = state.points[state.points.length - 1];
        if (!last || last.x !== p.x || last.y !== p.y) state.points.push({ x: p.x, y: p.y });
      },
      previewD(zoom) {
        return fitPath(state.points, state.tolerance, zoom, state.mode);
      },
      finish(zoom, sketchHeld) {
        const pts = state.points.slice();
        this.reset();
        if (pts.length < 2) return "";
        if (sketchHeld) {
          state.sketches.push(pts);
          const avg = averageSketches(state.sketches);
          return fitPath(avg, state.tolerance, zoom, state.mode);
        }
        state.sketches = [];
        return fitPath(pts, state.tolerance, zoom, state.mode);
      },
      finishSketch(zoom) {
        if (!state.sketches.length) return "";
        const avg = averageSketches(state.sketches);
        state.sketches = [];
        return fitPath(avg, state.tolerance, zoom, state.mode);
      },
      cancel() {
        this.reset();
        state.sketches = [];
      },
    };
  }

  function averageSketches(sketches) {
    if (sketches.length === 1) return sketches[0];
    const n = Math.max.apply(null, sketches.map((s) => s.length));
    const out = [];
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, c = 0;
      sketches.forEach((s) => {
        const t = s.length === 1 ? 0 : i / (n - 1);
        const idx = Math.min(s.length - 1, Math.round(t * (s.length - 1)));
        x += s[idx].x;
        y += s[idx].y;
        c++;
      });
      out.push({ x: x / c, y: y / c });
    }
    return out;
  }

  global.InkPencilTool = { create, fitPath, toleranceSq };
})(window);
