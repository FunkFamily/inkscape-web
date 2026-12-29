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

  function orthogonal() { return T.checked("connector-ortho", true); }
  function curvature() { return T.num("connector-curvature", 0); }

  function bboxCenter(id) {
    const item = T.api().scene.drawList.find((d) => d.id === id);
    if (!item) return null;
    return { x: (item.box.x0 + item.box.x1) / 2, y: (item.box.y0 + item.box.y1) / 2, box: item.box };
  }

  function route(a, b, ortho) {
    if (!ortho) return "M " + a.x + " " + a.y + " L " + b.x + " " + b.y;
    const midX = (a.x + b.x) / 2;
    const c = curvature();
    if (!c) {
      return "M " + a.x + " " + a.y + " L " + midX + " " + a.y + " L " + midX + " " + b.y + " L " + b.x + " " + b.y;
    }
    const r = Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y), c) / 2;
    const sx = b.x >= a.x ? 1 : -1;
    const sy = b.y >= a.y ? 1 : -1;
    return "M " + a.x + " " + a.y +
      " L " + (midX - sx * r) + " " + a.y +
      " Q " + midX + " " + a.y + " " + midX + " " + (a.y + sy * r) +
      " L " + midX + " " + (b.y - sy * r) +
      " Q " + midX + " " + b.y + " " + (midX + sx * r) + " " + b.y +
      " L " + b.x + " " + b.y;
  }

  T.register("connector", {
    hint: "Click and drag between shapes to create a connector.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      fromId = T.api().preciseHit(p.x, p.y) || T.api().scene.hit(p.x, p.y);
      const c = fromId && bboxCenter(fromId);
      start = c ? { x: c.x, y: c.y } : { x: p.x, y: p.y };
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
      const endC = toId && toId !== fromId ? bboxCenter(toId) : null;
      const end = endC ? { x: endC.x, y: endC.y } : { x: p.x, y: p.y };
      const d = route(start, end, orthogonal());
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
      }
      await T.api().syncFromEngine();
    },
    async ignoreSelected() {
      const ids = T.api().state().selection || [];
      for (const id of ids) {
        await InkEngine.call("select", id, 0);
        await InkEngine.run("setAttr", "inkscape:connector-avoid", "");
      }
      await T.api().syncFromEngine();
    },
    drawOverlay() {
      if (!start || !current) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("path", {
        d: route(start, current, orthogonal()),
        fill: "none", stroke: "#2b6cb0", "stroke-width": 1.2 / h.view.scale,
      }));
    },
    route,
  });
})();
