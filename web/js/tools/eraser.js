/* SPDX-License-Identifier: GPL-3.0-or-later
 * Eraser tool. Matches Inkscape src/ui/tools/eraser-tool.cpp:
 * default mode is CUT (boolean difference of the stroke), DELETE removes touched objects,
 * CLIP sets a clip. Width follows the calligraphy-style dynamic brush.
 */
(function () {
  const T = window.InkTools;
  let points = [];
  let touched = [];

  function mode() {
    const el = document.querySelector('input[name="eraser-mode"]:checked');
    return (el && el.value) || "cut";
  }
  function width() { return Math.max(1, T.num("eraser-width", 10)); }

  function strokePath(pts, w) {
    if (pts.length < 2) {
      const p = pts[0];
      return "M " + (p.x - w / 2) + " " + p.y + " A " + (w / 2) + " " + (w / 2) + " 0 1 0 " +
        (p.x + w / 2) + " " + p.y + " A " + (w / 2) + " " + (w / 2) + " 0 1 0 " + (p.x - w / 2) + " " + p.y + " Z";
    }
    return window.InkGeom.calligraphyPath(pts, w, 0);
  }

  function collectTouched(p) {
    const id = T.api().preciseHit(p.x, p.y);
    if (id && !touched.includes(id)) touched.push(id);
  }

  T.register("eraser", {
    hint: "Drag to erase.",
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      points = [{ x: p.x, y: p.y }];
      touched = [];
      collectTouched(p);
    },
    pointerMove(p) {
      if (!points.length) return;
      points.push({ x: p.x, y: p.y });
      collectTouched(p);
      T.api().paint();
    },
    async pointerUp() {
      const h = T.api();
      if (!points.length) return;
      const m = mode();
      if (m === "delete") {
        if (touched.length) {
          await InkEngine.call("select", touched.join(","), 0);
          await InkEngine.call("deleteSelection");
        }
      } else if (m === "clip") {
        const d = strokePath(points, width());
        const clipId = "clip" + Date.now();
        let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
        const clip = '<clipPath id="' + clipId + '"><path d="' + d + '"/></clipPath>';
        if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
        defs = defs.replace(/<\/defs>/, clip + "</defs>");
        await InkEngine.run("setDefs", defs);
        if (touched.length) {
          await InkEngine.call("select", touched.join(","), 0);
          await InkEngine.run("setAttr", "clip-path", "url(#" + clipId + ")");
        }
      } else {
        const d = strokePath(points, width());
        const cutter = await InkEngine.run("addFilledPath", d, "#ff0000");
        const victims = touched.slice();
        for (const id of victims) {
          await InkEngine.call("select", id + "," + cutter, 0);
          const ok = await InkEngine.call("booleanOp", "difference");
          if (!ok) {
            await InkEngine.call("select", id, 0);
          }
        }
        await InkEngine.call("select", cutter, 0);
        const still = h.scene.find(cutter);
        if (still) await InkEngine.call("deleteSelection");
        if (T.checked("eraser-break", false) && victims.length) {
          await InkEngine.call("select", victims.join(","), 0);
          await InkEngine.run("breakApart");
        }
      }
      points = [];
      touched = [];
      await h.syncFromEngine();
    },
    drawOverlay() {
      if (points.length < 1) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("path", {
        d: strokePath(points, width()),
        fill: "rgba(220,50,50,0.35)", stroke: "none",
      }));
    },
  });
})();
