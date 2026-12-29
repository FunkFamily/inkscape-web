/* global InkEngine, SceneGraph, CanvasGPU, TileRenderer, SceneMath, InkSnap, InkGeom */
(function () {
  let gpuCanvas = document.getElementById("gpu-canvas");
  const overlay = document.getElementById("overlay");
  const statusEl = document.getElementById("status");
  const wrap = document.getElementById("canvas-wrap");
  const STORE_KEY = "inkscape-web-document";

  const view = { x: 40, y: 40, scale: 1 };
  let tool = "select";
  let drag = null;
  let spaceDown = false;
  let pen = null;
  let pencil = null;
  let calligraphy = null;
  let sprayTimer = 0;
  let state = null;
  let gpu = null;
  let scene = new SceneGraph();
  let renderer = new TileRenderer(scene);
  let nodesCache = [];
  let frameQueued = false;
  let persistTimer = 0;
  let pointerQueue = Promise.resolve();
  let namedview = InkSnap.parseNamedview("");
  let pages = [{ x: 0, y: 0, w: 800, h: 600 }];
  let gradientHandles = null;
  let textPlace = null;
  let measure = null;
  let booleansMode = "union";
  let lastTool = "select";
  const hitCanvas = document.createElement("canvas");
  const hitCtx = hitCanvas.getContext("2d");
  const clipboard = { svg: "", style: null };

  function queuePointer(task) {
    pointerQueue = pointerQueue.then(task, task);
    return pointerQueue;
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function dpr() {
    return Math.max(1, window.devicePixelRatio || 1);
  }

  function resizeGpu() {
    if (!gpu) return;
    const w = Math.max(1, wrap.clientWidth);
    const h = Math.max(1, wrap.clientHeight);
    gpuCanvas.style.width = w + "px";
    gpuCanvas.style.height = h + "px";
    gpu.resize(Math.round(w * dpr()), Math.round(h * dpr()));
    overlay.setAttribute("viewBox", `${-view.x / view.scale} ${-view.y / view.scale} ${w / view.scale} ${h / view.scale}`);
    overlay.setAttribute("width", w);
    overlay.setAttribute("height", h);
  }

  function applyView() {
    resizeGpu();
    document.getElementById("zoom-label").textContent = Math.round(view.scale * 100) + "%";
  }

  function clientToDoc(evt) {
    const r = wrap.getBoundingClientRect();
    return {
      x: (evt.clientX - r.left - view.x) / view.scale,
      y: (evt.clientY - r.top - view.y) / view.scale,
    };
  }

  function snap(p, ignore) {
    return InkSnap.snapPoint(p, namedview, scene, view.scale, ignore ? { ignore } : null);
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v !== undefined && v !== null && v !== "") el.setAttribute(k, v);
    }
    return el;
  }

  function invert(m) {
    const det = m[0] * m[3] - m[1] * m[2];
    if (Math.abs(det) < 1e-12) return [1, 0, 0, 1, 0, 0];
    return [
      m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det,
      (m[1] * m[4] - m[0] * m[5]) / det,
    ];
  }

  function preciseHit(x, y) {
    const items = scene.queryBox(x, y, x, y);
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      const obj = item.obj;
      if (obj.locked) continue;
      const inv = invert(obj._world || [1, 0, 0, 1, 0, 0]);
      const lp = SceneMath.apply(inv, x, y);
      if (obj.type === "text") {
        if (x >= item.box.x0 && x <= item.box.x1 && y >= item.box.y0 && y <= item.box.y1) return obj.id;
        continue;
      }
      const path = new Path2D(obj.d || "");
      hitCtx.setTransform(1, 0, 0, 1, 0, 0);
      const filled = obj.fill && obj.fill !== "none" && hitCtx.isPointInPath(path, lp.x, lp.y);
      hitCtx.lineWidth = obj.strokeWidth || 1;
      const stroked = obj.stroke && obj.stroke !== "none" && hitCtx.isPointInStroke(path, lp.x, lp.y);
      if (filled || stroked) return obj.id;
    }
    return scene.hit(x, y);
  }

  function hitSelectable(x, y, inGroups) {
    const id = preciseHit(x, y);
    return scene.selectableId(id, scene.currentLayer || (state && state.currentLayer), inGroups);
  }

  function selectedObjects() {
    return (state.selection || []).map((id) => scene.find(id)).filter(Boolean);
  }

  function unionBox(id) {
    const item = scene.drawList.find((d) => d.id === id);
    if (item) return { ...item.box };
    const obj = scene.find(id);
    if (!obj) return null;
    let box = null;
    const walk = (node) => {
      const leaf = scene.drawList.find((d) => d.id === node.id);
      if (leaf) {
        if (!box) box = { ...leaf.box };
        else {
          box.x0 = Math.min(box.x0, leaf.box.x0);
          box.y0 = Math.min(box.y0, leaf.box.y0);
          box.x1 = Math.max(box.x1, leaf.box.x1);
          box.y1 = Math.max(box.y1, leaf.box.y1);
        }
      }
      (node.children || []).forEach(walk);
    };
    walk(obj);
    return box;
  }

  function bboxOfSelection() {
    const ids = state.selection || [];
    if (!ids.length) return null;
    let box = null;
    ids.forEach((id) => {
      const item = unionBox(id);
      if (!item) return;
      if (!box) box = { ...item };
      else {
        box.x0 = Math.min(box.x0, item.x0);
        box.y0 = Math.min(box.y0, item.y0);
        box.x1 = Math.max(box.x1, item.x1);
        box.y1 = Math.max(box.y1, item.y1);
      }
    });
    if (!box) return null;
    return { x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 };
  }

  function paint() {
    if (!gpu || !state) return;
    resizeGpu();
    renderer.render(gpu, view, wrap.clientWidth, wrap.clientHeight, dpr());
    drawOverlay();
  }

  function queuePaint() {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(() => {
      frameQueued = false;
      paint();
    });
  }

  function persistSoon() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(async () => {
      try {
        const svg = await InkEngine.saveSvg();
        localStorage.setItem(STORE_KEY, svg);
      } catch (err) {
        /* ignore quota errors */
      }
    }, 400);
  }

  async function loadNamedview() {
    const xml = (scene.namedview || (state && state.namedview) || await InkEngine.query("namedview") || "");
    namedview = InkSnap.parseNamedview(xml);
    const snapGlobal = document.getElementById("snap-global");
    if (snapGlobal) {
      snapGlobal.checked = namedview.snapGlobal;
      document.getElementById("snap-grids").checked = namedview.snapGrids;
      document.getElementById("snap-guides").checked = namedview.snapGuides;
      document.getElementById("snap-bbox").checked = namedview.snapBBox;
      document.getElementById("snap-page").checked = namedview.snapPage;
      const snapNodes = document.getElementById("snap-nodes");
      if (snapNodes) snapNodes.checked = namedview.snapNodes;
      [["snap-align", "snapAlign"], ["snap-dist", "snapDistribute"], ["snap-perp", "snapPerp"], ["snap-tang", "snapTang"], ["snap-clip", "snapClip"], ["snap-mask", "snapMask"], ["snap-intersect", "snapPathIntersect"]].forEach(([id, key]) => {
        const el = document.getElementById(id);
        if (el) el.checked = !!namedview[key];
      });
      document.getElementById("show-grid").checked = namedview.showgrid;
      document.getElementById("show-guides").checked = namedview.showguides;
    }
  }

  async function saveNamedview() {
    await InkEngine.run("setNamedview", InkSnap.serializeNamedview(namedview));
    await syncFromEngine();
  }

  async function syncFromEngine() {
    const full = await InkEngine.refreshState();
    if (full) scene.loadState(full);
    else {
      const changes = InkEngine.changes();
      if (changes) scene.applyChanges(changes);
    }
    state = scene.toState();
    if (full && full.namedview) scene.namedview = full.namedview;
    if (full && full.defs) scene.defs = full.defs;
    await loadNamedview();
    renderLayers();
    renderSelection();
    document.getElementById("btn-undo").disabled = !state.canUndo;
    document.getElementById("btn-redo").disabled = !state.canRedo;
    if (tool === "node") nodesCache = await InkEngine.nodes();
    applyView();
    paint();
    persistSoon();
    window.dispatchEvent(new CustomEvent("ink-sync"));
    if (window.InkTools && InkTools.tools.connector && InkTools.tools.connector.rerouteAll) {
      await InkTools.tools.connector.rerouteAll();
    }
    if (window.InkLpe && InkLpe.reapply) await InkLpe.reapply();
  }

  function drawOverlay() {
    overlay.replaceChildren();
    applyView();
    InkSnap.drawGrid(overlay, svgEl, namedview, scene, view);
    InkSnap.drawGuides(overlay, svgEl, namedview, scene, view);
    pages.forEach((pg, i) => {
      overlay.appendChild(svgEl("rect", {
        x: pg.x, y: pg.y, width: pg.w, height: pg.h,
        fill: "none", stroke: i === 0 ? "#888" : "#4a90d9",
        "stroke-width": 1 / view.scale,
      }));
    });
    if (tool === "node") {
      if (window.InkNode) window.InkNode.draw(overlay, svgEl, view, nodesCache);
      else drawNodes();
    } else if (window.InkSelect && tool === "select") window.InkSelect.draw(overlay, svgEl, view);
    else if (!(window.InkTools && InkTools.owns(tool))) drawSelectionBox();
    if (pen) drawPenPreview();
    if (pencil && pencil.points.length) {
      overlay.appendChild(svgEl("path", {
        d: InkGeom.polylinePath(pencil.points),
        fill: "none", stroke: "#2b6cb0", "stroke-width": 1.5 / view.scale,
      }));
    }
    if (calligraphy && calligraphy.points.length) {
      overlay.appendChild(svgEl("path", {
        d: InkGeom.calligraphyPath(calligraphy.points, calligraphy.width, calligraphy.angle),
        fill: "rgba(27,27,27,0.45)", stroke: "none",
      }));
    }
    if (drag && drag.kind === "draw") drawDraft(drag.start, drag.current, drag.shift);
    if (drag && (drag.kind === "rubber" || drag.kind === "node-rubber")) {
      const x = Math.min(drag.start.x, drag.current.x);
      const y = Math.min(drag.start.y, drag.current.y);
      overlay.appendChild(svgEl("rect", {
        x, y, width: Math.abs(drag.current.x - drag.start.x), height: Math.abs(drag.current.y - drag.start.y),
        fill: "rgba(43,108,176,0.12)", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
      }));
    }
    if (window.InkTools) InkTools.drawOverlay();
    if (drag && drag.kind === "touchpath" && drag.points && drag.points.length > 1) {
      overlay.appendChild(svgEl("path", {
        d: drag.points.map((pt, i) => (i ? "L " : "M ") + pt.x + " " + pt.y).join(" "),
        fill: "none", stroke: "#c0392b", "stroke-width": 1.2 / view.scale,
      }));
    }
    if (measure) {
      overlay.appendChild(svgEl("line", {
        x1: measure.a.x, y1: measure.a.y, x2: measure.b.x, y2: measure.b.y,
        stroke: "#c0392b", "stroke-width": 1.2 / view.scale,
      }));
    }
    if (gradientHandles) {
      overlay.appendChild(svgEl("line", {
        x1: gradientHandles.x1, y1: gradientHandles.y1, x2: gradientHandles.x2, y2: gradientHandles.y2,
        stroke: "#2b6cb0", "stroke-width": 1.2 / view.scale,
      }));
      [["1", gradientHandles.x1, gradientHandles.y1], ["2", gradientHandles.x2, gradientHandles.y2]].forEach(([id, x, y]) => {
        overlay.appendChild(svgEl("circle", {
          class: "handle", "data-grad": id, cx: x, cy: y, r: 5 / view.scale,
          fill: "#fff", stroke: "#2b6cb0",
        }));
      });
    }
    if (namedview._snapMark) {
      const mark = namedview._snapMark;
      const kind = mark.kind || "";
      const r = 5 / view.scale;
      if (/intersect/.test(kind)) {
        overlay.appendChild(svgEl("path", {
          d: `M ${mark.x - r} ${mark.y - r} L ${mark.x + r} ${mark.y + r} M ${mark.x + r} ${mark.y - r} L ${mark.x - r} ${mark.y + r}`,
          stroke: "#e67e22", "stroke-width": 1.4 / view.scale, fill: "none",
        }));
      } else if (/line|path|guide|border|align|tangent|perpendicular/.test(kind)) {
        overlay.appendChild(svgEl("path", {
          d: `M ${mark.x} ${mark.y - r} L ${mark.x + r} ${mark.y} L ${mark.x} ${mark.y + r} L ${mark.x - r} ${mark.y} Z`,
          stroke: "#e67e22", "stroke-width": 1.2 / view.scale, fill: "none",
        }));
      } else if (/corner|node|mid|center|origin/.test(kind)) {
        overlay.appendChild(svgEl("rect", {
          x: mark.x - r, y: mark.y - r, width: r * 2, height: r * 2,
          fill: "none", stroke: "#e67e22", "stroke-width": 1.2 / view.scale,
        }));
      } else {
        overlay.appendChild(svgEl("circle", {
          cx: mark.x, cy: mark.y, r: 4 / view.scale,
          fill: "none", stroke: "#e67e22", "stroke-width": 1.2 / view.scale,
        }));
      }
    }
  }

  function drawSelectionBox() {
    const box = bboxOfSelection();
    if (!box) return;
    overlay.appendChild(svgEl("rect", {
      x: box.x, y: box.y, width: box.w, height: box.h,
      fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / view.scale, "stroke-dasharray": `${4 / view.scale} ${3 / view.scale}`,
    }));
    const hs = 7 / view.scale;
    [["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
      ["n", box.x + box.w / 2, box.y], ["s", box.x + box.w / 2, box.y + box.h],
      ["w", box.x, box.y + box.h / 2], ["e", box.x + box.w, box.y + box.h / 2]].forEach(([name, x, y]) => {
      overlay.appendChild(svgEl("rect", {
        class: "handle", "data-handle": name,
        x: x - hs / 2, y: y - hs / 2, width: hs, height: hs,
        fill: "#fff", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
      }));
    });
    overlay.appendChild(svgEl("circle", {
      class: "handle", "data-handle": "rotate",
      cx: box.x + box.w / 2, cy: box.y - 18 / view.scale, r: 5 / view.scale,
      fill: "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
    }));
  }

  function drawNodes() {
    (nodesCache || []).forEach((n) => {
      if (n.type === "C" || n.type === "Q") {
        overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x1, y2: n.y1, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
        overlay.appendChild(svgEl("circle", {
          class: "handle", "data-node": n.i, "data-handle": "1",
          cx: n.x1, cy: n.y1, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
        }));
      }
      if (n.type === "C") {
        overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x2, y2: n.y2, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
        overlay.appendChild(svgEl("circle", {
          class: "handle", "data-node": n.i, "data-handle": "2",
          cx: n.x2, cy: n.y2, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
        }));
      }
      overlay.appendChild(svgEl("rect", {
        class: "handle", "data-node": n.i,
        x: n.x - 4 / view.scale, y: n.y - 4 / view.scale,
        width: 8 / view.scale, height: 8 / view.scale,
        fill: "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
      }));
    });
  }

  function penPath(points, cursor) {
    if (!points.length) return "";
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const cur = points[i];
      if (prev.hx !== undefined || cur.hx !== undefined) {
        const x1 = prev.hx !== undefined ? prev.hx : prev.x;
        const y1 = prev.hy !== undefined ? prev.hy : prev.y;
        const x2 = cur.ix !== undefined ? cur.ix : cur.x;
        const y2 = cur.iy !== undefined ? cur.iy : cur.y;
        d += ` C ${x1} ${y1} ${x2} ${y2} ${cur.x} ${cur.y}`;
      } else d += ` L ${cur.x} ${cur.y}`;
    }
    if (cursor) d += ` L ${cursor.x} ${cursor.y}`;
    return d;
  }

  function drawPenPreview() {
    if (!pen || !pen.points.length) return;
    overlay.appendChild(svgEl("path", {
      d: penPath(pen.points, pen.cursor),
      fill: "none", stroke: "#2b6cb0", "stroke-width": 1.5 / view.scale,
    }));
  }

  function walkObjects(nodes, fn, depth) {
    (nodes || []).forEach((obj) => {
      fn(obj, depth || 0);
      if (obj.children) walkObjects(obj.children, fn, (depth || 0) + 1);
    });
  }

  function renderLayers() {
    const list = document.getElementById("layer-list");
    if (!list) return;
    list.replaceChildren();
    function addRow(obj, depth) {
      const li = document.createElement("li");
      li.style.paddingLeft = 6 + depth * 12 + "px";
      if (obj.id === state.currentLayer || (state.selection || []).includes(obj.id)) li.classList.add("current");
      const name = document.createElement("span");
      name.textContent = (obj.label || obj.id) + (obj.locked ? " 🔒" : "");
      const eye = document.createElement("button");
      eye.type = "button";
      eye.textContent = obj.visible === false ? "Show" : "Hide";
      eye.addEventListener("click", async (evt) => {
        evt.stopPropagation();
        if (obj.type === "layer") await InkEngine.call("toggleLayer", obj.id);
        else {
          await InkEngine.call("select", obj.id, 0);
          await InkEngine.run("setAttr", "visible", obj.visible === false ? "true" : "false");
        }
        await syncFromEngine();
      });
      const lock = document.createElement("button");
      lock.type = "button";
      lock.textContent = obj.locked ? "Unlock" : "Lock";
      lock.addEventListener("click", async (evt) => {
        evt.stopPropagation();
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.run("setAttr", "locked", obj.locked ? "false" : "true");
        await syncFromEngine();
      });
      li.append(name, eye, lock);
      li.addEventListener("click", async () => {
        if (obj.type === "layer") await InkEngine.call("setCurrentLayer", obj.id);
        else await InkEngine.call("select", obj.id, 0);
        await syncFromEngine();
      });
      li.addEventListener("dblclick", async () => {
        const next = prompt(obj.type === "layer" ? "Layer name" : "Object label", obj.label || obj.id);
        if (!next) return;
        if (obj.type === "layer") await InkEngine.call("renameLayer", obj.id, next);
        else {
          await InkEngine.call("select", obj.id, 0);
          await InkEngine.run("setAttr", "label", next);
        }
        await syncFromEngine();
      });
      list.appendChild(li);
    }
    (state.layers || []).slice().reverse().forEach((layer) => {
      addRow(layer, 0);
      walkObjects(layer.children, (obj, depth) => addRow(obj, depth + 1), 1);
    });
  }

  function toColor(value) {
    if (/^#[0-9a-fA-F]{6}$/.test(value)) return value;
    return "#4f8cc9";
  }

  function renderSelection() {
    const info = document.getElementById("selection-info");
    const objs = selectedObjects();
    if (!objs.length) {
      info.textContent = "Nothing selected.";
      return;
    }
    info.textContent = objs.map((o) => o.id).join(", ");
    const first = objs[0];
    const fill = document.getElementById("fill-color");
    if (fill) {
      if (first.fill && first.fill !== "none" && first.fill[0] === "#") fill.value = toColor(first.fill);
      document.getElementById("fill-none").checked = first.fill === "none";
      const fillFlat = document.getElementById("fill-flat");
      if (fillFlat) fillFlat.checked = first.fill !== "none";
      if (first.stroke && first.stroke !== "none" && first.stroke[0] === "#") document.getElementById("stroke-color").value = toColor(first.stroke);
      document.getElementById("stroke-none").checked = first.stroke === "none";
      document.getElementById("stroke-width").value = first.strokeWidth;
      document.getElementById("opacity").value = first.opacity;
    }
  }

  async function setTool(next) {
    if (tool && tool !== next) lastTool = tool;
    tool = next;
    if (window.InkTools) InkTools.setActive(next);
    document.querySelectorAll(".tool").forEach((btn) => btn.classList.toggle("active", btn.dataset.tool === tool));
    gpuCanvas.className = "tool-" + tool;
    if (tool !== "pen") pen = null;
    if (tool !== "pencil") pencil = null;
    if (tool !== "calligraphy") calligraphy = null;
    if (tool === "node") {
      if (window.InkNode && window.InkNode.syncTarget) await window.InkNode.syncTarget();
      nodesCache = await InkEngine.nodes();
    }
    updateToolControls();
    if (window.InkSelect && window.InkSelect.refreshToolbar) window.InkSelect.refreshToolbar();
    if (window.InkNode && window.InkNode.refreshToolbar) window.InkNode.refreshToolbar();
    paint();
  }

  function updateToolControls() {
    const hints = window.InkToolHints || {};
    const label = document.getElementById("tool-controls-label");
    if (label) label.textContent = hints[tool] || "";
    const show = (id, on) => {
      const el = document.getElementById(id);
      if (el) el.hidden = !on;
    };
    show("shape-sides-wrap", tool === "star");
    show("star-flat-wrap", tool === "star");
    show("pencil-smooth-wrap", tool === "pencil");
    show("calligraphy-wrap", tool === "calligraphy");
    show("spiral-wrap", tool === "spiral");
    show("measure-wrap", tool === "measure");
  }

  function download(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function exportPng() {
    const svg = await InkEngine.saveSvg();
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = state.width;
    c.height = state.height;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    const png = await new Promise((resolve) => c.toBlob(resolve, "image/png"));
    download("drawing.png", png);
    return png;
  }

  async function finishPen(close) {
    if (!pen || pen.points.length < 2) {
      pen = null;
      paint();
      return;
    }
    let d = penPath(pen.points);
    if (close) d += " Z";
    await InkEngine.call("addPath", d);
    if (close) await InkEngine.call("setFill", "#4f8cc9");
    pen = null;
    await syncFromEngine();
  }

  function overlayHandle(evt) {
    const el = document.elementFromPoint(evt.clientX, evt.clientY);
    return el && el.dataset ? el.dataset : {};
  }

  function itemsInBox(a, b) {
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
    const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    return scene.drawList.filter((item) => item.box.x0 >= x0 && item.box.y0 >= y0 && item.box.x1 <= x1 && item.box.y1 <= y1).map((item) => item.id);
  }

  async function applyGradient() {
    if (!gradientHandles || !(state.selection || []).length) return;
    const id = "grad" + Date.now();
    const fill = document.getElementById("fill-color");
    const c1 = (fill && fill.value) || "#4f8cc9";
    const defs = `<defs id="defs1"><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${gradientHandles.x1}" y1="${gradientHandles.y1}" x2="${gradientHandles.x2}" y2="${gradientHandles.y2}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#1b1b1b"/></linearGradient></defs>`;
    await InkEngine.run("setDefs", defs);
    await InkEngine.call("setFill", "url(#" + id + ")");
    await syncFromEngine();
  }

  wrap.addEventListener("pointerdown", (evt) => {
    if (evt.target !== gpuCanvas && evt.target !== wrap) return;
    try { gpuCanvas.setPointerCapture(evt.pointerId); } catch (err) { /* synthetic events may lack a pointer */ }
    const snapshot = {
      clientX: evt.clientX, clientY: evt.clientY, button: evt.button, buttons: evt.buttons,
      shiftKey: evt.shiftKey, altKey: evt.altKey, ctrlKey: evt.ctrlKey, pointerId: evt.pointerId,
    };
    queuePointer(async () => {
      const raw = clientToDoc(snapshot);
      let p = raw;
      const snapped = snap(p);
      namedview._snapMark = snapped.snapped ? snapped : null;
      if (snapped.snapped && InkSnap.snapLabel) setStatus(InkSnap.snapLabel(snapped.kind));
      p = { x: snapped.x, y: snapped.y };
      const pan = tool === "pan" || spaceDown || snapshot.button === 1;
      if (pan) {
        drag = { kind: "pan", x: snapshot.clientX, y: snapshot.clientY, vx: view.x, vy: view.y };
        renderer.interacting = true;
        return;
      }
      const data = overlayHandle(snapshot);
      if (window.InkTools && InkTools.owns(tool)) {
        await InkTools.pointerDown(p, snapshot);
        return;
      }
      const guideHit = InkSnap.hitGuide(raw, namedview, view.scale);
      if (guideHit && !guideHit.locked && (tool === "select" || tool === "node")) {
        drag = { kind: "guide", guide: guideHit, start: raw, rotate: snapshot.shiftKey };
        return;
      }
      if (tool === "select" && window.InkSelect) {
        await window.InkSelect.onDown({
          p, raw, snapshot, data,
          preciseHit: (x, y) => hitSelectable(x, y, snapshot.ctrlKey),
          setDrag: (next) => { drag = next; },
        });
        return;
      }
      if (tool === "select") {
        if (data.handle === "rotate") {
          const box = bboxOfSelection();
          drag = { kind: "rotate", cx: box.x + box.w / 2, cy: box.y + box.h / 2, last: p };
          await InkEngine.call("beginUndo");
          return;
        }
        if (data.handle) {
          const box = bboxOfSelection();
          drag = { kind: "scale", handle: data.handle, box, start: p };
          await InkEngine.call("beginUndo");
          return;
        }
        const id = preciseHit(p.x, p.y);
        if (id) {
          drag = { kind: "move", last: p };
          await InkEngine.call("select", id, snapshot.shiftKey ? 1 : 0);
          await InkEngine.call("beginUndo");
          await syncFromEngine();
        } else {
          drag = { kind: "rubber", start: p, current: p };
          if (!snapshot.shiftKey) await InkEngine.call("clearSelection");
          await syncFromEngine();
        }
        return;
      }
      if (tool === "node" && window.InkNode) {
        await window.InkNode.onDown({
          p, raw, snapshot, data, preciseHit,
          setDrag: (next) => { drag = next; },
        });
        return;
      }
      if (tool === "node") {
        if (data.node !== undefined) {
          drag = { kind: data.handle ? "handle" : "node", node: Number(data.node), handle: Number(data.handle || 0) };
          await InkEngine.call("beginUndo");
          return;
        }
        const id = preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.call("convertToPath");
          await syncFromEngine();
        }
        return;
      }
      if (tool === "pen") {
        if (!pen) pen = { points: [], cursor: p };
        const first = pen.points[0];
        if (first && Math.hypot(p.x - first.x, p.y - first.y) < 8 / view.scale && pen.points.length > 1) {
          await finishPen(true);
          return;
        }
        pen.points.push({ x: p.x, y: p.y });
        drag = { kind: "pen-handle", index: pen.points.length - 1, start: p };
        paint();
        return;
      }
      if (tool === "pencil") {
        pencil = { points: [p] };
        drag = { kind: "pencil" };
        return;
      }
      if (tool === "calligraphy") {
        calligraphy = {
          points: [p],
          width: Number(document.getElementById("calligraphy-width").value) || 12,
          angle: Number(document.getElementById("calligraphy-angle").value) || 30,
        };
        drag = { kind: "calligraphy" };
        return;
      }
      if (tool === "text") {
        const editor = document.getElementById("text-editor");
        const input = document.getElementById("text-input");
        editor.hidden = false;
        editor.style.left = snapshot.clientX - wrap.getBoundingClientRect().left + "px";
        editor.style.top = snapshot.clientY - wrap.getBoundingClientRect().top + "px";
        input.value = "Text";
        textPlace = { x: p.x, y: p.y };
        drag = { kind: "text", x: p.x, y: p.y };
        setTimeout(() => { input.focus(); input.select(); }, 0);
        return;
      }
      if (tool === "zoom") {
        drag = { kind: "zoom-box", start: p, current: p, out: snapshot.shiftKey };
        return;
      }
      if (tool === "measure") {
        measure = { a: p, b: p };
        drag = { kind: "measure" };
        return;
      }
      if (tool === "dropper") {
        const id = preciseHit(clientToDoc(snapshot).x, clientToDoc(snapshot).y);
        if (id) {
          const obj = scene.find(id);
          const color = snapshot.shiftKey ? obj.stroke : obj.fill;
          if (color && color !== "none" && color[0] === "#") {
            if (snapshot.shiftKey) await InkEngine.call("setStroke", color);
            else await InkEngine.call("setFill", color);
            await syncFromEngine();
            setStatus("Picked " + color);
          }
        }
        return;
      }
      if (tool === "paintbucket") {
        const id = preciseHit(p.x, p.y);
        const fill = document.getElementById("fill-color");
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.call("setFill", snapshot.shiftKey ? (fill && fill.value) || "#4f8cc9" : ((fill && fill.value) || "#4f8cc9"));
        } else {
          await InkEngine.call("addRect", p.x - 20, p.y - 20, 40, 40);
        }
        await syncFromEngine();
        return;
      }
      if (tool === "eraser") {
        drag = { kind: "eraser" };
        const id = preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.call("deleteSelection");
          await syncFromEngine();
        }
        return;
      }
      if (tool === "tweak") {
        const id = preciseHit(p.x, p.y);
        if (id) await InkEngine.call("select", id, snapshot.shiftKey ? 1 : 0);
        drag = { kind: "tweak", last: p };
        await InkEngine.call("beginUndo");
        await syncFromEngine();
        return;
      }
      if (tool === "spray") {
        drag = { kind: "spray", last: p };
        await sprayAt(p);
        sprayTimer = setInterval(() => sprayAt(drag && drag.last), 120);
        return;
      }
      if (tool === "connector") {
        const id = preciseHit(p.x, p.y);
        drag = { kind: "connector", start: p, from: id };
        return;
      }
      if (tool === "gradient" || tool === "mesh") {
        const box = bboxOfSelection();
        if (!box) {
          const id = preciseHit(p.x, p.y);
          if (id) {
            await InkEngine.call("select", id, 0);
            await syncFromEngine();
          }
        }
        const b = bboxOfSelection();
        if (b) {
          gradientHandles = { x1: b.x, y1: b.y + b.h / 2, x2: b.x + b.w, y2: b.y + b.h / 2 };
          drag = { kind: "gradient", handle: data.grad || "2" };
          paint();
        }
        return;
      }
      if (tool === "booleans") {
        const id = preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, snapshot.shiftKey ? 1 : 0);
          await syncFromEngine();
        }
        if ((state.selection || []).length >= 2) {
          await InkEngine.call("booleanOp", booleansMode);
          await syncFromEngine();
        }
        return;
      }
      if (tool === "marker") {
        const id = preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.run("setAttr", "marker-end", "url(#Arrow1)");
          const defs = (scene.defs || "") + "";
          if (!defs.includes("Arrow1")) {
            await InkEngine.run("setDefs", '<defs id="defs1"><marker id="Arrow1" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto"><path d="M 0 0 L 10 5 L 0 10 Z" fill="#1b1b1b"/></marker></defs>');
          }
          await syncFromEngine();
          setStatus("Marker applied to the selected object.");
        }
        return;
      }
      if (tool === "lpetool") {
        const id = preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.call("convertToPath");
          await syncFromEngine();
          setStatus("Path selected for a live path effect. Use Path Effects to apply one.");
        }
        return;
      }
      if (tool === "pages") {
        drag = { kind: "draw", start: p, current: p, shift: snapshot.shiftKey, page: true };
        return;
      }
      drag = { kind: "draw", start: p, current: p, shift: snapshot.shiftKey };
    });
  });

  async function sprayAt(p) {
    if (!p || !(state.selection || []).length) return;
    await InkEngine.run("duplicate");
    const dx = (Math.random() - 0.5) * 30;
    const dy = (Math.random() - 0.5) * 30;
    const box = bboxOfSelection();
    if (box) await InkEngine.call("translate", p.x - (box.x + box.w / 2) + dx, p.y - (box.y + box.h / 2) + dy);
    await syncFromEngine();
  }

  wrap.addEventListener("pointermove", async (evt) => {
    let p = clientToDoc(evt);
    const snapped = snap(p);
    namedview._snapMark = snapped.snapped ? snapped : null;
    if (snapped.snapped && InkSnap.snapLabel) setStatus(InkSnap.snapLabel(snapped.kind));
    p = { x: snapped.x, y: snapped.y };
    if (pen) {
      pen.cursor = p;
      if (!drag) paint();
    }
    if (window.InkTools && InkTools.owns(tool) && !spaceDown) {
      await InkTools.pointerMove(p, evt);
      return;
    }
    if (!drag) {
      if (namedview._snapMark) paint();
      return;
    }
    if (drag.kind === "pan") {
      view.x = drag.vx + (evt.clientX - drag.x);
      view.y = drag.vy + (evt.clientY - drag.y);
      queuePaint();
      return;
    }
    const rawMove = clientToDoc(evt);
    if (window.InkSelect && (drag.kind === "move" || drag.kind === "scale" || drag.kind === "rotate" || drag.kind === "skew" || drag.kind === "center" || drag.kind === "rubber" || drag.kind === "touchpath")) {
      if (await window.InkSelect.onMove({ drag, p, raw: rawMove, evt })) return;
    }
    if (window.InkNode && (drag.kind === "node" || drag.kind === "handle" || drag.kind === "segment" || drag.kind === "node-rubber")) {
      if (await window.InkNode.onMove({ drag, p, raw: rawMove, evt })) return;
    }
    if (drag.kind === "move") {
      await InkEngine.call("translate", p.x - drag.last.x, p.y - drag.last.y);
      drag.last = p;
      await syncFromEngine();
      return;
    }
    if (drag.kind === "rubber") {
      drag.current = p;
      paint();
      return;
    }
    if (drag.kind === "scale") {
      if (!drag.base) {
        drag.base = await InkEngine.saveSvg();
        drag.selection = (InkEngine.state().selection || []).join(",");
      }
      await InkEngine.call("loadSvg", drag.base);
      await InkEngine.call("select", drag.selection, 0);
      const box = drag.box;
      let sx = 1, sy = 1, ox = box.x, oy = box.y;
      if (drag.handle.includes("e")) sx = (p.x - box.x) / Math.max(box.w, 0.001);
      if (drag.handle.includes("s")) sy = (p.y - box.y) / Math.max(box.h, 0.001);
      if (drag.handle.includes("w")) {
        sx = (box.x + box.w - p.x) / Math.max(box.w, 0.001);
        ox = box.x + box.w;
      }
      if (drag.handle.includes("n")) {
        sy = (box.y + box.h - p.y) / Math.max(box.h, 0.001);
        oy = box.y + box.h;
      }
      if (evt.shiftKey) {
        const s = Math.max(Math.abs(sx), Math.abs(sy));
        sx = Math.sign(sx || 1) * s;
        sy = Math.sign(sy || 1) * s;
      }
      await InkEngine.call("scale", sx, sy, ox, oy);
      await syncFromEngine();
      return;
    }
    if (drag.kind === "rotate") {
      const a0 = Math.atan2(drag.last.y - drag.cy, drag.last.x - drag.cx);
      const a1 = Math.atan2(p.y - drag.cy, p.x - drag.cx);
      await InkEngine.call("rotate", ((a1 - a0) * 180) / Math.PI, drag.cx, drag.cy);
      drag.last = p;
      await syncFromEngine();
      return;
    }
    if (drag.kind === "node") {
      await InkEngine.call("moveNode", drag.node, p.x, p.y);
      await syncFromEngine();
      return;
    }
    if (drag.kind === "handle") {
      await InkEngine.call("moveHandle", drag.node, drag.handle, p.x, p.y);
      await syncFromEngine();
      return;
    }
    if (drag.kind === "pen-handle") {
      const pt = pen.points[drag.index];
      pt.hx = p.x; pt.hy = p.y;
      pt.ix = pt.x - (p.x - pt.x);
      pt.iy = pt.y - (p.y - pt.y);
      paint();
      return;
    }
    if (drag.kind === "pencil") {
      pencil.points.push(p);
      paint();
      return;
    }
    if (drag.kind === "calligraphy") {
      calligraphy.points.push(p);
      paint();
      return;
    }
    if (drag.kind === "measure") {
      measure.b = p;
      const len = Math.hypot(measure.b.x - measure.a.x, measure.b.y - measure.a.y);
      const readout = document.getElementById("measure-readout");
      if (readout) readout.textContent = len.toFixed(2) + " px";
      paint();
      return;
    }
    if (drag.kind === "tweak") {
      await InkEngine.call("translate", (p.x - drag.last.x) * 0.35, (p.y - drag.last.y) * 0.35);
      drag.last = p;
      await syncFromEngine();
      return;
    }
    if (drag.kind === "spray") {
      drag.last = p;
      return;
    }
    if (drag.kind === "eraser") {
      const id = preciseHit(p.x, p.y);
      if (id) {
        await InkEngine.call("select", id, 0);
        await InkEngine.call("deleteSelection");
        await syncFromEngine();
      }
      return;
    }
    if (drag.kind === "gradient" && gradientHandles) {
      if (drag.handle === "1") {
        gradientHandles.x1 = p.x; gradientHandles.y1 = p.y;
      } else {
        gradientHandles.x2 = p.x; gradientHandles.y2 = p.y;
      }
      paint();
      return;
    }
    if (drag.kind === "guide") {
      if (drag.rotate) {
        const dx = p.x - drag.guide.x, dy = p.y - drag.guide.y;
        const len = Math.hypot(dx, dy) || 1;
        drag.guide.ox = dx / len;
        drag.guide.oy = dy / len;
      } else if (Math.abs(drag.guide.oy) >= Math.abs(drag.guide.ox) && Math.abs(drag.guide.ox) < 1e-6) {
        drag.guide.y = p.y;
      } else if (Math.abs(drag.guide.oy) < 1e-6) {
        drag.guide.x = p.x;
      } else {
        drag.guide.x = p.x;
        drag.guide.y = p.y;
      }
      paint();
      return;
    }
    if (drag.kind === "draw" || drag.kind === "zoom-box" || drag.kind === "connector") {
      drag.current = p;
      drag.shift = evt.shiftKey;
      paint();
    }
  });

  function drawDraft(a, b, shift) {
    let x = Math.min(a.x, b.x);
    let y = Math.min(a.y, b.y);
    let w = Math.abs(b.x - a.x);
    let h = Math.abs(b.y - a.y);
    if (shift && (tool === "rect" || tool === "arc" || tool === "pages")) {
      const s = Math.max(w, h);
      w = h = s;
      x = b.x < a.x ? a.x - s : a.x;
      y = b.y < a.y ? a.y - s : a.y;
    }
    if (tool === "rect" || tool === "pages") overlay.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" }));
    else if (tool === "arc") overlay.appendChild(svgEl("ellipse", { cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" }));
    else if (tool === "star" || tool === "spiral" || tool === "box3d") overlay.appendChild(svgEl("circle", { cx: a.x, cy: a.y, r: Math.hypot(b.x - a.x, b.y - a.y), fill: "none", stroke: "#2b6cb0", "stroke-dasharray": "4 3" }));
    else if (tool === "connector") overlay.appendChild(svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "#2b6cb0" }));
    else if (tool === "zoom") overlay.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "none", stroke: "#2b6cb0" }));
  }

  wrap.addEventListener("pointerup", (evt) => {
    const snapshot = {
      clientX: evt.clientX, clientY: evt.clientY, button: evt.button, buttons: evt.buttons,
      shiftKey: evt.shiftKey, altKey: evt.altKey, ctrlKey: evt.ctrlKey,
    };
    queuePointer(async () => {
      if (window.InkTools && InkTools.owns(tool) && !spaceDown) {
        let pOwned = clientToDoc(snapshot);
        const snappedOwned = snap(pOwned);
        pOwned = { x: snappedOwned.x, y: snappedOwned.y };
        await InkTools.pointerUp(pOwned, snapshot);
        renderer.interacting = false;
        namedview._snapMark = null;
        paint();
        return;
      }
      if (!drag) return;
      let p = clientToDoc(snapshot);
      const snapped = snap(p);
      p = { x: snapped.x, y: snapped.y };
      if (drag.kind === "draw") {
        let x1 = drag.start.x, y1 = drag.start.y, x2 = p.x, y2 = p.y;
        if (snapshot.shiftKey && (tool === "rect" || tool === "arc" || tool === "pages")) {
          const s = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
          x2 = x1 + Math.sign(x2 - x1 || 1) * s;
          y2 = y1 + Math.sign(y2 - y1 || 1) * s;
        }
        const sides = Number(document.getElementById("shape-sides").value) || 5;
        if (tool === "rect") await InkEngine.call("addRect", x1, y1, x2 - x1, y2 - y1);
        if (tool === "arc") await InkEngine.call("addEllipse", (x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2);
        if (tool === "star") {
          const r = Math.hypot(x2 - x1, y2 - y1);
          const flat = document.getElementById("star-flat").checked;
          if (flat) await InkEngine.call("addPolygon", x1, y1, r, sides);
          else await InkEngine.call("addStar", x1, y1, r, r * 0.45, sides);
        }
        if (tool === "spiral") {
          const r = Math.hypot(x2 - x1, y2 - y1);
          const turns = Number(document.getElementById("spiral-turns").value) || 3;
          await InkEngine.run("addFilledPath", InkGeom.spiralPath(x1, y1, r, turns, 0, Math.atan2(y2 - y1, x2 - x1)), "none");
          await InkEngine.call("setFill", "none");
          await InkEngine.call("setStroke", "#1b1b1b");
        }
        if (tool === "box3d") {
          const w = x2 - x1, h = y2 - y1;
          const faces = InkGeom.box3d(Math.min(x1, x2), Math.min(y1, y2), Math.abs(w) || 40, Math.abs(h) || 30, 18, -12);
          const ids = [];
          for (const face of faces) {
            const id = await InkEngine.run("addFilledPath", face.d, face.fill);
            ids.push(id);
          }
          await InkEngine.call("select", ids.join(","), 0);
          await InkEngine.run("group");
        }
        if (tool === "pages" || drag.page) {
          pages.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) });
        }
      }
      if (window.InkSelect && (drag.kind === "move" || drag.kind === "rubber" || drag.kind === "touchpath" || drag.kind === "scale" || drag.kind === "rotate" || drag.kind === "skew" || drag.kind === "center")) {
        await window.InkSelect.onUp({ drag, p, snapshot });
      } else if (drag.kind === "rubber") {
        const ids = itemsInBox(drag.start, p);
        if (ids.length) await InkEngine.call("select", ids.join(","), snapshot.shiftKey ? 1 : 0);
      }
      if (window.InkNode && (drag.kind === "node" || drag.kind === "handle" || drag.kind === "segment" || drag.kind === "node-rubber")) {
        await window.InkNode.onUp({ drag, p, snapshot });
      }
      if (drag.kind === "pencil" && pencil) {
        const eps = Number(document.getElementById("pencil-smooth").value) || 2;
        const pts = InkGeom.rdp(pencil.points, eps);
        if (pts.length >= 2) await InkEngine.call("addPath", InkGeom.polylinePath(pts));
        pencil = null;
      }
      if (drag.kind === "calligraphy" && calligraphy) {
        const d = InkGeom.calligraphyPath(calligraphy.points, calligraphy.width, calligraphy.angle);
        if (d) await InkEngine.run("addFilledPath", d, "#1b1b1b");
        calligraphy = null;
      }
      if (drag.kind === "connector" && drag.current) {
        const d = "M " + drag.start.x + " " + drag.start.y + " L " + drag.current.x + " " + drag.start.y + " L " + drag.current.x + " " + drag.current.y;
        await InkEngine.call("addPath", d);
      }
      if (drag.kind === "zoom-box") {
        if (drag.out) view.scale = Math.max(0.1, view.scale / 1.4);
        else if (drag.current && Math.hypot(drag.current.x - drag.start.x, drag.current.y - drag.start.y) > 4) {
          const w = Math.abs(drag.current.x - drag.start.x);
          const h = Math.abs(drag.current.y - drag.start.y);
          view.scale = Math.min(32, Math.min(wrap.clientWidth / Math.max(w, 1), wrap.clientHeight / Math.max(h, 1)));
          view.x = wrap.clientWidth / 2 - ((drag.start.x + drag.current.x) / 2) * view.scale;
          view.y = wrap.clientHeight / 2 - ((drag.start.y + drag.current.y) / 2) * view.scale;
        } else {
          view.scale = Math.min(32, view.scale * 1.4);
        }
      }
      if (drag.kind === "gradient") await applyGradient();
      if (drag.kind === "guide") {
        const wrapBox = wrap.getBoundingClientRect();
        if (snapshot.clientY < wrapBox.top + 4 || snapshot.clientX < wrapBox.left + 4) {
          namedview.guides = namedview.guides.filter((g) => g.id !== drag.guide.id);
        }
        await saveNamedview();
      }
      if (drag.kind === "move" || drag.kind === "rotate" || drag.kind === "scale" || drag.kind === "skew" || drag.kind === "node" || drag.kind === "handle" || drag.kind === "segment" || drag.kind === "tweak") {
        await InkEngine.call("endUndo");
      }
      if (drag.kind === "spray") clearInterval(sprayTimer);
      const keepText = drag.kind === "text";
      const wasPan = drag.kind === "pan" || drag.kind === "zoom-box";
      if (!keepText) drag = null;
      renderer.interacting = false;
      namedview._snapMark = null;
      if (wasPan) paint();
      else await syncFromEngine();
    });
  });

  wrap.addEventListener("dblclick", async (evt) => {
    if (window.InkTools && InkTools.owns(tool)) {
      InkTools.dblClick(clientToDoc(evt), evt);
      return;
    }
    if (tool === "pen") { finishPen(false); return; }
    const p = clientToDoc(evt);
    const guide = InkSnap.hitGuide(p, namedview, view.scale);
    if (guide) { await InkSnap.editGuide(guide); return; }
    if (tool === "select" && window.InkSelect && window.InkSelect.onDblClick) await window.InkSelect.onDblClick(p);
    if (tool === "node" && window.InkNode && window.InkNode.onDblClick) await window.InkNode.onDblClick(p);
  });
  wrap.addEventListener("contextmenu", (evt) => {
    if (window.InkTools && InkTools.owns(tool) && InkTools.contextMenu(evt)) return;
  });
  wrap.addEventListener("wheel", (evt) => {
    evt.preventDefault();
    if (evt.altKey && tool === "select" && window.InkSelect && window.InkSelect.cycleAt) {
      const p = clientToDoc(evt);
      window.InkSelect.cycleAt(p, evt.deltaY, evt.shiftKey);
      return;
    }
    const factor = evt.deltaY < 0 ? 1.1 : 1 / 1.1;
    const p = clientToDoc(evt);
    view.scale = Math.min(32, Math.max(0.1, view.scale * factor));
    const r = wrap.getBoundingClientRect();
    view.x = evt.clientX - r.left - p.x * view.scale;
    view.y = evt.clientY - r.top - p.y * view.scale;
    renderer.interacting = true;
    paint();
    clearTimeout(gpuCanvas._zoomTimer);
    gpuCanvas._zoomTimer = setTimeout(() => { renderer.interacting = false; paint(); }, 120);
  }, { passive: false });

  async function commitText() {
    const editor = document.getElementById("text-editor");
    const input = document.getElementById("text-input");
    if (editor.hidden) return;
    const text = input.value || "Text";
    const place = textPlace || (drag && drag.kind === "text" ? drag : null);
    if (place) await InkEngine.call("addText", place.x, place.y, text);
    editor.hidden = true;
    drag = null;
    textPlace = null;
    await syncFromEngine();
  }

  document.getElementById("text-input").addEventListener("keydown", async (evt) => {
    if (evt.key === "Enter") {
      evt.preventDefault();
      await commitText();
    }
    if (evt.key === "Escape") {
      document.getElementById("text-editor").hidden = true;
      drag = null;
    }
  });

  document.querySelectorAll(".tool").forEach((btn) => btn.addEventListener("click", () => setTool(btn.dataset.tool)));
  document.getElementById("btn-new").onclick = async () => { pages = [{ x: 0, y: 0, w: 800, h: 600 }]; await InkEngine.call("newDocument", 800, 600); await syncFromEngine(); };
  document.getElementById("btn-open").onclick = () => document.getElementById("file-open").click();
  document.getElementById("file-open").onchange = async (evt) => {
    const file = evt.target.files[0];
    if (!file) return;
    const text = await file.text();
    const ok = await InkEngine.call("loadSvg", text);
    if (!ok) {
      setStatus("Could not open that SVG: " + InkEngine.lastError());
      return;
    }
    await syncFromEngine();
    setStatus("Opened " + file.name);
  };
  document.getElementById("btn-save").onclick = async () => {
    download("drawing.svg", new Blob([await InkEngine.saveSvg()], { type: "image/svg+xml" }));
  };
  document.getElementById("btn-export-png").onclick = () => exportPng().catch(() => setStatus("PNG export failed."));
  document.getElementById("btn-undo").onclick = async () => { await InkEngine.call("undo"); await syncFromEngine(); };
  document.getElementById("btn-redo").onclick = async () => { await InkEngine.call("redo"); await syncFromEngine(); };
  document.getElementById("btn-union").onclick = () => runBool("union");
  document.getElementById("btn-difference").onclick = () => runBool("difference");
  document.getElementById("btn-intersection").onclick = () => runBool("intersection");
  document.getElementById("btn-raise").onclick = async () => { await InkEngine.call("raise"); await syncFromEngine(); };
  document.getElementById("btn-lower").onclick = async () => { await InkEngine.call("lower"); await syncFromEngine(); };
  document.getElementById("btn-front").onclick = async () => { await InkEngine.call("raiseFront"); await syncFromEngine(); };
  document.getElementById("btn-back").onclick = async () => { await InkEngine.call("lowerBack"); await syncFromEngine(); };
  document.getElementById("btn-zoom-in").onclick = () => { view.scale *= 1.2; paint(); };
  document.getElementById("btn-zoom-out").onclick = () => { view.scale /= 1.2; paint(); };
  document.getElementById("btn-zoom-fit").onclick = () => {
    view.scale = Math.min(wrap.clientWidth / (state.width + 80), wrap.clientHeight / (state.height + 80));
    view.x = 40; view.y = 40;
    paint();
  };
  document.getElementById("btn-delete").onclick = async () => { await InkEngine.call("deleteSelection"); await syncFromEngine(); };
  document.getElementById("btn-to-path").onclick = async () => { await InkEngine.call("convertToPath"); await syncFromEngine(); };

  async function runBool(op) {
    setStatus(op + " running…");
    const ok = await InkEngine.call("booleanOp", op);
    if (!ok) {
      setStatus(InkEngine.lastError() || "Boolean operation failed.");
      return;
    }
    await syncFromEngine();
    setStatus(op + " finished.");
  }

  function bindSnapBar() {
    const map = {
      "snap-global": "snapGlobal",
      "snap-grids": "snapGrids",
      "snap-guides": "snapGuides",
      "snap-bbox": "snapBBox",
      "snap-page": "snapPage",
      "snap-nodes": "snapNodes",
      "snap-align": "snapAlign",
      "snap-dist": "snapDistribute",
      "snap-perp": "snapPerp",
      "snap-tang": "snapTang",
      "snap-clip": "snapClip",
      "snap-mask": "snapMask",
      "snap-intersect": "snapPathIntersect",
      "show-grid": "showgrid",
      "show-guides": "showguides",
    };
    Object.entries(map).forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", async () => {
        namedview[key] = el.checked;
        await saveNamedview();
      });
    });
    const gridType = document.getElementById("grid-type");
    const gridSpacing = document.getElementById("grid-spacing");
    if (gridType) {
      gridType.addEventListener("change", async () => {
        if (!namedview.grids[0]) return;
        namedview.grids[0].type = gridType.value;
        namedview.showgrid = true;
        await saveNamedview();
      });
    }
    if (gridSpacing) {
      gridSpacing.addEventListener("change", async () => {
        if (!namedview.grids[0]) return;
        const s = Number(gridSpacing.value) || 10;
        namedview.grids[0].spacingx = s;
        namedview.grids[0].spacingy = s;
        await saveNamedview();
      });
    }
    const gridEditorBtn = document.getElementById("grid-editor-btn");
    if (gridEditorBtn) gridEditorBtn.onclick = () => InkSnap.editGrid();
  }

  function bindRulers() {
    const h = document.getElementById("ruler-h");
    const v = document.getElementById("ruler-v");
    h.addEventListener("pointerdown", (evt) => {
      const p = clientToDoc({ clientX: evt.clientX, clientY: wrap.getBoundingClientRect().top + 2 });
      const guide = { id: "guide" + Date.now(), x: 0, y: p.y, ox: 0, oy: 1, locked: false };
      namedview.guides.push(guide);
      namedview.showguides = true;
      drag = { kind: "guide", axis: "h", guide };
    });
    v.addEventListener("pointerdown", (evt) => {
      const p = clientToDoc({ clientX: wrap.getBoundingClientRect().left + 2, clientY: evt.clientY });
      const guide = { id: "guide" + Date.now(), x: p.x, y: 0, ox: 1, oy: 0, locked: false };
      namedview.guides.push(guide);
      namedview.showguides = true;
      drag = { kind: "guide", axis: "v", guide };
    });
  }

  window.addEventListener("keydown", async (evt) => {
    if (evt.target && evt.target.matches && evt.target.matches("input, textarea, select")) return;
    if (window.InkTools && InkTools.owns(tool) && await InkTools.keyDown(evt)) {
      evt.preventDefault();
      return;
    }
    if (evt.code === "Space") { spaceDown = true; evt.preventDefault(); }
    const ctrl = evt.ctrlKey || evt.metaKey;
    if (!ctrl && !evt.altKey) {
      const k = evt.key;
      if (k === "s" || k === "S" || evt.key === "F1") setTool("select");
      if (k === "n" || k === "N" || evt.key === "F2") setTool("node");
      if (k === "x" || k === "X") setTool("booleans");
      if (k === "r" || k === "R" || evt.key === "F4") setTool("rect");
      if (k === "e" && !evt.shiftKey) setTool("arc");
      if (evt.key === "F5") setTool("arc");
      if (k === "*" || evt.key === "F9" && evt.shiftKey) setTool("star");
      if (evt.key === "F4" && evt.shiftKey) setTool("box3d");
      if (k === "i" || k === "I" || evt.key === "F9") setTool("spiral");
      if ((k === "p" || k === "P") && !evt.shiftKey) setTool("pencil");
      if (evt.key === "F6" && !evt.shiftKey && !ctrl) setTool("pencil");
      if (k === "b" || k === "B" || (evt.key === "F6" && evt.shiftKey)) setTool("pen");
      if (k === "c" || k === "C") setTool("calligraphy");
      if (k === "t" || k === "T" || evt.key === "F8") setTool("text");
      if (k === "g" || k === "G") setTool("gradient");
      if (k === "z" || k === "Z" || evt.key === "F3") setTool("zoom");
      if (k === "m" || k === "M") setTool("measure");
      if (k === "d" || k === "D" || evt.key === "F7") setTool("dropper");
      if (k === "u" || k === "U") setTool("paintbucket");
      if (k === "w" || k === "W") setTool("tweak");
      if (k === "a" || k === "A") setTool("spray");
      if (k === "o" || k === "O") setTool("connector");
      if (evt.shiftKey && (k === "e" || k === "E")) setTool("eraser");
      if (k === "%") {
        namedview.snapGlobal = !namedview.snapGlobal;
        await saveNamedview();
      }
      if (k === "#" || (evt.shiftKey && k === "3")) {
        namedview.showgrid = !namedview.showgrid;
        await saveNamedview();
      }
      if (k === "|" || (evt.shiftKey && k === "\\")) {
        namedview.showguides = !namedview.showguides;
        await saveNamedview();
      }
    }
    if (ctrl && evt.key === "Enter" && window.InkSelect) {
      evt.preventDefault();
      await window.InkSelect.enterGroup();
      return;
    }
    if (ctrl && (evt.key === "Backspace" || evt.key === "Delete") && window.InkSelect) {
      evt.preventDefault();
      await window.InkSelect.exitGroup();
      return;
    }
    if (evt.key === "Delete" || evt.key === "Backspace") { await InkEngine.call("deleteSelection"); await syncFromEngine(); }
    if (ctrl && evt.key.toLowerCase() === "z") {
      evt.preventDefault();
      await InkEngine.call(evt.shiftKey ? "redo" : "undo");
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "y") {
      evt.preventDefault();
      await InkEngine.call("redo");
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "a") {
      evt.preventDefault();
      await InkEngine.run(evt.altKey ? "selectAllLayers" : "selectAll");
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "d") {
      evt.preventDefault();
      await InkEngine.run("duplicate");
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "g") {
      evt.preventDefault();
      await InkEngine.run(evt.shiftKey ? "ungroup" : "group");
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "c") {
      clipboard.svg = await InkEngine.saveSvg();
      clipboard.selection = (state.selection || []).slice();
    }
    if (ctrl && evt.key.toLowerCase() === "x") {
      clipboard.svg = await InkEngine.saveSvg();
      clipboard.selection = (state.selection || []).slice();
      await InkEngine.call("deleteSelection");
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "v") {
      await InkEngine.run("duplicate");
      await InkEngine.call("translate", 10, 10);
      await syncFromEngine();
    }
    if (ctrl && evt.key.toLowerCase() === "s") {
      evt.preventDefault();
      document.getElementById("btn-save").click();
    }
    if (ctrl && evt.key.toLowerCase() === "n") {
      evt.preventDefault();
      document.getElementById("btn-new").click();
    }
    if (ctrl && evt.key.toLowerCase() === "o") {
      evt.preventDefault();
      document.getElementById("btn-open").click();
    }
    if (evt.key === "+" || evt.key === "=") { view.scale *= 1.2; paint(); }
    if (evt.key === "-" || evt.key === "_") { view.scale /= 1.2; paint(); }
    if (evt.key === "5") document.getElementById("btn-zoom-fit").click();
    if (evt.key === "Escape") {
      pen = null;
      await InkEngine.call("clearSelection");
      await syncFromEngine();
    }
    if (evt.key === "Enter" && tool === "pen") finishPen(false);
    if (evt.key === "h" && !ctrl) {
      const box = bboxOfSelection();
      if (box) {
        await InkEngine.call("beginUndo");
        await InkEngine.run("flip", "horizontal");
        await InkEngine.call("endUndo");
        await syncFromEngine();
      }
    }
    if (evt.key === "v" && !ctrl && tool === "select") {
      await InkEngine.run("flip", "vertical");
      await syncFromEngine();
    }
  });
  window.addEventListener("keyup", (evt) => { if (evt.code === "Space") spaceDown = false; });
  window.addEventListener("resize", () => { if (state) paint(); });
  if (window.ResizeObserver) {
    new ResizeObserver(() => { if (state) paint(); }).observe(wrap);
  }

  async function boot() {
    const t0 = performance.now();
    gpu = await CanvasGPU.create(gpuCanvas);
    gpuCanvas = gpu.canvas || document.getElementById("gpu-canvas");
    await InkEngine.ready();
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) await InkEngine.call("loadSvg", saved);
    await syncFromEngine();
    bindSnapBar();
    bindRulers();
    updateToolControls();
    const backend = gpu.kind === "webgpu" ? "WebGPU" : "WebGL2";
    setStatus("Ready on " + backend + ". Draw a shape, or open an SVG file.");
    window.InkBench = {
      backend: gpu.kind,
      startupMs: performance.now() - t0,
      renderer,
      scene,
      view,
      paint,
      syncFromEngine,
      exportPng,
    };
    window.InkEditor = {
      scene, view, state: () => state, namedview: () => namedview,
      setNamedview: (nv) => { namedview = nv; },
      saveNamedview, syncFromEngine, setTool, paint, bboxOfSelection,
      selectedObjects, setStatus, exportPng, runBool, pages: () => pages,
      preciseHit, hitSelectable, clientToDoc, renderer,
      setPages: (next) => { pages = next; },
      clipboard, wrap, overlay, svgEl, preciseHit, clientToDoc, lastTool: () => lastTool,
    };
    if (window.InkTools) {
      InkTools.bind(window.InkEditor);
      InkTools.setActive(tool);
      const zoomIn = document.getElementById("zoom-tool-in");
      if (zoomIn) {
        /* Zoom toolbar buttons are bound by web/js/tools/zoom.js to match toolbar-zoom.ui. */
      }
      const commit = document.getElementById("booleans-commit");
      if (commit) commit.onclick = () => InkTools.tools.booleans && InkTools.tools.booleans.commit && InkTools.tools.booleans.commit();
      const avoid = document.getElementById("connector-avoid");
      if (avoid) avoid.onclick = () => InkTools.tools.connector.avoidSelected();
      const ignore = document.getElementById("connector-ignore");
      if (ignore) ignore.onclick = () => InkTools.tools.connector.ignoreSelected();
    }
    window.dispatchEvent(new Event("ink-ready"));
    if (new URLSearchParams(location.search).has("bench")) {
      const { runBench } = await import("./bench.js");
      await runBench(window.InkBench);
    }
  }

  boot().catch((err) => setStatus(err.message));
})();
