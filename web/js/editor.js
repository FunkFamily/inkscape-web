/* global InkEngine, InkExportFormats, InkExportBrowser */
(function () {
  const canvas = document.getElementById("canvas");
  const scene = document.getElementById("scene");
  const overlay = document.getElementById("overlay");
  const page = document.getElementById("page");
  const statusEl = document.getElementById("status");
  const wrap = document.getElementById("canvas-wrap");

  const view = { x: 40, y: 40, scale: 1 };
  let tool = "select";
  let drag = null;
  let spaceDown = false;
  let pen = null;
  let state = null;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function refresh() {
    state = InkEngine.state();
    render();
    renderLayers();
    renderSelection();
    document.getElementById("btn-undo").disabled = !state.canUndo;
    document.getElementById("btn-redo").disabled = !state.canRedo;
    document.getElementById("zoom-label").textContent = Math.round(view.scale * 100) + "%";
  }

  function applyView() {
    const vbX = -view.x / view.scale;
    const vbY = -view.y / view.scale;
    const vbW = wrap.clientWidth / view.scale;
    const vbH = wrap.clientHeight / view.scale;
    canvas.setAttribute("viewBox", `${vbX} ${vbY} ${vbW} ${vbH}`);
  }

  function clientToDoc(evt) {
    const pt = canvas.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const ctm = canvas.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function svgEl(name, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v !== undefined && v !== null && v !== "") el.setAttribute(k, v);
    }
    return el;
  }

  function drawObject(obj, parent) {
    if (!obj.visible) return;
    if (obj.type === "layer" || obj.type === "group") {
      const g = svgEl("g", { id: obj.id, transform: obj.transform || null });
      parent.appendChild(g);
      (obj.children || []).forEach((child) => drawObject(child, g));
      return;
    }
    if (obj.type === "raw" && obj.raw) {
      const holder = svgEl("g", { "data-raw": obj.id });
      holder.innerHTML = obj.raw;
      parent.appendChild(holder);
      return;
    }
    let el;
    if (obj.type === "text") {
      el = svgEl("text", {
        id: obj.id,
        x: obj.x,
        y: obj.y,
        "font-size": obj.fontSize,
        "font-family": obj.fontFamily,
        fill: obj.fill,
        stroke: obj.stroke === "none" ? "none" : obj.stroke,
        "stroke-width": obj.strokeWidth,
        opacity: obj.opacity,
        transform: obj.transform || null,
      });
      el.textContent = obj.text || "";
    } else {
      el = svgEl("path", {
        id: obj.id,
        d: obj.d,
        fill: obj.fill,
        stroke: obj.stroke,
        "stroke-width": obj.strokeWidth,
        opacity: obj.opacity,
        transform: obj.transform || null,
      });
    }
    el.dataset.id = obj.id;
    parent.appendChild(el);
  }

  function findObject(id, nodes) {
    for (const obj of nodes || []) {
      if (obj.id === id) return obj;
      const child = findObject(id, obj.children);
      if (child) return child;
    }
    return null;
  }

  function selectedObjects() {
    return (state.selection || []).map((id) => findObject(id, state.layers)).filter(Boolean);
  }

  function bboxOfSelection() {
    const ids = state.selection || [];
    if (!ids.length) return null;
    let box = null;
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el || !el.getBBox) return;
      const b = el.getBBox();
      const ctm = el.getCTM();
      const svg = canvas;
      const pts = [
        [b.x, b.y],
        [b.x + b.width, b.y],
        [b.x, b.y + b.height],
        [b.x + b.width, b.y + b.height],
      ].map(([x, y]) => {
        const p = svg.createSVGPoint();
        p.x = x;
        p.y = y;
        const root = p.matrixTransform(ctm);
        return root;
      });
      pts.forEach((p) => {
        if (!box) box = { x: p.x, y: p.y, x2: p.x, y2: p.y };
        box.x = Math.min(box.x, p.x);
        box.y = Math.min(box.y, p.y);
        box.x2 = Math.max(box.x2, p.x);
        box.y2 = Math.max(box.y2, p.y);
      });
    });
    if (!box) return null;
    return { x: box.x, y: box.y, w: box.x2 - box.x, h: box.y2 - box.y };
  }

  function render() {
    page.setAttribute("width", state.width);
    page.setAttribute("height", state.height);
    scene.replaceChildren();
    const saved = InkEngine.saveSvg();
    const defsMatch = saved.match(/<defs[\s\S]*?<\/defs>/i);
    if (defsMatch) {
      const holder = svgEl("g", { "data-defs": "1" });
      holder.innerHTML = defsMatch[0];
      scene.appendChild(holder);
    }
    (state.layers || []).forEach((layer) => drawObject(layer, scene));
    overlay.replaceChildren();
    if (tool === "node") {
      drawNodes();
    } else {
      drawSelectionBox();
    }
    if (pen) drawPenPreview();
    applyView();
  }

  function drawSelectionBox() {
    const box = bboxOfSelection();
    if (!box) return;
    overlay.appendChild(svgEl("rect", {
      x: box.x, y: box.y, width: box.w, height: box.h,
      fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / view.scale, "stroke-dasharray": `${4 / view.scale} ${3 / view.scale}`,
    }));
    const hs = 7 / view.scale;
    const handles = [
      ["nw", box.x, box.y],
      ["ne", box.x + box.w, box.y],
      ["sw", box.x, box.y + box.h],
      ["se", box.x + box.w, box.y + box.h],
    ];
    handles.forEach(([name, x, y]) => {
      overlay.appendChild(svgEl("rect", {
        class: "handle",
        "data-handle": name,
        x: x - hs / 2, y: y - hs / 2, width: hs, height: hs,
        fill: "#fff", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
      }));
    });
    overlay.appendChild(svgEl("circle", {
      class: "handle",
      "data-handle": "rotate",
      cx: box.x + box.w / 2,
      cy: box.y - 18 / view.scale,
      r: 5 / view.scale,
      fill: "#f6c453",
      stroke: "#2b6cb0",
      "stroke-width": 1 / view.scale,
    }));
  }

  function drawNodes() {
    const nodes = InkEngine.nodes();
    nodes.forEach((n) => {
      if (n.type === "C" || n.type === "Q") {
        overlay.appendChild(svgEl("line", {
          x1: n.x, y1: n.y, x2: n.x1, y2: n.y1,
          stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
        }));
        overlay.appendChild(svgEl("circle", {
          class: "handle", "data-node": n.i, "data-handle": "1",
          cx: n.x1, cy: n.y1, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
        }));
      }
      if (n.type === "C") {
        overlay.appendChild(svgEl("line", {
          x1: n.x, y1: n.y, x2: n.x2, y2: n.y2,
          stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
        }));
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

  function drawPenPreview() {
    if (!pen || !pen.points.length) return;
    overlay.appendChild(svgEl("path", {
      d: penPath(pen.points, pen.cursor),
      fill: "none", stroke: "#2b6cb0", "stroke-width": 1.5 / view.scale,
    }));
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
      } else {
        d += ` L ${cur.x} ${cur.y}`;
      }
    }
    if (cursor) d += ` L ${cursor.x} ${cursor.y}`;
    return d;
  }

  function renderLayers() {
    const list = document.getElementById("layer-list");
    list.replaceChildren();
    (state.layers || []).slice().reverse().forEach((layer) => {
      const li = document.createElement("li");
      if (layer.id === state.currentLayer) li.classList.add("current");
      li.dataset.id = layer.id;
      const name = document.createElement("span");
      name.textContent = layer.label || layer.id;
      const eye = document.createElement("button");
      eye.type = "button";
      eye.textContent = layer.visible ? "Hide" : "Show";
      eye.addEventListener("click", (evt) => {
        evt.stopPropagation();
        InkEngine.call("toggleLayer", layer.id);
        refresh();
      });
      li.append(name, eye);
      li.addEventListener("click", () => {
        InkEngine.call("setCurrentLayer", layer.id);
        refresh();
      });
      li.addEventListener("dblclick", () => {
        const next = prompt("Layer name", layer.label || layer.id);
        if (next) {
          InkEngine.call("renameLayer", layer.id, next);
          refresh();
        }
      });
      list.appendChild(li);
    });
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

  function toColor(value) {
    if (/^#[0-9a-fA-F]{6}$/.test(value)) return value;
    return "#4f8cc9";
  }

  function setTool(next) {
    tool = next;
    document.querySelectorAll(".tool").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tool === tool);
    });
    canvas.className = "tool-" + tool;
    if (tool !== "pen") pen = null;
    refresh();
  }

  function hitObject(target) {
    let el = target;
    while (el && el !== canvas) {
      if (el.dataset && el.dataset.id) return el.dataset.id;
      if (el.id && findObject(el.id, state.layers) && el.id !== "page") return el.id;
      el = el.parentNode;
    }
    return null;
  }

  function download(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function fillExportFormats() {
    const select = document.getElementById("export-format");
    const listed = InkExportFormats.listExportFormats().formats;
    select.innerHTML = "";
    for (const format of listed) {
      const option = document.createElement("option");
      option.value = format.id;
      option.textContent = format.available ? format.name : format.name + " (not available yet)";
      option.disabled = !format.available;
      select.appendChild(option);
    }
    updateExportNote();
  }

  function updateExportNote() {
    const id = document.getElementById("export-format").value;
    const format = InkExportFormats.resolveFormat(id);
    const note = document.getElementById("export-note");
    if (!format) {
      note.textContent = "";
      return;
    }
    note.textContent = format.available
      ? (format.note || "This format is made in your browser.")
      : (format.unavailableReason || "Not available yet.");
  }

  function exportOptionsFromDialog() {
    const width = document.getElementById("export-width").value;
    const height = document.getElementById("export-height").value;
    const transparent = document.getElementById("export-transparent").checked;
    return {
      area: document.getElementById("export-area").value,
      dpi: Number(document.getElementById("export-dpi").value) || 96,
      width: width ? Number(width) : undefined,
      height: height ? Number(height) : undefined,
      background: transparent ? undefined : document.getElementById("export-background").value,
      pdfVersion: document.getElementById("export-pdf-version").value,
      bleed: Number(document.getElementById("export-bleed").value) || 0,
      textToPath: document.getElementById("export-text-path").checked ? "paths" : "embed",
    };
  }

  async function exportDrawing() {
    const format = document.getElementById("export-format").value;
    const result = await InkExportBrowser.exportCurrent(InkEngine, format, exportOptionsFromDialog());
    download(result.filename, new Blob([result.bytes], { type: result.mimeType }));
    const extra = result.warnings && result.warnings.length ? " " + result.warnings[0] : "";
    setStatus("Exported " + result.filename + " in this browser." + extra);
    document.getElementById("export-dialog").hidden = true;
  }

  function finishPen(close) {
    if (!pen || pen.points.length < 2) {
      pen = null;
      refresh();
      return;
    }
    let d = penPath(pen.points);
    if (close) d += " Z";
    InkEngine.call("addPath", d);
    if (close) InkEngine.call("setFill", "#4f8cc9");
    pen = null;
    refresh();
  }

  canvas.addEventListener("pointerdown", (evt) => {
    canvas.setPointerCapture(evt.pointerId);
    const p = clientToDoc(evt);
    const pan = tool === "pan" || spaceDown || evt.button === 1;
    if (pan) {
      drag = { kind: "pan", x: evt.clientX, y: evt.clientY, vx: view.x, vy: view.y };
      return;
    }
    if (tool === "select") {
      const handle = evt.target.dataset && evt.target.dataset.handle;
      if (handle === "rotate") {
        const box = bboxOfSelection();
        InkEngine.call("beginUndo");
        drag = { kind: "rotate", cx: box.x + box.w / 2, cy: box.y + box.h / 2, last: p };
        return;
      }
      if (handle) {
        const box = bboxOfSelection();
        InkEngine.call("beginUndo");
        drag = { kind: "scale", handle, box, start: p };
        return;
      }
      const id = hitObject(evt.target);
      if (id) {
        InkEngine.call("select", id, evt.shiftKey ? 1 : 0);
        InkEngine.call("beginUndo");
        drag = { kind: "move", last: p };
        refresh();
      } else {
        InkEngine.call("clearSelection");
        refresh();
      }
      return;
    }
    if (tool === "node") {
      const node = evt.target.dataset && evt.target.dataset.node;
      if (node !== undefined) {
        InkEngine.call("beginUndo");
        drag = {
          kind: evt.target.dataset.handle ? "handle" : "node",
          node: Number(node),
          handle: Number(evt.target.dataset.handle || 0),
        };
        return;
      }
      const id = hitObject(evt.target);
      if (id) {
        InkEngine.call("select", id, 0);
        InkEngine.call("convertToPath");
        refresh();
      }
      return;
    }
    if (tool === "pen") {
      if (!pen) pen = { points: [], cursor: p };
      const first = pen.points[0];
      if (first && Math.hypot(p.x - first.x, p.y - first.y) < 8 / view.scale && pen.points.length > 1) {
        finishPen(true);
        return;
      }
      pen.points.push({ x: p.x, y: p.y });
      drag = { kind: "pen-handle", index: pen.points.length - 1, start: p };
      refresh();
      return;
    }
    if (tool === "text") {
      const editor = document.getElementById("text-editor");
      const input = document.getElementById("text-input");
      editor.hidden = false;
      editor.style.left = evt.clientX - wrap.getBoundingClientRect().left + "px";
      editor.style.top = evt.clientY - wrap.getBoundingClientRect().top + "px";
      input.value = "Text";
      input.focus();
      input.select();
      drag = { kind: "text", x: p.x, y: p.y };
      return;
    }
    drag = { kind: "draw", start: p, current: p };
  });

  canvas.addEventListener("pointermove", (evt) => {
    const p = clientToDoc(evt);
    if (pen) {
      pen.cursor = p;
      if (!drag) render();
    }
    if (!drag) return;
    if (drag.kind === "pan") {
      view.x = drag.vx + (evt.clientX - drag.x);
      view.y = drag.vy + (evt.clientY - drag.y);
      applyView();
      return;
    }
    if (drag.kind === "move") {
      InkEngine.call("translate", p.x - drag.last.x, p.y - drag.last.y);
      drag.last = p;
      refresh();
      return;
    }
    if (drag.kind === "scale") {
      if (!drag.base) {
        drag.base = InkEngine.saveSvg();
        drag.selection = (InkEngine.state().selection || []).join(",");
      }
      InkEngine.call("loadSvg", drag.base);
      InkEngine.call("select", drag.selection, 0);
      const box = drag.box;
      let sx = 1;
      let sy = 1;
      let ox = box.x;
      let oy = box.y;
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
      InkEngine.call("scale", sx, sy, ox, oy);
      refresh();
      return;
    }
    if (drag.kind === "rotate") {
      const a0 = Math.atan2(drag.last.y - drag.cy, drag.last.x - drag.cx);
      const a1 = Math.atan2(p.y - drag.cy, p.x - drag.cx);
      InkEngine.call("rotate", ((a1 - a0) * 180) / Math.PI, drag.cx, drag.cy);
      drag.last = p;
      refresh();
      return;
    }
    if (drag.kind === "node") {
      InkEngine.call("moveNode", drag.node, p.x, p.y);
      refresh();
      return;
    }
    if (drag.kind === "handle") {
      InkEngine.call("moveHandle", drag.node, drag.handle, p.x, p.y);
      refresh();
      return;
    }
    if (drag.kind === "pen-handle") {
      const pt = pen.points[drag.index];
      pt.hx = p.x;
      pt.hy = p.y;
      pt.ix = pt.x - (p.x - pt.x);
      pt.iy = pt.y - (p.y - pt.y);
      render();
      return;
    }
    if (drag.kind === "draw") {
      drag.current = p;
      render();
      drawDraft(drag.start, drag.current, evt.shiftKey);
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
    if (tool === "rect") {
      overlay.appendChild(svgEl("rect", { x, y, width: w, height: h, fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" }));
    } else if (tool === "ellipse") {
      overlay.appendChild(svgEl("ellipse", {
        cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2,
        fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0",
      }));
    } else if (tool === "star" || tool === "polygon") {
      overlay.appendChild(svgEl("circle", {
        cx: a.x, cy: a.y, r: Math.hypot(b.x - a.x, b.y - a.y),
        fill: "none", stroke: "#2b6cb0", "stroke-dasharray": "4 3",
      }));
    }
  }

  canvas.addEventListener("pointerup", (evt) => {
    if (!drag) return;
    const p = clientToDoc(evt);
    if (drag.kind === "draw") {
      let x1 = drag.start.x;
      let y1 = drag.start.y;
      let x2 = p.x;
      let y2 = p.y;
      if (evt.shiftKey) {
        const s = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
        x2 = x1 + Math.sign(x2 - x1 || 1) * s;
        y2 = y1 + Math.sign(y2 - y1 || 1) * s;
      }
      const sides = Number(document.getElementById("shape-sides").value) || 5;
      if (tool === "rect") InkEngine.call("addRect", x1, y1, x2 - x1, y2 - y1);
      if (tool === "ellipse") {
        InkEngine.call("addEllipse", (x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2);
      }
      if (tool === "star") {
        const r = Math.hypot(x2 - x1, y2 - y1);
        InkEngine.call("addStar", x1, y1, r, r * 0.45, sides);
      }
      if (tool === "polygon") {
        const r = Math.hypot(x2 - x1, y2 - y1);
        InkEngine.call("addPolygon", x1, y1, r, sides);
      }
    }
    if (drag.kind === "move" || drag.kind === "rotate" || drag.kind === "scale" || drag.kind === "node" || drag.kind === "handle") {
      InkEngine.call("endUndo");
    }
    drag = null;
    refresh();
  });

  canvas.addEventListener("dblclick", () => {
    if (tool === "pen") finishPen(false);
  });

  canvas.addEventListener("wheel", (evt) => {
    evt.preventDefault();
    const factor = evt.deltaY < 0 ? 1.1 : 1 / 1.1;
    const p = clientToDoc(evt);
    view.scale = Math.min(32, Math.max(0.1, view.scale * factor));
    // Keep the cursor roughly stable.
    view.x = evt.clientX - wrap.getBoundingClientRect().left - p.x * view.scale;
    view.y = evt.clientY - wrap.getBoundingClientRect().top - p.y * view.scale;
    applyView();
    document.getElementById("zoom-label").textContent = Math.round(view.scale * 100) + "%";
    render();
  }, { passive: false });

  document.getElementById("text-input").addEventListener("keydown", (evt) => {
    if (evt.key === "Enter") {
      const text = evt.target.value || "Text";
      if (drag && drag.kind === "text") InkEngine.call("addText", drag.x, drag.y, text);
      document.getElementById("text-editor").hidden = true;
      drag = null;
      refresh();
    }
    if (evt.key === "Escape") {
      document.getElementById("text-editor").hidden = true;
      drag = null;
    }
  });

  document.querySelectorAll(".tool").forEach((btn) => {
    btn.addEventListener("click", () => setTool(btn.dataset.tool));
  });

  document.getElementById("btn-new").onclick = () => {
    InkEngine.call("newDocument", 800, 600);
    refresh();
  };
  document.getElementById("btn-open").onclick = () => document.getElementById("file-open").click();
  document.getElementById("file-open").onchange = async (evt) => {
    const file = evt.target.files[0];
    if (!file) return;
    const text = await file.text();
    if (!InkEngine.call("loadSvg", text)) {
      setStatus("Could not open that SVG: " + InkEngine.lastError());
      return;
    }
    refresh();
    setStatus("Opened " + file.name);
  };
  document.getElementById("btn-save").onclick = () => {
    download("drawing.svg", new Blob([InkEngine.saveSvg()], { type: "image/svg+xml" }));
  };
  document.getElementById("btn-export").onclick = () => {
    fillExportFormats();
    document.getElementById("export-dialog").hidden = false;
  };
  document.getElementById("export-format").onchange = updateExportNote;
  document.getElementById("btn-export-cancel").onclick = () => {
    document.getElementById("export-dialog").hidden = true;
  };
  document.getElementById("btn-export-go").onclick = () => exportDrawing().catch((err) => setStatus(err.message || "Export failed."));
  document.getElementById("btn-undo").onclick = () => { InkEngine.call("undo"); refresh(); };
  document.getElementById("btn-redo").onclick = () => { InkEngine.call("redo"); refresh(); };
  document.getElementById("btn-union").onclick = () => runBool("union");
  document.getElementById("btn-difference").onclick = () => runBool("difference");
  document.getElementById("btn-intersection").onclick = () => runBool("intersection");
  document.getElementById("btn-raise").onclick = () => { InkEngine.call("raise"); refresh(); };
  document.getElementById("btn-lower").onclick = () => { InkEngine.call("lower"); refresh(); };
  document.getElementById("btn-front").onclick = () => { InkEngine.call("raiseFront"); refresh(); };
  document.getElementById("btn-back").onclick = () => { InkEngine.call("lowerBack"); refresh(); };
  document.getElementById("btn-zoom-in").onclick = () => { view.scale *= 1.2; refresh(); };
  document.getElementById("btn-zoom-out").onclick = () => { view.scale /= 1.2; refresh(); };
  document.getElementById("btn-zoom-fit").onclick = () => {
    view.scale = Math.min(wrap.clientWidth / (state.width + 80), wrap.clientHeight / (state.height + 80));
    view.x = 40;
    view.y = 40;
    refresh();
  };
  document.getElementById("btn-layer-add").onclick = () => { InkEngine.call("addLayer", ""); refresh(); };
  document.getElementById("btn-layer-del").onclick = () => { InkEngine.call("deleteLayer", state.currentLayer); refresh(); };
  document.getElementById("btn-delete").onclick = () => { InkEngine.call("deleteSelection"); refresh(); };
  document.getElementById("btn-to-path").onclick = () => { InkEngine.call("convertToPath"); refresh(); };

  function runBool(op) {
    if (!InkEngine.call("booleanOp", op)) {
      setStatus(InkEngine.lastError() || "Boolean operation failed.");
      return;
    }
    refresh();
    setStatus(op + " finished.");
  }

  document.getElementById("fill-color").oninput = (e) => { InkEngine.call("setFill", e.target.value); refresh(); };
  document.getElementById("stroke-color").oninput = (e) => { InkEngine.call("setStroke", e.target.value); refresh(); };
  document.getElementById("fill-none").onchange = (e) => { InkEngine.call("setFill", e.target.checked ? "none" : document.getElementById("fill-color").value); refresh(); };
  document.getElementById("stroke-none").onchange = (e) => { InkEngine.call("setStroke", e.target.checked ? "none" : document.getElementById("stroke-color").value); refresh(); };
  document.getElementById("stroke-width").onchange = (e) => { InkEngine.call("setStrokeWidth", Number(e.target.value)); refresh(); };
  document.getElementById("opacity").onchange = (e) => { InkEngine.call("setOpacity", Number(e.target.value)); refresh(); };

  window.addEventListener("keydown", (evt) => {
    if (evt.target.matches("input, textarea")) return;
    if (evt.code === "Space") { spaceDown = true; evt.preventDefault(); }
    if (evt.key === "v" || evt.key === "V") setTool("select");
    if (evt.key === "n" || evt.key === "N") setTool("node");
    if (evt.key === "r" || evt.key === "R") setTool("rect");
    if (evt.key === "e" || evt.key === "E") setTool("ellipse");
    if (evt.key === "t" || evt.key === "T") setTool("text");
    if (evt.key === "b" || evt.key === "B") setTool("pen");
    if (evt.key === "h" || evt.key === "H") setTool("pan");
    if (evt.key === "Delete" || evt.key === "Backspace") { InkEngine.call("deleteSelection"); refresh(); }
    if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "z") {
      evt.preventDefault();
      InkEngine.call(evt.shiftKey ? "redo" : "undo");
      refresh();
    }
    if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === "y") {
      evt.preventDefault();
      InkEngine.call("redo");
      refresh();
    }
    if (evt.key === "Enter" && tool === "pen") finishPen(false);
    if (evt.key === "Escape") { pen = null; refresh(); }
  });
  window.addEventListener("keyup", (evt) => {
    if (evt.code === "Space") spaceDown = false;
  });
  window.addEventListener("resize", () => { if (state) applyView(); });

  InkEngine.ready().then(() => {
    setStatus("Ready. Draw a shape, or open an SVG file.");
    refresh();
  }).catch((err) => {
    setStatus(err.message);
  });
})();
