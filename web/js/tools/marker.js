/* SPDX-License-Identifier: GPL-3.0-or-later
 * Marker tool. Matches Inkscape src/ui/tools/marker-tool.cpp:
 * click a shape to edit its markers; drag handles change orientation, scale, and position.
 */
(function () {
  const T = window.InkTools;
  let target = null;
  let handles = null;
  let drag = null;

  const MARKERS = {
    Arrow1: '<marker id="Arrow1" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto" markerUnits="strokeWidth"><path d="M 0 0 L 10 5 L 0 10 Z" fill="#1b1b1b"/></marker>',
    Arrow2: '<marker id="Arrow2" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto" markerUnits="strokeWidth"><path d="M 0 5 L 10 0 L 10 10 Z" fill="#1b1b1b"/></marker>',
    Dot: '<marker id="DotM" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><circle cx="3" cy="3" r="2.2" fill="#1b1b1b"/></marker>',
  };

  function which() {
    const el = document.querySelector('input[name="marker-which"]:checked');
    return (el && el.value) || "marker-end";
  }
  function chosen() {
    const el = document.getElementById("marker-choice");
    return (el && el.value) || "Arrow1";
  }

  async function ensureMarker(id) {
    let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
    if (defs.includes('id="' + id + '"') || (id === "DotM" && defs.includes('id="DotM"'))) return;
    const xml = MARKERS[id] || MARKERS.Arrow1;
    if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
    defs = defs.replace(/<\/defs>/, xml + "</defs>");
    await InkEngine.run("setDefs", defs);
  }

  function pathEnds(obj) {
    const nums = String(obj.d || "").match(/-?\d*\.?\d+(?:e[-+]?\d+)?/g);
    if (!nums || nums.length < 4) return null;
    return {
      start: { x: Number(nums[0]), y: Number(nums[1]) },
      end: { x: Number(nums[nums.length - 2]), y: Number(nums[nums.length - 1]) },
    };
  }

  T.register("marker", {
    hint: "Click a shape to start editing its markers. Drag controls to change orientation, scale, and position.",
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const h = T.api();
      if (handles) {
        const tol = 8 / h.view.scale;
        if (T.dist(p, handles.orient) <= tol) { drag = "orient"; return; }
        if (T.dist(p, handles.scale) <= tol) { drag = "scale"; return; }
      }
      const id = h.preciseHit(p.x, p.y);
      if (!id) return;
      await InkEngine.call("select", id, 0);
      await InkEngine.call("convertToPath");
      const mark = chosen() === "Dot" ? "DotM" : chosen();
      await ensureMarker(mark);
      await InkEngine.call("select", id, 0);
      await InkEngine.run("setAttr", which(), "url(#" + mark + ")");
      await h.syncFromEngine();
      target = id;
      const obj = h.scene.find(id);
      const ends = obj && pathEnds(obj);
      if (ends) {
        handles = {
          start: ends.start,
          end: ends.end,
          orient: { x: ends.end.x + 16, y: ends.end.y },
          scale: { x: ends.end.x, y: ends.end.y - 16 },
          angle: 0,
          size: 1,
        };
      }
      h.setStatus("Editing markers on " + id);
      h.paint();
    },
    async pointerMove(p) {
      if (!drag || !handles) return;
      if (drag === "orient") {
        handles.angle = Math.atan2(p.y - handles.end.y, p.x - handles.end.x) * 180 / Math.PI;
        handles.orient = { x: p.x, y: p.y };
      } else if (drag === "scale") {
        handles.size = Math.max(0.2, T.dist(p, handles.end) / 16);
        handles.scale = { x: p.x, y: p.y };
      }
      T.api().paint();
    },
    async pointerUp() {
      if (!drag || !target) { drag = null; return; }
      drag = null;
      const mark = chosen() === "Dot" ? "DotM" : chosen();
      let defs = (await InkEngine.query("defs")) || "";
      const orient = handles.angle ? String(handles.angle) : "auto";
      const re = new RegExp("<marker[^>]*id=\"" + mark + "\"[^>]*>");
      defs = defs.replace(re, (tag) => {
        let next = tag.replace(/\sorient="[^"]*"/, "");
        next = next.replace(/\smarkerWidth="[^"]*"/, ' markerWidth="' + (10 * handles.size) + '"');
        next = next.replace(/\smarkerHeight="[^"]*"/, ' markerHeight="' + (10 * handles.size) + '"');
        return next.replace("<marker", '<marker orient="' + orient + '"');
      });
      await InkEngine.run("setDefs", defs);
      await T.api().syncFromEngine();
    },
    drawOverlay() {
      if (!handles) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("line", {
        x1: handles.end.x, y1: handles.end.y, x2: handles.orient.x, y2: handles.orient.y,
        stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale,
      }));
      h.overlay.appendChild(h.svgEl("circle", {
        cx: handles.orient.x, cy: handles.orient.y, r: 5 / h.view.scale, fill: "#f6c453", stroke: "#2b6cb0",
      }));
      h.overlay.appendChild(h.svgEl("rect", {
        x: handles.scale.x - 4 / h.view.scale, y: handles.scale.y - 4 / h.view.scale,
        width: 8 / h.view.scale, height: 8 / h.view.scale, fill: "#fff", stroke: "#2b6cb0",
      }));
    },
  });
})();
