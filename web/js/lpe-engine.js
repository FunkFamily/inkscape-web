/* SPDX-License-Identifier: GPL-3.0-or-later
 * Live path-effect pass for the geometry effects created by the LPE tool.
 * Matches the desktop split: inkscape:original-d stays the construction path,
 * and the visible d is the effect result. Line segment uses the page box,
 * as lpetool_get_limiting_bbox_corners does.
 */
(function (global) {
  let applying = false;

  function attr(svg, id, name) {
    const tag = new RegExp("<[^>]*\\bid=\"" + id + "\"[^>]*>").exec(svg);
    if (!tag) return "";
    const m = new RegExp(name + "=\"([^\"]*)\"").exec(tag[0]);
    return m ? m[1] : "";
  }

  function pointsOf(text) {
    return String(text || "").trim().split(/\s+/).map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    }).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  }

  function clipLine(a, b, w, h) {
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

  function effectPath(kind, points, w, h) {
    if (kind === "line" && points.length >= 2) {
      const ends = clipLine(points[0], points[1], w, h);
      return "M " + ends[0].x + " " + ends[0].y + " L " + ends[1].x + " " + ends[1].y;
    }
    return "";
  }

  async function reapply() {
    if (applying || !window.InkEngine || !window.InkEditor) return;
    applying = true;
    try {
      const svg = await InkEngine.saveSvg();
      const scene = InkEditor.scene;
      let changed = false;
      for (const item of scene.drawList) {
        const kind = attr(svg, item.id, "data-lpe-kind");
        const original = attr(svg, item.id, "inkscape:original-d");
        const pointText = attr(svg, item.id, "data-lpe-points");
        if (!kind || !original) continue;
        const next = effectPath(kind, pointsOf(pointText), scene.width, scene.height);
        if (!next || next === item.obj.d) continue;
        await InkEngine.call("select", item.id, 0);
        await InkEngine.run("setPath", next);
        changed = true;
      }
      if (changed) await InkEditor.syncFromEngine();
    } finally {
      applying = false;
    }
  }

  global.InkLpe = { reapply, effectPath };
})(window);
