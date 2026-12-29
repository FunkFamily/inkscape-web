/* SPDX-License-Identifier: GPL-3.0-or-later
 * Mesh tool. Matches Inkscape src/ui/tools/mesh-tool.cpp:
 * drag or double-click creates a meshgradient on the selection; rows/cols from the toolbar.
 */
(function () {
  const T = window.InkTools;
  let mesh = null;
  let dragCorner = null;
  let origin = null;

  function rows() { return Math.max(1, Math.min(20, T.num("mesh-rows", 1))); }
  function cols() { return Math.max(1, Math.min(20, T.num("mesh-cols", 1))); }
  function target() {
    const el = document.querySelector('input[name="mesh-target"]:checked');
    return (el && el.value) || "fill";
  }

  function meshXml(id, box, nrows, ncols, color) {
    const x0 = box.x, y0 = box.y, w = box.w, h = box.h;
    let xml = '<meshgradient id="' + id + '" inkscape:collect="always" gradientUnits="userSpaceOnUse" x="' +
      x0 + '" y="' + y0 + '">';
    for (let r = 0; r < nrows; r++) {
      xml += "<meshrow>";
      for (let c = 0; c < ncols; c++) {
        const px = x0 + (c / ncols) * w;
        const py = y0 + (r / nrows) * h;
        const nx = x0 + ((c + 1) / ncols) * w;
        const ny = y0 + ((r + 1) / nrows) * h;
        if (r === 0 && c === 0) {
            xml += '<meshpatch><stop path="M ' + px + " " + py + " L " + nx + " " + py +
            '" stop-color="' + color + '"/><stop path="L ' + nx + " " + ny +
            '" stop-color="' + color + '"/><stop path="L ' + px + " " + ny +
            '" stop-color="#f6c453"/><stop path="L ' + px + " " + py +
            '" stop-color="#e07a5f"/></meshpatch>';
        } else if (r === 0) {
          xml += '<meshpatch><stop path="L ' + nx + " " + py + '" stop-color="' + color +
            '"/><stop path="L ' + nx + " " + ny + '" stop-color="' + color +
            '"/><stop path="L ' + px + " " + ny + '" stop-color="#f6c453"/></meshpatch>';
        } else if (c === 0) {
          xml += '<meshpatch><stop path="L ' + nx + " " + ny + '" stop-color="' + color +
            '"/><stop path="L ' + px + " " + ny + '" stop-color="#f6c453"/><stop path="L ' +
            px + " " + py + '" stop-color="#e07a5f"/></meshpatch>';
        } else {
          xml += '<meshpatch><stop path="L ' + nx + " " + ny + '" stop-color="' + color +
            '"/><stop path="L ' + px + " " + ny + '" stop-color="#f6c453"/></meshpatch>';
        }
      }
      xml += "</meshrow>";
    }
    xml += "</meshgradient>";
    return xml;
  }

  async function createMesh(box) {
    const h = T.api();
    const objs = h.selectedObjects();
    if (!objs.length) {
      h.setStatus("Select objects on which to create mesh.");
      return;
    }
    const id = "mesh" + Date.now();
    const color = (objs[0].fill && objs[0].fill[0] === "#") ? objs[0].fill : T.fillColor();
    const block = meshXml(id, box, rows(), cols(), color);
    let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
    if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
    defs = defs.replace(/<\/defs>/, block + "</defs>");
    await InkEngine.run("setDefs", defs);
    if (target() === "stroke") await InkEngine.call("setStroke", "url(#" + id + ")");
    else await InkEngine.call("setFill", "url(#" + id + ")");
    await h.syncFromEngine();
    mesh = { id, box: { ...box }, rows: rows(), cols: cols() };
  }

  T.register("mesh", {
    hint: "Drag or double click to create a mesh on selected objects, drag handles to adjust meshes.",
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const h = T.api();
      if (mesh) {
        const corners = [
          { x: mesh.box.x, y: mesh.box.y },
          { x: mesh.box.x + mesh.box.w, y: mesh.box.y },
          { x: mesh.box.x, y: mesh.box.y + mesh.box.h },
          { x: mesh.box.x + mesh.box.w, y: mesh.box.y + mesh.box.h },
        ];
        const tol = 8 / h.view.scale;
        for (let i = 0; i < corners.length; i++) {
          if (T.dist(p, corners[i]) <= tol) {
            dragCorner = i;
            return;
          }
        }
      }
      const id = h.preciseHit(p.x, p.y);
      if (id) {
        await InkEngine.call("select", id, snap.shiftKey ? 1 : 0);
        await h.syncFromEngine();
      }
      origin = { x: p.x, y: p.y };
    },
    pointerMove(p, snap, drag) {
      if (dragCorner != null && mesh) {
        const b = mesh.box;
        if (dragCorner === 0) { b.w += b.x - p.x; b.h += b.y - p.y; b.x = p.x; b.y = p.y; }
        if (dragCorner === 1) { b.w = p.x - b.x; b.h += b.y - p.y; b.y = p.y; }
        if (dragCorner === 2) { b.w += b.x - p.x; b.x = p.x; b.h = p.y - b.y; }
        if (dragCorner === 3) { b.w = p.x - b.x; b.h = p.y - b.y; }
        T.api().paint();
        return;
      }
      if (origin && T.movedPastTolerance(drag.startClient, snap)) T.api().paint();
    },
    async pointerUp(p, snap, drag) {
      if (dragCorner != null && mesh) {
        dragCorner = null;
        await createMesh(mesh.box);
        return;
      }
      const box = T.api().bboxOfSelection();
      if (!box) return;
      if (origin && drag && T.movedPastTolerance(drag.startClient, snap)) {
        await createMesh({
          x: Math.min(origin.x, p.x),
          y: Math.min(origin.y, p.y),
          w: Math.abs(p.x - origin.x) || box.w,
          h: Math.abs(p.y - origin.y) || box.h,
        });
      }
      origin = null;
    },
    async dblClick() {
      const box = T.api().bboxOfSelection();
      if (box) await createMesh(box);
    },
    drawOverlay() {
      if (!mesh) return;
      const h = T.api();
      const b = mesh.box;
      h.overlay.appendChild(h.svgEl("rect", {
        x: b.x, y: b.y, width: b.w, height: b.h,
        fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale,
      }));
      for (let r = 0; r <= mesh.rows; r++) {
        const y = b.y + (r / mesh.rows) * b.h;
        h.overlay.appendChild(h.svgEl("line", {
          x1: b.x, y1: y, x2: b.x + b.w, y2: y, stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale,
        }));
      }
      for (let c = 0; c <= mesh.cols; c++) {
        const x = b.x + (c / mesh.cols) * b.w;
        h.overlay.appendChild(h.svgEl("line", {
          x1: x, y1: b.y, x2: x, y2: b.y + b.h, stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale,
        }));
      }
    },
    createMesh,
  });
})();
