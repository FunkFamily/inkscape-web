/* SPDX-License-Identifier: GPL-3.0-or-later
 * Connector tool. Matches Inkscape src/ui/tools/connector-tool.cpp:
 * drag between shapes creates a path with inkscape:connector-type orthogonal or polyline,
 * connection-start / connection-end, and optional curvature. Orthogonal routes with elbows.
 */
(function () {
  const T = window.InkTools;
  let start = null;
  let current = null;
  let fromId = null;
  let rerouting = false;
  let lastEnds = "";

  function orthogonal() { return T.checked("connector-ortho", true); }
  function curvature() { return T.num("connector-curvature", 0); }

  const avoided = new Set();
  const spacing = 8;

  function itemOf(id) {
    return T.api().scene.drawList.find((d) => d.id === id) || null;
  }

  function bboxCenter(id) {
    const item = itemOf(id);
    if (!item) return null;
    return { x: (item.box.x0 + item.box.x1) / 2, y: (item.box.y0 + item.box.y1) / 2, box: item.box };
  }

  function edgePoint(box, toward) {
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    const dx = toward.x - cx;
    const dy = toward.y - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const hw = Math.max(0.5, (box.x1 - box.x0) / 2);
    const hh = Math.max(0.5, (box.y1 - box.y0) / 2);
    const sx = dx ? hw / Math.abs(dx) : Infinity;
    const sy = dy ? hh / Math.abs(dy) : Infinity;
    const s = Math.min(sx, sy);
    return { x: cx + dx * s, y: cy + dy * s };
  }

  function hitsBox(a, b, box) {
    const minx = Math.min(a.x, b.x), maxx = Math.max(a.x, b.x);
    const miny = Math.min(a.y, b.y), maxy = Math.max(a.y, b.y);
    return !(maxx < box.x0 || minx > box.x1 || maxy < box.y0 || miny > box.y1);
  }

  function obstacles(skip) {
    return T.api().scene.drawList.filter((item) => {
      if (skip.includes(item.id)) return false;
      return avoided.has(item.id);
    }).map((item) => ({
      x0: item.box.x0 - spacing, y0: item.box.y0 - spacing,
      x1: item.box.x1 + spacing, y1: item.box.y1 + spacing,
    }));
  }

  function routePoints(a, b, ortho, skip) {
    const blocks = obstacles(skip || []);
    if (!ortho) {
      const hit = blocks.find((box) => hitsBox(a, b, box));
      if (!hit) return [a, b];
      const up = { x: (hit.x0 + hit.x1) / 2, y: hit.y0 };
      return [a, up, b];
    }
    const midX = (a.x + b.x) / 2;
    const elbow = [{ x: midX, y: a.y }, { x: midX, y: b.y }];
    const blocked = blocks.some((box) => hitsBox(a, elbow[0], box) || hitsBox(elbow[0], elbow[1], box) || hitsBox(elbow[1], b, box));
    if (!blocked) return [a, elbow[0], elbow[1], b];
    const hit = blocks.find((box) => hitsBox(a, elbow[0], box) || hitsBox(elbow[0], elbow[1], box) || hitsBox(elbow[1], b, box));
    const above = hit.y0;
    const below = hit.y1;
    const y = Math.abs(a.y - above) + Math.abs(b.y - above) < Math.abs(a.y - below) + Math.abs(b.y - below) ? above : below;
    return [a, { x: a.x, y }, { x: b.x, y }, b];
  }

  function pathFrom(points, curve) {
    if (points.length < 2) return "";
    let d = "M " + points[0].x + " " + points[0].y;
    if (!curve || points.length < 3) {
      for (let i = 1; i < points.length; i++) d += " L " + points[i].x + " " + points[i].y;
      return d;
    }
    for (let i = 1; i < points.length - 1; i++) {
      const prev = points[i - 1], cur = points[i], next = points[i + 1];
      const r = Math.min(curve, T.dist(prev, cur) / 2, T.dist(cur, next) / 2);
      const inLen = T.dist(prev, cur) || 1;
      const outLen = T.dist(cur, next) || 1;
      const p1 = { x: cur.x - (cur.x - prev.x) / inLen * r, y: cur.y - (cur.y - prev.y) / inLen * r };
      const p2 = { x: cur.x + (next.x - cur.x) / outLen * r, y: cur.y + (next.y - cur.y) / outLen * r };
      d += " L " + p1.x + " " + p1.y + " Q " + cur.x + " " + cur.y + " " + p2.x + " " + p2.y;
    }
    const last = points[points.length - 1];
    d += " L " + last.x + " " + last.y;
    return d;
  }

  function route(a, b, ortho, skip) {
    return pathFrom(routePoints(a, b, ortho, skip), curvature());
  }

  T.register("connector", {
    hint: "Click and drag between shapes to create a connector.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      fromId = T.api().preciseHit(p.x, p.y) || T.api().scene.hit(p.x, p.y);
      const c = fromId && bboxCenter(fromId);
      start = c ? edgePoint(c.box, p) : { x: p.x, y: p.y };
      this._startPt = { x: p.x, y: p.y };
      current = { x: p.x, y: p.y };
    },
    pointerMove(p) {
      if (!start) return;
      current = { x: p.x, y: p.y };
      T.api().paint();
    },
    async pointerUp(p) {
      if (!start) return;
      const h = T.api();
      if (!fromId && this._startPt) fromId = h.preciseHit(this._startPt.x, this._startPt.y) || h.scene.hit(this._startPt.x, this._startPt.y);
      const toId = h.preciseHit(p.x, p.y) || h.scene.hit(p.x, p.y);
      const startC = fromId && bboxCenter(fromId);
      const endC = toId && toId !== fromId ? bboxCenter(toId) : null;
      const startPt = startC && endC ? edgePoint(startC.box, endC) : start;
      const end = endC ? edgePoint(endC.box, startC || startPt) : { x: p.x, y: p.y };
      const d = route(startPt, end, orthogonal(), [fromId, toId].filter(Boolean));
      const id = await InkEngine.call("addPath", d);
      await InkEngine.call("setFill", "none");
      await InkEngine.call("setStroke", "#1b1b1b");
      await InkEngine.run("setAttr", "inkscape:connector-type", orthogonal() ? "orthogonal" : "polyline");
      await InkEngine.run("setAttr", "inkscape:connector-curvature", String(curvature()));
      if (fromId) await InkEngine.run("setAttr", "inkscape:connection-start", "#" + fromId);
      if (toId && toId !== fromId) await InkEngine.run("setAttr", "inkscape:connection-end", "#" + toId);
      start = null;
      current = null;
      fromId = null;
      await h.syncFromEngine();
      h.setStatus("Connector created.");
      return id;
    },
    async avoidSelected() {
      const ids = T.api().state().selection || [];
      for (const id of ids) {
        await InkEngine.call("select", id, 0);
        await InkEngine.run("setAttr", "inkscape:connector-avoid", "true");
        avoided.add(id);
      }
      await T.api().syncFromEngine();
    },
    async ignoreSelected() {
      const ids = T.api().state().selection || [];
      for (const id of ids) {
        await InkEngine.call("select", id, 0);
        await InkEngine.run("setAttr", "inkscape:connector-avoid", "");
        avoided.delete(id);
      }
      await T.api().syncFromEngine();
    },
    drawOverlay() {
      if (!start || !current) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("path", {
        d: route(start, current, orthogonal(), [fromId].filter(Boolean)),
        fill: "none", stroke: "#2b6cb0", "stroke-width": 1.2 / h.view.scale,
      }));
    },
    route,
    async rerouteAll() {
      if (rerouting) return;
      rerouting = true;
      try {
        const svg = await InkEngine.saveSvg();
        const paths = [...svg.matchAll(/<path\b[^>]*>/g)].map((m) => m[0]);
        const ends = paths.map((tag) => {
          const startId = /inkscape:connection-start="#([^"]+)"/.exec(tag);
          const endId = /inkscape:connection-end="#([^"]+)"/.exec(tag);
          if (!startId || !endId) return "";
          const a = bboxCenter(startId[1]);
          const b = bboxCenter(endId[1]);
          if (!a || !b) return "";
          return [startId[1], endId[1], a.box.x0, a.box.y0, a.box.x1, a.box.y1, b.box.x0, b.box.y0, b.box.x1, b.box.y1].join(",");
        }).join("|");
        if (ends === lastEnds) return;
        lastEnds = ends;
        let changed = false;
        for (const tag of paths) {
          const id = /\bid="([^"]+)"/.exec(tag);
          const startId = /inkscape:connection-start="#([^"]+)"/.exec(tag);
          const endId = /inkscape:connection-end="#([^"]+)"/.exec(tag);
          if (!id || !startId || !endId) continue;
          const a = bboxCenter(startId[1]);
          const b = bboxCenter(endId[1]);
          if (!a || !b) continue;
          const ortho = /inkscape:connector-type="orthogonal"/.test(tag);
          const startPt = edgePoint(a.box, b);
          const endPt = edgePoint(b.box, a);
          const d = route(startPt, endPt, ortho, [startId[1], endId[1]]);
          const current = /\bd="([^"]+)"/.exec(tag);
          if (current && current[1] === d) continue;
          await InkEngine.call("select", id[1], 0);
          await InkEngine.run("setPath", d);
          changed = true;
        }
        if (changed) await T.api().syncFromEngine();
      } finally {
        rerouting = false;
      }
    },
  });
})();
