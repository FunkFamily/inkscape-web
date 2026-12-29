/* SPDX-License-Identifier: GPL-3.0-or-later
 * Mesh tool. Matches Inkscape src/ui/tools/mesh-tool.cpp:
 * drag or double-click creates a meshgradient on the selection; rows/cols and
 * fill/stroke come from the toolbar; double-click on a mesh line splits a
 * row or column; corner and node handles move the mesh.
 */
(function () {
  const T = window.InkTools;
  let mesh = null;
  let dragNode = null;
  let origin = null;

  function rows() { return Math.max(1, Math.min(20, T.num("mesh-rows", 1))); }
  function cols() { return Math.max(1, Math.min(20, T.num("mesh-cols", 1))); }
  function target() {
    const el = document.querySelector('input[name="mesh-target"]:checked');
    return (el && el.value) || "fill";
  }
  function newType() {
    const el = document.querySelector('input[name="mesh-new-type"]:checked');
    return (el && el.value) || "mesh";
  }

  function nodeAt(box, r, c, nrows, ncols) {
    return { x: box.x + (c / ncols) * box.w, y: box.y + (r / nrows) * box.h };
  }

  function meshXml(id, box, nrows, ncols, color, nodes) {
    const pt = (r, c) => (nodes && nodes[r] && nodes[r][c]) || nodeAt(box, r, c, nrows, ncols);
    let xml = '<meshgradient id="' + id + '" inkscape:collect="always" gradientUnits="userSpaceOnUse" x="' +
      box.x + '" y="' + box.y + '">';
    for (let r = 0; r < nrows; r++) {
      xml += "<meshrow>";
      for (let c = 0; c < ncols; c++) {
        const a = pt(r, c), b = pt(r, c + 1), d = pt(r + 1, c + 1), e = pt(r + 1, c);
        if (r === 0 && c === 0) {
          xml += '<meshpatch><stop path="M ' + a.x + " " + a.y + " L " + b.x + " " + b.y +
            '" stop-color="' + color + '"/><stop path="L ' + d.x + " " + d.y +
            '" stop-color="' + color + '"/><stop path="L ' + e.x + " " + e.y +
            '" stop-color="#f6c453"/><stop path="L ' + a.x + " " + a.y +
            '" stop-color="#e07a5f"/></meshpatch>';
        } else if (r === 0) {
          xml += '<meshpatch><stop path="L ' + b.x + " " + b.y + '" stop-color="' + color +
            '"/><stop path="L ' + d.x + " " + d.y + '" stop-color="' + color +
            '"/><stop path="L ' + e.x + " " + e.y + '" stop-color="#f6c453"/></meshpatch>';
        } else if (c === 0) {
          xml += '<meshpatch><stop path="L ' + d.x + " " + d.y + '" stop-color="' + color +
            '"/><stop path="L ' + e.x + " " + e.y + '" stop-color="#f6c453"/><stop path="L ' +
            a.x + " " + a.y + '" stop-color="#e07a5f"/></meshpatch>';
        } else {
          xml += '<meshpatch><stop path="L ' + d.x + " " + d.y + '" stop-color="' + color +
            '"/><stop path="L ' + e.x + " " + e.y + '" stop-color="#f6c453"/></meshpatch>';
        }
      }
      xml += "</meshrow>";
    }
    xml += "</meshgradient>";
    return xml;
  }

  function conicalXml(id, box, color) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const rx = box.w / 2;
    const ry = box.h / 2;
    let xml = '<meshgradient id="' + id + '" inkscape:collect="always" gradientUnits="userSpaceOnUse" x="' +
      cx + '" y="' + cy + '" type="conical">';
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI * 2;
      const a1 = ((i + 1) / 4) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * rx, y0 = cy + Math.sin(a0) * ry;
      const x1 = cx + Math.cos(a1) * rx, y1 = cy + Math.sin(a1) * ry;
      xml += "<meshrow><meshpatch>";
      xml += '<stop path="M ' + cx + " " + cy + " L " + x0 + " " + y0 + '" stop-color="' + color + '"/>';
      xml += '<stop path="L ' + x1 + " " + y1 + '" stop-color="#f6c453"/>';
      xml += '<stop path="L ' + cx + " " + cy + '" stop-color="#e07a5f"/>';
      xml += "</meshpatch></meshrow>";
    }
    xml += "</meshgradient>";
    return xml;
  }

  function makeNodes(box, nrows, ncols) {
    const nodes = [];
    for (let r = 0; r <= nrows; r++) {
      const row = [];
      for (let c = 0; c <= ncols; c++) row.push(nodeAt(box, r, c, nrows, ncols));
      nodes.push(row);
    }
    return nodes;
  }

  async function createMesh(box) {
    const h = T.api();
    const objs = h.selectedObjects();
    if (!objs.length) {
      h.setStatus("Select objects on which to create mesh.");
      return;
    }
    const id = (mesh && mesh.id) || ("mesh" + Date.now());
    const color = (objs[0].fill && objs[0].fill[0] === "#") ? objs[0].fill : T.fillColor();
    const nrows = rows();
    const ncols = cols();
    const nodes = (mesh && mesh.nodes && mesh.rows === nrows && mesh.cols === ncols) ? mesh.nodes : makeNodes(box, nrows, ncols);
    const block = newType() === "conical" ? conicalXml(id, box, color) : meshXml(id, box, nrows, ncols, color, nodes);
    let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
    defs = defs.replace(new RegExp("<meshgradient[^>]*id=\"" + id + "\"[\\s\\S]*?</meshgradient>"), "");
    if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
    defs = defs.replace(/<\/defs>/, block + "</defs>");
    await InkEngine.run("setDefs", defs);
    if (target() === "stroke") await InkEngine.call("setStroke", "url(#" + id + ")");
    else await InkEngine.call("setFill", "url(#" + id + ")");
    await h.syncFromEngine();
    mesh = { id, box: { ...box }, rows: nrows, cols: ncols, nodes };
  }

  function hitNode(p) {
    if (!mesh || !mesh.nodes) return null;
    const tol = 8 / T.api().view.scale;
    for (let r = 0; r < mesh.nodes.length; r++) {
      for (let c = 0; c < mesh.nodes[r].length; c++) {
        if (T.dist(p, mesh.nodes[r][c]) <= tol) return { r, c };
      }
    }
    return null;
  }

  function overMeshLine(p) {
    if (!mesh) return false;
    const b = mesh.box;
    const tol = 8 / T.api().view.scale;
    if (p.x < b.x - tol || p.x > b.x + b.w + tol || p.y < b.y - tol || p.y > b.y + b.h + tol) return false;
    for (let r = 0; r <= mesh.rows; r++) {
      const y = b.y + (r / mesh.rows) * b.h;
      if (Math.abs(p.y - y) <= tol) return "row";
    }
    for (let c = 0; c <= mesh.cols; c++) {
      const x = b.x + (c / mesh.cols) * b.w;
      if (Math.abs(p.x - x) <= tol) return "col";
    }
    return false;
  }

  T.register("mesh", {
    hint: "Drag or double click to create a mesh on selected objects, drag handles to adjust meshes.",
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const h = T.api();
      const node = hitNode(p);
      if (node) {
        dragNode = node;
        return;
      }
      const id = h.preciseHit(p.x, p.y);
      if (id) {
        await InkEngine.call("select", id, snap.shiftKey ? 1 : 0);
        await h.syncFromEngine();
      }
      origin = { x: p.x, y: p.y };
    },
    pointerMove(p, snap, drag) {
      if (dragNode && mesh) {
        mesh.nodes[dragNode.r][dragNode.c] = { x: p.x, y: p.y };
        const xs = mesh.nodes.flat().map((n) => n.x);
        const ys = mesh.nodes.flat().map((n) => n.y);
        mesh.box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
        T.api().paint();
        return;
      }
      if (origin && T.movedPastTolerance(drag.startClient, snap)) T.api().paint();
    },
    async pointerUp(p, snap, drag) {
      if (dragNode && mesh) {
        dragNode = null;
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
    async dblClick(p) {
      if (mesh && p && overMeshLine(p)) {
        const rowEl = document.getElementById("mesh-rows");
        const colEl = document.getElementById("mesh-cols");
        if (overMeshLine(p) === "row" && rowEl) rowEl.value = String(mesh.rows + 1);
        if (overMeshLine(p) === "col" && colEl) colEl.value = String(mesh.cols + 1);
        mesh.nodes = null;
        await createMesh(mesh.box);
        return;
      }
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
      (mesh.nodes || makeNodes(b, mesh.rows, mesh.cols)).forEach((row) => {
        row.forEach((n) => {
          h.overlay.appendChild(h.svgEl("circle", {
            cx: n.x, cy: n.y, r: 4.5 / h.view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        });
      });
    },
    createMesh,
  });
})();
