/* global InkEngine, SceneGraph, CanvasGPU, TileRenderer, SceneMath */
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
  let state = null;
  let gpu = null;
  let scene = new SceneGraph();
  let renderer = new TileRenderer(scene);
  let nodesCache = [];
  let frameQueued = false;
  let persistTimer = 0;
  let pointerQueue = Promise.resolve();
  const hitCanvas = document.createElement("canvas");
  const hitCtx = hitCanvas.getContext("2d");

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

  function selectedObjects() {
    return (state.selection || []).map((id) => scene.find(id)).filter(Boolean);
  }

  function bboxOfSelection() {
    const ids = state.selection || [];
    if (!ids.length) return null;
    let box = null;
    ids.forEach((id) => {
      const item = scene.drawList.find((d) => d.id === id);
      if (!item) return;
      if (!box) box = { ...item.box };
      else {
        box.x0 = Math.min(box.x0, item.box.x0);
        box.y0 = Math.min(box.y0, item.box.y0);
        box.x1 = Math.max(box.x1, item.box.x1);
        box.y1 = Math.max(box.y1, item.box.y1);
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

  async function syncFromEngine() {
    const changes = InkEngine.changes();
    if (changes) scene.applyChanges(changes);
    state = scene.toState();
    renderLayers();
    renderSelection();
    document.getElementById("btn-undo").disabled = !state.canUndo;
    document.getElementById("btn-redo").disabled = !state.canRedo;
    if (tool === "node") nodesCache = await InkEngine.nodes();
    applyView();
    paint();
    persistSoon();
  }

  function drawOverlay() {
    overlay.replaceChildren();
    applyView();
    if (tool === "node") drawNodes();
    else drawSelectionBox();
    if (pen) drawPenPreview();
    if (drag && drag.kind === "draw") drawDraft(drag.start, drag.current, drag.shift);
  }

  function drawSelectionBox() {
    const box = bboxOfSelection();
    if (!box) return;
    overlay.appendChild(svgEl("rect", {
      x: box.x, y: box.y, width: box.w, height: box.h,
      fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / view.scale, "stroke-dasharray": `${4 / view.scale} ${3 / view.scale}`,
    }));
    const hs = 7 / view.scale;
    [["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h]].forEach(([name, x, y]) => {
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

  function renderLayers() {
    const list = document.getElementById("layer-list");
    list.replaceChildren();
    (state.layers || []).slice().reverse().forEach((layer) => {
      const li = document.createElement("li");
      if (layer.id === state.currentLayer) li.classList.add("current");
      const name = document.createElement("span");
      name.textContent = layer.label || layer.id;
      const eye = document.createElement("button");
      eye.type = "button";
      eye.textContent = layer.visible ? "Hide" : "Show";
      eye.addEventListener("click", async (evt) => {
        evt.stopPropagation();
        await InkEngine.call("toggleLayer", layer.id);
        await syncFromEngine();
      });
      li.append(name, eye);
      li.addEventListener("click", async () => {
        await InkEngine.call("setCurrentLayer", layer.id);
        await syncFromEngine();
      });
      li.addEventListener("dblclick", async () => {
        const next = prompt("Layer name", layer.label || layer.id);
        if (next) {
          await InkEngine.call("renameLayer", layer.id, next);
          await syncFromEngine();
        }
      });
      list.appendChild(li);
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
    if (first.fill && first.fill !== "none") document.getElementById("fill-color").value = toColor(first.fill);
    document.getElementById("fill-none").checked = first.fill === "none";
    if (first.stroke && first.stroke !== "none") document.getElementById("stroke-color").value = toColor(first.stroke);
    document.getElementById("stroke-none").checked = first.stroke === "none";
    document.getElementById("stroke-width").value = first.strokeWidth;
    document.getElementById("opacity").value = first.opacity;
  }

  async function setTool(next) {
    tool = next;
    document.querySelectorAll(".tool").forEach((btn) => btn.classList.toggle("active", btn.dataset.tool === tool));
    gpuCanvas.className = "tool-" + tool;
    if (tool !== "pen") pen = null;
    if (tool === "node") nodesCache = await InkEngine.nodes();
    paint();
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

  wrap.addEventListener("pointerdown", (evt) => {
    if (evt.target !== gpuCanvas && evt.target !== wrap) return;
    gpuCanvas.setPointerCapture(evt.pointerId);
    const snapshot = {
      clientX: evt.clientX,
      clientY: evt.clientY,
      button: evt.button,
      shiftKey: evt.shiftKey,
      pointerId: evt.pointerId,
    };
    queuePointer(async () => {
      const p = clientToDoc(snapshot);
      const pan = tool === "pan" || spaceDown || snapshot.button === 1;
      if (pan) {
        drag = { kind: "pan", x: snapshot.clientX, y: snapshot.clientY, vx: view.x, vy: view.y };
        renderer.interacting = true;
        return;
      }
      const data = overlayHandle(snapshot);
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
          await InkEngine.call("clearSelection");
          await syncFromEngine();
        }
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
      if (tool === "text") {
        const editor = document.getElementById("text-editor");
        const input = document.getElementById("text-input");
        editor.hidden = false;
        editor.style.left = snapshot.clientX - wrap.getBoundingClientRect().left + "px";
        editor.style.top = snapshot.clientY - wrap.getBoundingClientRect().top + "px";
        input.value = "Text";
        input.focus();
        input.select();
        drag = { kind: "text", x: p.x, y: p.y };
        return;
      }
      drag = { kind: "draw", start: p, current: p, shift: snapshot.shiftKey };
    });
  });

  wrap.addEventListener("pointermove", async (evt) => {
    const p = clientToDoc(evt);
    if (pen) {
      pen.cursor = p;
      if (!drag) paint();
    }
    if (!drag) return;
    if (drag.kind === "pan") {
      view.x = drag.vx + (evt.clientX - drag.x);
      view.y = drag.vy + (evt.clientY - drag.y);
      queuePaint();
      return;
    }
    if (drag.kind === "move") {
      await InkEngine.call("translate", p.x - drag.last.x, p.y - drag.last.y);
      drag.last = p;
      await syncFromEngine();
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
    if (drag.kind === "draw") {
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
    if (shift) {
      const s = Math.max(w, h);
      w = h = s;
      x = b.x < a.x ? a.x - s : a.x;
      y = b.y < a.y ? a.y - s : a.y;
    }
    if (tool === "rect") overlay.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" }));
    else if (tool === "ellipse") overlay.appendChild(svgEl("ellipse", { cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2, fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" }));
    else if (tool === "star" || tool === "polygon") overlay.appendChild(svgEl("circle", { cx: a.x, cy: a.y, r: Math.hypot(b.x - a.x, b.y - a.y), fill: "none", stroke: "#2b6cb0", "stroke-dasharray": "4 3" }));
  }

  wrap.addEventListener("pointerup", (evt) => {
    const snapshot = { clientX: evt.clientX, clientY: evt.clientY, shiftKey: evt.shiftKey };
    queuePointer(async () => {
      if (!drag) return;
      const p = clientToDoc(snapshot);
      if (drag.kind === "draw") {
        let x1 = drag.start.x, y1 = drag.start.y, x2 = p.x, y2 = p.y;
        if (snapshot.shiftKey) {
          const s = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
          x2 = x1 + Math.sign(x2 - x1 || 1) * s;
          y2 = y1 + Math.sign(y2 - y1 || 1) * s;
        }
        const sides = Number(document.getElementById("shape-sides").value) || 5;
        if (tool === "rect") await InkEngine.call("addRect", x1, y1, x2 - x1, y2 - y1);
        if (tool === "ellipse") await InkEngine.call("addEllipse", (x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2);
        if (tool === "star") {
          const r = Math.hypot(x2 - x1, y2 - y1);
          await InkEngine.call("addStar", x1, y1, r, r * 0.45, sides);
        }
        if (tool === "polygon") {
          const r = Math.hypot(x2 - x1, y2 - y1);
          await InkEngine.call("addPolygon", x1, y1, r, sides);
        }
      }
      if (drag.kind === "move" || drag.kind === "rotate" || drag.kind === "scale" || drag.kind === "node" || drag.kind === "handle") {
        await InkEngine.call("endUndo");
      }
      const wasPan = drag.kind === "pan";
      drag = null;
      renderer.interacting = false;
      if (wasPan) paint();
      else await syncFromEngine();
    });
  });

  wrap.addEventListener("dblclick", () => { if (tool === "pen") finishPen(false); });
  wrap.addEventListener("wheel", (evt) => {
    evt.preventDefault();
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

  document.getElementById("text-input").addEventListener("keydown", async (evt) => {
    if (evt.key === "Enter") {
      const text = evt.target.value || "Text";
      if (drag && drag.kind === "text") await InkEngine.call("addText", drag.x, drag.y, text);
      document.getElementById("text-editor").hidden = true;
      drag = null;
      await syncFromEngine();
    }
    if (evt.key === "Escape") {
      document.getElementById("text-editor").hidden = true;
      drag = null;
    }
  });

  document.querySelectorAll(".tool").forEach((btn) => btn.addEventListener("click", () => setTool(btn.dataset.tool)));
  document.getElementById("btn-new").onclick = async () => { await InkEngine.call("newDocument", 800, 600); await syncFromEngine(); };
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
  document.getElementById("btn-layer-add").onclick = async () => { await InkEngine.call("addLayer", ""); await syncFromEngine(); };
  document.getElementById("btn-layer-del").onclick = async () => { await InkEngine.call("deleteLayer", state.currentLayer); await syncFromEngine(); };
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

  document.getElementById("fill-color").oninput = async (e) => { await InkEngine.call("setFill", e.target.value); await syncFromEngine(); };
  document.getElementById("stroke-color").oninput = async (e) => { await InkEngine.call("setStroke", e.target.value); await syncFromEngine(); };
  document.getElementById("fill-none").onchange = async (e) => { await InkEngine.call("setFill", e.target.checked ? "none" : document.getElementById("fill-color").value); await syncFromEngine(); };
  document.getElementById("stroke-none").onchange = async (e) => { await InkEngine.call("setStroke", e.target.checked ? "none" : document.getElementById("stroke-color").value); await syncFromEngine(); };
  document.getElementById("stroke-width").onchange = async (e) => { await InkEngine.call("setStrokeWidth", Number(e.target.value)); await syncFromEngine(); };
  document.getElementById("opacity").onchange = async (e) => { await InkEngine.call("setOpacity", Number(e.target.value)); await syncFromEngine(); };

  window.addEventListener("keydown", async (evt) => {
    if (evt.target.matches("input, textarea, select")) return;
    if (evt.code === "Space") { spaceDown = true; evt.preventDefault(); }
    const chord = evt.ctrlKey || evt.metaKey || evt.altKey;
    if (!chord) {
      if (evt.key === "v" || evt.key === "V") setTool("select");
      if (evt.key === "n" || evt.key === "N") setTool("node");
      if (evt.key === "r" || evt.key === "R") setTool("rect");
      if (evt.key === "e" || evt.key === "E") setTool("ellipse");
      if (evt.key === "t" || evt.key === "T") setTool("text");
      if (evt.key === "b" || evt.key === "B") setTool("pen");
      if (evt.key === "h" || evt.key === "H") setTool("pan");
    }
    if (evt.key === "Delete" || evt.key === "Backspace") { await InkEngine.call("deleteSelection"); await syncFromEngine(); }
    if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "z") {
      evt.preventDefault();
      await InkEngine.call(evt.shiftKey ? "redo" : "undo");
      await syncFromEngine();
    }
    if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "y") {
      evt.preventDefault();
      await InkEngine.call("redo");
      await syncFromEngine();
    }
    if (evt.key === "Enter" && tool === "pen") finishPen(false);
    if (evt.key === "Escape") { pen = null; paint(); }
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
    if (new URLSearchParams(location.search).has("bench")) {
      const { runBench } = await import("./bench.js");
      await runBench(window.InkBench);
    }
  }

  boot().catch((err) => setStatus(err.message));
})();
