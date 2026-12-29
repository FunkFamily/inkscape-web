/* SPDX-License-Identifier: GPL-3.0-or-later
 * Gradient tool. Matches Inkscape src/ui/tools/gradient-tool.cpp:
 * drag creates a linear or radial gradient on the selection in user space,
 * double-click creates a default gradient, handles can be dragged, Ctrl snaps angle.
 */
(function () {
  const T = window.InkTools;
  let handles = null;
  let dragHandle = null;
  let origin = null;
  let creating = false;

  function type() {
    const el = document.querySelector('input[name="gradient-new-type"]:checked');
    return (el && el.value) || "linear";
  }
  function target() {
    const el = document.querySelector('input[name="gradient-target"]:checked');
    return (el && el.value) || "fill";
  }

  function snapAngle(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const ang = Math.atan2(dy, dx);
    const step = Math.PI / 12;
    const snapped = Math.round(ang / step) * step;
    const len = Math.hypot(dx, dy);
    return { x: from.x + Math.cos(snapped) * len, y: from.y + Math.sin(snapped) * len };
  }

  function currentFill(obj) {
    if (!obj) return T.fillColor();
    const v = target() === "stroke" ? obj.stroke : obj.fill;
    if (v && v[0] === "#") return v;
    return T.fillColor();
  }

  async function writeGradient(g) {
    const h = T.api();
    const objs = h.selectedObjects();
    if (!objs.length) {
      h.setStatus("Select objects on which to create gradient.");
      return;
    }
    const id = g.id || ("gradient" + Date.now());
    g.id = id;
    const c1 = g.c1 || currentFill(objs[0]);
    const c2 = g.c2 || "#000000";
    let block;
    if (g.type === "radial") {
      const r = Math.hypot(g.x2 - g.x1, g.y2 - g.y1) || 1;
      block = '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + g.x1 + '" cy="' + g.y1 +
        '" r="' + r + '" fx="' + g.x1 + '" fy="' + g.y1 + '"><stop offset="0" stop-color="' + c1 +
        '"/><stop offset="1" stop-color="' + c2 + '"/></radialGradient>';
    } else {
      block = '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + g.x1 + '" y1="' + g.y1 +
        '" x2="' + g.x2 + '" y2="' + g.y2 + '"><stop offset="0" stop-color="' + c1 +
        '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>';
    }
    let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
    defs = defs.replace(new RegExp("<(linear|radial)Gradient[^>]*id=\"" + id + "\"[\\s\\S]*?</\\1Gradient>"), "");
    if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
    defs = defs.replace(/<\/defs>/, block + "</defs>");
    await InkEngine.run("setDefs", defs);
    if (target() === "stroke") await InkEngine.call("setStroke", "url(#" + id + ")");
    else await InkEngine.call("setFill", "url(#" + id + ")");
    await h.syncFromEngine();
    handles = g;
  }

  async function defaultGradient() {
    const h = T.api();
    const box = h.bboxOfSelection();
    if (!box) {
      h.setStatus("Select objects on which to create gradient.");
      return;
    }
    const g = {
      type: type(),
      x1: box.x, y1: box.y + box.h / 2,
      x2: box.x + box.w, y2: box.y + box.h / 2,
      c1: currentFill(h.selectedObjects()[0]), c2: "#000000",
    };
    if (g.type === "radial") {
      g.x1 = box.x + box.w / 2;
      g.y1 = box.y + box.h / 2;
      g.x2 = box.x + box.w;
      g.y2 = g.y1;
    }
    await writeGradient(g);
  }

  function hitHandle(p) {
    if (!handles) return null;
    const tol = 8 / T.api().view.scale;
    if (T.dist(p, { x: handles.x1, y: handles.y1 }) <= tol) return "1";
    if (T.dist(p, { x: handles.x2, y: handles.y2 }) <= tol) return "2";
    return null;
  }

  T.register("gradient", {
    hint: "Drag or double click to create a gradient on selected objects, drag handles to adjust gradients.",
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const h = T.api();
      const handle = hitHandle(p);
      if (handle) {
        dragHandle = handle;
        return;
      }
      const id = h.preciseHit(p.x, p.y);
      if (id && !(h.state().selection || []).includes(id) && !snap.ctrlKey) {
        await InkEngine.call("select", id, snap.shiftKey ? 1 : 0);
        await h.syncFromEngine();
      }
      origin = { x: p.x, y: p.y };
      creating = true;
    },
    async pointerMove(p, snap, drag) {
      if (dragHandle && handles) {
        if (dragHandle === "1") { handles.x1 = p.x; handles.y1 = p.y; }
        else { handles.x2 = p.x; handles.y2 = p.y; }
        T.api().paint();
        return;
      }
      if (!creating || !origin) return;
      if (!T.movedPastTolerance(drag.startClient, snap)) return;
      let end = { x: p.x, y: p.y };
      if (snap.ctrlKey) end = snapAngle(origin, end);
      handles = {
        type: type(),
        x1: origin.x, y1: origin.y, x2: end.x, y2: end.y,
        c1: currentFill(T.api().selectedObjects()[0]), c2: "#000000",
        id: handles && handles.id,
      };
      T.api().paint();
    },
    async pointerUp(p, snap) {
      if (dragHandle && handles) {
        dragHandle = null;
        await writeGradient(handles);
        return;
      }
      if (creating && origin && handles && T.dist(origin, { x: handles.x2, y: handles.y2 }) > 0.5) {
        creating = false;
        await writeGradient(handles);
        return;
      }
      creating = false;
      if (snap.shiftKey) return;
    },
    async dblClick() {
      await defaultGradient();
    },
    drawOverlay() {
      if (!handles) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("line", {
        x1: handles.x1, y1: handles.y1, x2: handles.x2, y2: handles.y2,
        stroke: "#2b6cb0", "stroke-width": 1.2 / h.view.scale,
      }));
      [["1", handles.x1, handles.y1], ["2", handles.x2, handles.y2]].forEach(([, x, y]) => {
        h.overlay.appendChild(h.svgEl("circle", {
          cx: x, cy: y, r: 5 / h.view.scale, fill: "#fff", stroke: "#2b6cb0",
        }));
      });
    },
    writeGradient,
    defaultGradient,
  });
})();
