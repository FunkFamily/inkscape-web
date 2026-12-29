/* SPDX-License-Identifier: GPL-3.0-or-later
 * Object picker. Matches Inkscape src/ui/tools/object-picker-tool.cpp:
 * hover shows the object id, click picks the object (or page) and can switch back.
 */
(function () {
  const T = window.InkTools;
  let hoverId = null;
  let hoverPt = null;

  function itemAt(p) {
    const h = T.api();
    const id = h.preciseHit(p.x, p.y);
    if (id) return id;
    const pages = h.pages();
    for (let i = pages.length - 1; i >= 0; i--) {
      const pg = pages[i];
      if (p.x >= pg.x && p.x <= pg.x + pg.w && p.y >= pg.y && p.y <= pg.y + pg.h) {
        return pg.id || ("page" + (i + 1));
      }
    }
    return null;
  }

  T.register("picker", {
    hint: "Pick objects.",
    pointerMove(p) {
      hoverPt = p;
      hoverId = itemAt(p);
      T.api().setStatus(hoverId ? "Pick object " + hoverId : "Pick objects.");
      T.api().paint();
    },
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const id = itemAt(p);
      hoverId = id;
      hoverPt = p;
      if (!id) return;
      if (!String(id).startsWith("page")) {
        await InkEngine.call("select", id, 0);
        await T.api().syncFromEngine();
      }
      T.api().setStatus("Picked " + id);
      const prev = T.api().lastTool && T.api().lastTool();
      if (prev && prev !== "picker") T.api().setTool(prev);
    },
    drawOverlay() {
      if (!hoverId || !hoverPt) return;
      const h = T.api();
      const fs = 12 / h.view.scale;
      const w = (hoverId.length * 7 + 8) / h.view.scale;
      h.overlay.appendChild(h.svgEl("rect", {
        x: hoverPt.x, y: hoverPt.y - 2.5 * fs - fs,
        width: w, height: fs + 6 / h.view.scale,
        fill: "rgba(255,255,255,0.75)", stroke: "rgba(0,0,0,0.12)",
      }));
      const label = h.svgEl("text", {
        x: hoverPt.x + 4 / h.view.scale, y: hoverPt.y - 2.5 * fs,
        fill: "#000", "font-size": fs,
      });
      label.textContent = hoverId;
      h.overlay.appendChild(label);
    },
    itemAt,
  });
})();
