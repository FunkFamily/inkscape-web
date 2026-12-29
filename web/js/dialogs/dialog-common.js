/* Shared helpers for the Fill and Stroke, Align, Transform, and Layers dialogs.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function (global) {
  const STORE = document.getElementById("dialog-store");

  function body(id, html) {
    const existing = STORE.querySelector(`[data-dialog="${id}"]`);
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.className = "dialog-body ink-main-dialog";
    el.dataset.dialog = id;
    el.innerHTML = html;
    STORE.appendChild(el);
    return el;
  }

  function ready(fn) {
    if (global.InkEditor) fn();
    else global.addEventListener("ink-ready", fn, { once: true });
  }

  function editor() {
    return global.InkEditor;
  }

  function selectedIds() {
    const ed = editor();
    return (ed && ed.state() && ed.state().selection) || [];
  }

  function selectedObjects() {
    const ed = editor();
    return ed ? ed.selectedObjects() : [];
  }

  function itemById(id) {
    const ed = editor();
    if (!ed || !ed.scene) return null;
    return ed.scene.drawList.find((d) => d.id === id) || null;
  }

  function objectById(id) {
    const ed = editor();
    if (!ed || !ed.scene) return null;
    return ed.scene.find(id);
  }

  function applyPt(m, x, y) {
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
  }

  function visualBox(id) {
    const obj = objectById(id);
    const item = itemById(id);
    if (!obj && !item) return null;
    const src = obj || (item && item.obj);
    if (!src) return item ? { ...item.box } : null;
    const sw = src.stroke && src.stroke !== "none" ? (src.strokeWidth || 0) / 2 : 0;
    let x0, y0, x1, y1;
    if (src.type === "rect") {
      x0 = src.x; y0 = src.y; x1 = src.x + src.w; y1 = src.y + src.h;
    } else if (src.type === "ellipse") {
      x0 = src.cx - src.rx; y0 = src.cy - src.ry; x1 = src.cx + src.rx; y1 = src.cy + src.ry;
    } else if (src.type === "text") {
      const w = Math.max(8, (src.text || "").length * (src.fontSize || 24) * 0.6);
      const h = src.fontSize || 24;
      x0 = src.x; y0 = src.y - h; x1 = src.x + w; y1 = src.y + h * 0.3;
    } else if (item) {
      return { ...item.box };
    } else {
      return null;
    }
    x0 -= sw; y0 -= sw; x1 += sw; y1 += sw;
    const m = src._world || parseMatrix(src.transform);
    const pts = [applyPt(m, x0, y0), applyPt(m, x1, y0), applyPt(m, x0, y1), applyPt(m, x1, y1)];
    return {
      x0: Math.min(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
      y0: Math.min(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
      x1: Math.max(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
      y1: Math.max(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
    };
  }

  function unionBox(ids) {
    let box = null;
    (ids || []).forEach((id) => {
      const next = visualBox(id) || (itemById(id) && itemById(id).box);
      if (!next) return;
      if (!box) box = { ...next };
      else {
        box.x0 = Math.min(box.x0, next.x0);
        box.y0 = Math.min(box.y0, next.y0);
        box.x1 = Math.max(box.x1, next.x1);
        box.y1 = Math.max(box.y1, next.y1);
      }
    });
    return box;
  }

  function drawingBox() {
    const ed = editor();
    if (!ed || !ed.scene) return null;
    return unionBox(ed.scene.drawList.map((d) => d.id));
  }

  function pageBox() {
    const ed = editor();
    const w = (ed && ed.scene && ed.scene.width) || 800;
    const h = (ed && ed.scene && ed.scene.height) || 600;
    return { x0: 0, y0: 0, x1: w, y1: h };
  }

  function parseStyle(style) {
    const out = {};
    String(style || "").split(";").forEach((part) => {
      const i = part.indexOf(":");
      if (i < 0) return;
      out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    });
    return out;
  }

  async function patchSceneFromSvg() {
    const ed = editor();
    if (!ed || !global.InkEngine) return;
    const svg = await InkEngine.saveSvg();
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    doc.querySelectorAll("[id]").forEach((node) => {
      const obj = ed.scene.find(node.id);
      if (!obj) return;
      const st = parseStyle(node.getAttribute("style"));
      obj.fillRule = st["fill-rule"] || node.getAttribute("fill-rule") || obj.fillRule || "nonzero";
      const fillOpacity = st["fill-opacity"] || node.getAttribute("fill-opacity");
      const strokeOpacity = st["stroke-opacity"] || node.getAttribute("stroke-opacity");
      obj.fillOpacity = fillOpacity == null || fillOpacity === "" ? 1 : num(fillOpacity, 1);
      obj.strokeOpacity = strokeOpacity == null || strokeOpacity === "" ? 1 : num(strokeOpacity, 1);
      obj.strokeLinejoin = st["stroke-linejoin"] || node.getAttribute("stroke-linejoin") || "miter";
      obj.strokeLinecap = st["stroke-linecap"] || node.getAttribute("stroke-linecap") || "butt";
      obj.strokeMiterlimit = num(st["stroke-miterlimit"] || node.getAttribute("stroke-miterlimit"), 4);
      obj.strokeDasharray = st["stroke-dasharray"] || node.getAttribute("stroke-dasharray") || "";
      obj.strokeDashoffset = num(st["stroke-dashoffset"] || node.getAttribute("stroke-dashoffset"), 0);
      obj.paintOrder = st["paint-order"] || node.getAttribute("paint-order") || "normal";
      obj.markerStart = st["marker-start"] || node.getAttribute("marker-start") || "";
      obj.markerMid = st["marker-mid"] || node.getAttribute("marker-mid") || "";
      obj.markerEnd = st["marker-end"] || node.getAttribute("marker-end") || "";
      obj.filter = st.filter || node.getAttribute("filter") || "";
      obj.mixBlendMode = st["mix-blend-mode"] || node.getAttribute("mix-blend-mode") || "normal";
      obj.colorInterpolation = st["color-interpolation"] || node.getAttribute("color-interpolation") || "";
      obj.inkscapeLabel = node.getAttribute("inkscape:label") || obj.label || "";
      obj.highlight = node.getAttribute("inkscape:highlight-color") || "";
    });
    if (ed.paint) ed.paint();
  }

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  async function reloadFromSavedSvg() {
    const ids = selectedIds().slice();
    const svg = await InkEngine.saveSvg();
    await InkEngine.call("loadSvg", svg);
    await sync();
    await restoreSelection(ids);
    await sync();
  }

  async function sync() {
    const ed = editor();
    if (ed) await ed.syncFromEngine();
    await patchSceneFromSvg();
  }

  async function setStyle(props) {
    const ids = selectedIds();
    if (!ids.length) return;
    await InkEngine.call("beginUndo");
    for (const [key, value] of Object.entries(props)) {
      if (key === "fill") await InkEngine.call("setFill", value);
      else if (key === "stroke") await InkEngine.call("setStroke", value);
      else if (key === "stroke-width") await InkEngine.call("setStrokeWidth", Number(value));
      else if (key === "opacity") await InkEngine.call("setOpacity", Number(value));
      else await InkEngine.run("setAttr", key, value == null ? "" : String(value));
    }
    await InkEngine.call("endUndo");
    await sync();
  }

  async function selectOnly(id) {
    await InkEngine.call("select", id, 0);
  }

  async function restoreSelection(ids) {
    if (!ids.length) await InkEngine.call("clearSelection");
    else await InkEngine.call("select", ids.join(","), 0);
  }

  async function translateIds(moves) {
    const ids = selectedIds().slice();
    await InkEngine.call("beginUndo");
    for (const move of moves) {
      if (!move || (!move.dx && !move.dy)) continue;
      await selectOnly(move.id);
      await InkEngine.call("translate", move.dx || 0, move.dy || 0);
    }
    await restoreSelection(ids);
    await InkEngine.call("endUndo");
    await sync();
  }

  function parseMatrix(transform) {
    if (!transform) return [1, 0, 0, 1, 0, 0];
    const m = /matrix\(([^)]+)\)/.exec(transform);
    if (m) {
      const p = m[1].split(/[\s,]+/).map(Number);
      if (p.length === 6) return p;
    }
    return [1, 0, 0, 1, 0, 0];
  }

  function multiply(a, b) {
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5],
    ];
  }

  function invert(m) {
    const det = m[0] * m[3] - m[1] * m[2];
    if (Math.abs(det) < 1e-12) return [1, 0, 0, 1, 0, 0];
    return [
      m[3] / det,
      -m[1] / det,
      -m[2] / det,
      m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det,
      (m[1] * m[4] - m[0] * m[5]) / det,
    ];
  }

  function matrixAttr(m) {
    if (m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0) return "";
    return "matrix(" + m.map((n) => Number(n.toFixed(6))).join(",") + ")";
  }

  async function rewriteSvg(mutator) {
    const ids = selectedIds().slice();
    const svg = await InkEngine.saveSvg();
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    mutator(doc);
    const text = new XMLSerializer().serializeToString(doc.documentElement);
    await InkEngine.run("replaceXml", text);
    await restoreSelection(ids);
    await sync();
  }

  async function setObjectTransform(id, matrix) {
    await rewriteSvg((doc) => {
      const node = doc.getElementById(id);
      if (!node) return;
      const attr = matrixAttr(matrix);
      if (attr) node.setAttribute("transform", attr);
      else node.removeAttribute("transform");
    });
  }

  async function postMultiplySelection(matrix, separately) {
    const ids = selectedIds().slice();
    if (!ids.length) return;
    const ed = editor();
    await rewriteSvg((doc) => {
      ids.forEach((id) => {
        const node = doc.getElementById(id);
        if (!node) return;
        const current = parseMatrix(node.getAttribute("transform"));
        const next = multiply(current, matrix);
        const attr = matrixAttr(next);
        if (attr) node.setAttribute("transform", attr);
        else node.removeAttribute("transform");
      });
    });
    await restoreSelection(ids);
    if (ed) await ed.syncFromEngine();
    await patchSceneFromSvg();
  }

  const UNITS = {
    px: 1,
    mm: 96 / 25.4,
    cm: 96 / 2.54,
    in: 96,
    pt: 96 / 72,
    pc: 16,
  };

  function toPx(value, unit) {
    return (Number(value) || 0) * (UNITS[unit] || 1);
  }

  function fromPx(value, unit) {
    return (Number(value) || 0) / (UNITS[unit] || 1);
  }

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return { r: 79, g: 140, b: 201 };
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return "#" + h(r) + h(g) + h(b);
  }

  global.InkDialogCommon = {
    body, ready, editor, selectedIds, selectedObjects, itemById, objectById,
    visualBox, unionBox, drawingBox, pageBox, parseStyle, patchSceneFromSvg, sync, reloadFromSavedSvg, setStyle,
    selectOnly, restoreSelection, translateIds, parseMatrix, multiply, invert,
    matrixAttr, rewriteSvg, setObjectTransform, postMultiplySelection,
    toPx, fromPx, hexToRgb, rgbToHex, UNITS,
  };

  ready(() => {
    global.addEventListener("ink-sync", () => {
      patchSceneFromSvg();
    });
  });
})(window);
