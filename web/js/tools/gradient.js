/* SPDX-License-Identifier: GPL-3.0-or-later
 * Gradient tool. Matches Inkscape src/ui/tools/gradient-tool.cpp and
 * sp_gradient_reset_to_userspace in src/gradient-chemistry.cpp:
 * drag creates a user-space gradient on the selection, double-click creates the
 * default bbox gradient, double-click on the line adds a stop, handles move
 * endpoints and stops, Ctrl snaps the angle to 15°, Shift+R reverses, Insert
 * adds a stop, Delete removes the selected stop.
 */
(function () {
  const T = window.InkTools;
  let handles = null;
  let dragKind = null;
  let origin = null;
  let creating = false;
  let selectedStop = 0;
  let lastPoint = null;

  function type() {
    const el = document.querySelector('input[name="gradient-new-type"]:checked');
    return (el && el.value) || "linear";
  }
  function target() {
    const el = document.querySelector('input[name="gradient-target"]:checked');
    return (el && el.value) || "fill";
  }
  function spread() {
    const el = document.getElementById("gradient-spread");
    return (el && el.value) || "pad";
  }
  function linked() {
    return T.checked("gradient-linked", false);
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

  function defaultStops(c1, c2) {
    return [
      { o: 0, c: c1 || T.fillColor(), a: 1 },
      { o: 1, c: c2 || "#000000", a: 1 },
    ];
  }

  function stopXml(stops) {
    return stops.map((s) =>
      '<stop offset="' + s.o + '" stop-color="' + s.c + '"' +
      (s.a != null && s.a < 1 ? ' stop-opacity="' + s.a + '"' : "") + "/>"
    ).join("");
  }

  function lerpColor(a, b, t) {
    const ca = T.parseHex(a) || { r: 0, g: 0, b: 0, a: 1 };
    const cb = T.parseHex(b) || { r: 0, g: 0, b: 0, a: 1 };
    return T.toHex({
      r: ca.r + (cb.r - ca.r) * t,
      g: ca.g + (cb.g - ca.g) * t,
      b: ca.b + (cb.b - ca.b) * t,
      a: 1,
    });
  }

  function colorAt(stops, t) {
    if (!stops.length) return "#000000";
    if (t <= stops[0].o) return stops[0].c;
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i].o) {
        const span = stops[i].o - stops[i - 1].o || 1;
        return lerpColor(stops[i - 1].c, stops[i].c, (t - stops[i - 1].o) / span);
      }
    }
    return stops[stops.length - 1].c;
  }

  function gradientBlock(g) {
    const stops = g.vectorId ? "" : stopXml(g.stops || defaultStops(g.c1, g.c2));
    const href = g.vectorId ? ' href="#' + g.vectorId + '" xlink:href="#' + g.vectorId + '"' : "";
    const spreadAttr = g.spread && g.spread !== "pad" ? ' spreadMethod="' + g.spread + '"' : "";
    if (g.type === "radial") {
      const r = g.r || Math.hypot(g.x2 - g.x1, g.y2 - g.y1) || 1;
      const fx = g.fx == null ? g.x1 : g.fx;
      const fy = g.fy == null ? g.y1 : g.fy;
      const xf = g.transform ? ' gradientTransform="' + g.transform + '"' : "";
      return '<radialGradient id="' + g.id + '" gradientUnits="userSpaceOnUse" cx="' + g.x1 +
        '" cy="' + g.y1 + '" r="' + r + '" fx="' + fx + '" fy="' + fy + '"' + spreadAttr + xf + href + ">" +
        stops + "</radialGradient>";
    }
    return '<linearGradient id="' + g.id + '" gradientUnits="userSpaceOnUse" x1="' + g.x1 +
      '" y1="' + g.y1 + '" x2="' + g.x2 + '" y2="' + g.y2 + '"' + spreadAttr + href + ">" +
      stops + "</linearGradient>";
  }

  function vectorBlock(g) {
    const tag = g.type === "radial" ? "radialGradient" : "linearGradient";
    return "<" + tag + ' id="' + g.vectorId + '">' + stopXml(g.stops || defaultStops(g.c1, g.c2)) + "</" + tag + ">";
  }

  function replaceDef(defs, id, block) {
    const re = new RegExp("<(linear|radial)Gradient[^>]*id=\"" + id + "\"[\\s\\S]*?</\\1Gradient>");
    defs = defs.replace(re, "");
    if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
    return defs.replace(/<\/defs>/, block + "</defs>");
  }

  async function writeOne(g) {
    const id = g.id || ("gradient" + Date.now() + Math.random().toString(16).slice(2, 6));
    g.id = id;
    if (!g.vectorId) g.vectorId = g.id + "v";
    if (!g.stops || !g.stops.length) g.stops = defaultStops(g.c1, g.c2);
    g.spread = g.spread || spread();
    let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
    defs = replaceDef(defs, g.vectorId, vectorBlock(g));
    defs = replaceDef(defs, id, gradientBlock(g));
    await InkEngine.run("setDefs", defs);
    if (target() === "stroke") await InkEngine.call("setStroke", "url(#" + id + ")");
    else await InkEngine.call("setFill", "url(#" + id + ")");
  }

  async function writeGradient(g) {
    const h = T.api();
    const objs = h.selectedObjects();
    if (!objs.length) {
      h.setStatus("Select objects on which to create gradient.");
      return;
    }
    const ids = objs.map((o) => o.id);
    if (!g.stops || !g.stops.length) g.stops = defaultStops(g.c1 || currentFill(objs[0]), g.c2);
    if (!g.id && (linked() || ids.length > 1)) {
      const shared = linked() ? ("gradient" + Date.now() + "shared") : null;
      let last = null;
      for (let i = 0; i < objs.length; i++) {
        await InkEngine.call("select", objs[i].id, 0);
        await h.syncFromEngine();
        const box = h.bboxOfSelection() || { x: g.x1, y: g.y1, w: (g.x2 - g.x1) || 1, h: 1 };
        const placed = bboxGradient(box, g.type || type(), currentFill(objs[i]));
        const copy = {
          ...placed,
          id: "gradient" + Date.now() + i,
          vectorId: shared || ("gradient" + Date.now() + i + "v"),
          stops: (shared ? g.stops : defaultStops(currentFill(objs[i]), "#000000")).map((s) => ({ ...s })),
          spread: g.spread || spread(),
        };
        await writeOne(copy);
        last = copy;
      }
      await InkEngine.call("select", ids.join(","), 0);
      await h.syncFromEngine();
      handles = last;
      syncToolbar();
      return;
    }
    await writeOne(g);
    await h.syncFromEngine();
    handles = g;
    syncToolbar();
  }

  function parseGradient(defs, id) {
    if (!defs || !id) return null;
    const lin = defs.match(new RegExp("<linearGradient[^>]*id=\"" + id + "\"[\\s\\S]*?</linearGradient>"));
    const rad = defs.match(new RegExp("<radialGradient[^>]*id=\"" + id + "\"[\\s\\S]*?</radialGradient>"));
    const block = lin || rad;
    if (!block) return null;
    const attr = (name, fallback) => {
      const m = new RegExp(name + "=\"([^\"]+)\"").exec(block[0]);
      return m ? m[1] : fallback;
    };
    let stops = T.parseStops(block[0]);
    const href = /(?:xlink:)?href="#([^"]+)"/.exec(block[0]);
    if ((!stops || !stops.length) && href) {
      const linkedBlock = defs.match(new RegExp("<(?:linear|radial)Gradient[^>]*id=\"" + href[1] + "\"[\\s\\S]*?</(?:linear|radial)Gradient>"));
      if (linkedBlock) stops = T.parseStops(linkedBlock[0]);
    }
    const vectorId = href ? href[1] : null;
    if (rad) {
      const cx = Number(attr("cx", 0));
      const cy = Number(attr("cy", 0));
      const r = Number(attr("r", 1));
      return {
        id, type: "radial", x1: cx, y1: cy, x2: cx + r, y2: cy, r,
        fx: Number(attr("fx", cx)), fy: Number(attr("fy", cy)),
        transform: attr("gradientTransform", ""),
        spread: attr("spreadMethod", "pad"),
        vectorId,
        stops,
      };
    }
    return {
      id, type: "linear",
      x1: Number(attr("x1", 0)), y1: Number(attr("y1", 0)),
      x2: Number(attr("x2", 1)), y2: Number(attr("y2", 0)),
      spread: attr("spreadMethod", "pad"),
      vectorId,
      stops,
    };
  }

  async function loadFromSelection() {
    const h = T.api();
    const obj = h.selectedObjects()[0];
    if (!obj) return;
    const paint = target() === "stroke" ? obj.stroke : obj.fill;
    const m = paint && /^url\(#([^)]+)\)$/.exec(paint);
    if (!m) return;
    const defs = (await InkEngine.query("defs")) || h.scene.defs || "";
    const g = parseGradient(defs, m[1]);
    if (g) {
      handles = g;
      selectedStop = 0;
      syncToolbar();
      h.paint();
    }
  }

  function bboxGradient(box, kind, c1) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    if (kind === "radial") {
      const r = box.w / 2 || 1;
      const sy = box.w ? box.h / box.w : 1;
      return {
        type: "radial",
        x1: cx, y1: cy, x2: cx + r, y2: cy, r,
        fx: cx, fy: cy,
        transform: "matrix(1 0 0 " + sy + " 0 " + (cy * (1 - sy)) + ")",
        c1, c2: "#000000",
        stops: defaultStops(c1, "#000000"),
      };
    }
    return {
      type: "linear",
      x1: box.x, y1: cy, x2: box.x + box.w, y2: cy,
      c1, c2: "#000000",
      stops: defaultStops(c1, "#000000"),
    };
  }

  async function defaultGradient() {
    const h = T.api();
    const box = h.bboxOfSelection();
    if (!box) {
      h.setStatus("Select objects on which to create gradient.");
      return;
    }
    const g = bboxGradient(box, type(), currentFill(h.selectedObjects()[0]));
    await writeGradient(g);
  }

  function projectOffset(p) {
    if (!handles) return 0;
    if (handles.type === "radial") {
      const r = handles.r || T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 }) || 1;
      return Math.max(0, Math.min(1, T.dist(p, { x: handles.x1, y: handles.y1 }) / r));
    }
    const dx = handles.x2 - handles.x1;
    const dy = handles.y2 - handles.y1;
    const len2 = dx * dx + dy * dy || 1;
    return Math.max(0, Math.min(1, ((p.x - handles.x1) * dx + (p.y - handles.y1) * dy) / len2));
  }

  function pointOnGradient(t) {
    if (!handles) return { x: 0, y: 0 };
    if (handles.type === "radial") {
      const r = (handles.r || T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 })) * t;
      return { x: handles.x1 + r, y: handles.y1 };
    }
    return {
      x: handles.x1 + (handles.x2 - handles.x1) * t,
      y: handles.y1 + (handles.y2 - handles.y1) * t,
    };
  }

  function distToLine(p) {
    if (!handles) return Infinity;
    if (handles.type === "radial") {
      return Math.abs(T.dist(p, { x: handles.x1, y: handles.y1 }) -
        (handles.r || T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 })));
    }
    const t = projectOffset(p);
    return T.dist(p, pointOnGradient(t));
  }

  function hitHandle(p) {
    if (!handles) return null;
    const tol = 8 / T.api().view.scale;
    if (handles.stops) {
      for (let i = 0; i < handles.stops.length; i++) {
        if (i === 0 || i === handles.stops.length - 1) continue;
        if (T.dist(p, pointOnGradient(handles.stops[i].o)) <= tol) return { kind: "stop", i };
      }
    }
    if (handles.type === "radial") {
      if (T.dist(p, { x: handles.fx == null ? handles.x1 : handles.fx, y: handles.fy == null ? handles.y1 : handles.fy }) <= tol) {
        return { kind: "focus" };
      }
      if (T.dist(p, { x: handles.x1, y: handles.y1 }) <= tol) return { kind: "1" };
      if (T.dist(p, { x: handles.x2, y: handles.y2 }) <= tol) return { kind: "2" };
      const r = handles.r || T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 });
      if (T.dist(p, { x: handles.x1, y: handles.y1 + r }) <= tol) return { kind: "r2" };
      return null;
    }
    if (T.dist(p, { x: handles.x1, y: handles.y1 }) <= tol) return { kind: "1" };
    if (T.dist(p, { x: handles.x2, y: handles.y2 }) <= tol) return { kind: "2" };
    return null;
  }

  async function addStopAt(p) {
    if (!handles) return;
    const t = projectOffset(p);
    const stops = (handles.stops || defaultStops(handles.c1, handles.c2)).slice();
    stops.push({ o: t, c: colorAt(stops, t), a: 1 });
    stops.sort((a, b) => a.o - b.o);
    handles.stops = stops;
    selectedStop = stops.findIndex((s) => s.o === t);
    await writeGradient(handles);
  }

  async function addStopBetween() {
    if (!handles) return;
    const stops = (handles.stops || defaultStops()).slice();
    const i = Math.max(0, Math.min(stops.length - 2, selectedStop));
    const a = stops[i];
    const b = stops[i + 1] || stops[stops.length - 1];
    const t = (a.o + b.o) / 2;
    stops.push({ o: t, c: lerpColor(a.c, b.c, 0.5), a: 1 });
    stops.sort((x, y) => x.o - y.o);
    handles.stops = stops;
    selectedStop = stops.findIndex((s) => s.o === t);
    await writeGradient(handles);
  }

  async function deleteSelectedStop() {
    if (!handles || !handles.stops || handles.stops.length <= 2) return;
    if (selectedStop <= 0 || selectedStop >= handles.stops.length - 1) return;
    handles.stops.splice(selectedStop, 1);
    selectedStop = Math.max(0, selectedStop - 1);
    await writeGradient(handles);
  }

  async function reverseGradient() {
    if (!handles) return;
    const stops = (handles.stops || defaultStops()).map((s) => ({ ...s, o: 1 - s.o })).reverse();
    handles.stops = stops;
    await writeGradient(handles);
  }

  function syncToolbar() {
    const list = document.getElementById("gradient-stop-list");
    const offset = document.getElementById("gradient-stop-offset");
    const color = document.getElementById("gradient-stop-color");
    const spreadEl = document.getElementById("gradient-spread");
    if (spreadEl && handles && handles.spread) spreadEl.value = handles.spread;
    if (!list) return;
    list.innerHTML = "";
    const stops = (handles && handles.stops) || [];
    stops.forEach((s, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = (i + 1) + "  " + s.o.toFixed(2);
      list.appendChild(opt);
    });
    list.value = String(selectedStop);
    if (offset && stops[selectedStop]) offset.value = stops[selectedStop].o.toFixed(2);
    if (color && stops[selectedStop] && stops[selectedStop].c[0] === "#") color.value = stops[selectedStop].c;
  }

  function bindToolbar() {
    const reverse = document.getElementById("gradient-reverse");
    const add = document.getElementById("gradient-add-stop");
    const del = document.getElementById("gradient-del-stop");
    const list = document.getElementById("gradient-stop-list");
    const offset = document.getElementById("gradient-stop-offset");
    const color = document.getElementById("gradient-stop-color");
    const spreadEl = document.getElementById("gradient-spread");
    if (reverse && !reverse._bound) {
      reverse._bound = true;
      reverse.onclick = () => reverseGradient();
      add.onclick = () => addStopBetween();
      del.onclick = () => deleteSelectedStop();
      list.onchange = () => { selectedStop = Number(list.value) || 0; syncToolbar(); T.api().paint(); };
      offset.onchange = async () => {
        if (!handles || !handles.stops || !handles.stops[selectedStop]) return;
        if (selectedStop === 0 || selectedStop === handles.stops.length - 1) return;
        handles.stops[selectedStop].o = Math.max(0, Math.min(1, Number(offset.value) || 0));
        handles.stops.sort((a, b) => a.o - b.o);
        await writeGradient(handles);
      };
      color.onchange = async () => {
        if (!handles || !handles.stops || !handles.stops[selectedStop]) return;
        handles.stops[selectedStop].c = color.value;
        await writeGradient(handles);
      };
      spreadEl.onchange = async () => {
        if (!handles) return;
        handles.spread = spreadEl.value;
        await writeGradient(handles);
      };
    }
  }

  T.register("gradient", {
    hint: "Drag or double click to create a gradient on selected objects, drag handles to adjust gradients.",
    async activate() {
      handles = null;
      bindToolbar();
      await loadFromSelection();
    },
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      lastPoint = { x: p.x, y: p.y };
      const h = T.api();
      const handle = hitHandle(p);
      if (handle) {
        dragKind = handle;
        if (handle.kind === "stop") selectedStop = handle.i;
        syncToolbar();
        return;
      }
      const id = h.preciseHit(p.x, p.y);
      if (id && !(h.state().selection || []).includes(id) && !snap.ctrlKey) {
        await InkEngine.call("select", id, snap.shiftKey ? 1 : 0);
        await h.syncFromEngine();
        await loadFromSelection();
      }
      origin = { x: p.x, y: p.y };
      creating = true;
    },
    async pointerMove(p, snap, drag) {
      lastPoint = { x: p.x, y: p.y };
      if (dragKind && handles) {
        if (dragKind.kind === "1") {
          handles.x1 = p.x; handles.y1 = p.y;
          if (handles.type === "radial") handles.r = T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 });
        } else if (dragKind.kind === "2") {
          handles.x2 = p.x; handles.y2 = p.y;
          if (handles.type === "radial") handles.r = T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 });
        } else if (dragKind.kind === "r2") {
          handles.r = Math.max(1, Math.abs(p.y - handles.y1));
          handles.x2 = handles.x1 + handles.r;
          handles.y2 = handles.y1;
          const box = T.api().bboxOfSelection();
          if (box && box.w) {
            const sy = (handles.r * 2) ? box.h / (handles.r * 2) : 1;
            handles.transform = "matrix(1 0 0 " + sy + " 0 " + (handles.y1 * (1 - sy)) + ")";
          }
        } else if (dragKind.kind === "focus") {
          handles.fx = p.x; handles.fy = p.y;
        } else if (dragKind.kind === "stop" && handles.stops) {
          handles.stops[dragKind.i].o = projectOffset(p);
        }
        T.api().paint();
        return;
      }
      if (!creating || !origin) return;
      if (!T.movedPastTolerance(drag.startClient, snap)) return;
      let end = { x: p.x, y: p.y };
      let start = { x: origin.x, y: origin.y };
      if (snap.shiftKey) {
        const dx = end.x - origin.x;
        const dy = end.y - origin.y;
        start = { x: origin.x - dx, y: origin.y - dy };
      }
      if (snap.ctrlKey) end = snapAngle(start, end);
      handles = {
        type: type(),
        x1: start.x, y1: start.y, x2: end.x, y2: end.y,
        r: T.dist(start, end),
        fx: start.x, fy: start.y,
        c1: currentFill(T.api().selectedObjects()[0]), c2: "#000000",
        stops: defaultStops(currentFill(T.api().selectedObjects()[0]), "#000000"),
        spread: spread(),
        id: handles && handles.id,
      };
      T.api().paint();
    },
    async pointerUp(p, snap) {
      if (dragKind && handles) {
        dragKind = null;
        if (handles.stops) handles.stops.sort((a, b) => a.o - b.o);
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
    async dblClick(p) {
      const pt = p || lastPoint;
      if (handles && pt && distToLine(pt) <= 10 / T.api().view.scale) {
        await addStopAt(pt);
        return;
      }
      await defaultGradient();
    },
    async keyDown(evt) {
      if ((evt.key === "r" || evt.key === "R") && evt.shiftKey) {
        await reverseGradient();
        return true;
      }
      if (evt.key === "Insert" || ((evt.key === "i" || evt.key === "I") && evt.shiftKey)) {
        await addStopBetween();
        return true;
      }
      if (evt.key === "Delete" || evt.key === "Backspace") {
        await deleteSelectedStop();
        return true;
      }
      if (evt.key === "Escape") {
        selectedStop = 0;
        T.api().paint();
        return true;
      }
      return false;
    },
    drawOverlay() {
      if (!handles) return;
      const h = T.api();
      if (handles.type === "radial") {
        const r = handles.r || T.dist({ x: handles.x1, y: handles.y1 }, { x: handles.x2, y: handles.y2 });
        h.overlay.appendChild(h.svgEl("ellipse", {
          cx: handles.x1, cy: handles.y1, rx: r, ry: r,
          fill: "none", stroke: "#2b6cb0", "stroke-width": 1.2 / h.view.scale,
        }));
        h.overlay.appendChild(h.svgEl("line", {
          x1: handles.x1, y1: handles.y1, x2: handles.x2, y2: handles.y2,
          stroke: "#2b6cb0", "stroke-width": 1.2 / h.view.scale,
        }));
        [["1", handles.x1, handles.y1], ["2", handles.x2, handles.y2],
          ["f", handles.fx == null ? handles.x1 : handles.fx, handles.fy == null ? handles.y1 : handles.fy],
          ["r2", handles.x1, handles.y1 + r]].forEach(([, x, y]) => {
          h.overlay.appendChild(h.svgEl("circle", {
            cx: x, cy: y, r: 5 / h.view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        });
      } else {
        h.overlay.appendChild(h.svgEl("line", {
          x1: handles.x1, y1: handles.y1, x2: handles.x2, y2: handles.y2,
          stroke: "#2b6cb0", "stroke-width": 1.2 / h.view.scale,
        }));
        [["1", handles.x1, handles.y1], ["2", handles.x2, handles.y2]].forEach(([, x, y]) => {
          h.overlay.appendChild(h.svgEl("circle", {
            cx: x, cy: y, r: 5 / h.view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        });
      }
      (handles.stops || []).forEach((s, i) => {
        if (i === 0 || i === handles.stops.length - 1) return;
        const pt = pointOnGradient(s.o);
        h.overlay.appendChild(h.svgEl("rect", {
          x: pt.x - 4 / h.view.scale, y: pt.y - 4 / h.view.scale,
          width: 8 / h.view.scale, height: 8 / h.view.scale,
          fill: s.c, stroke: i === selectedStop ? "#c0392b" : "#2b6cb0",
        }));
      });
    },
    writeGradient,
    defaultGradient,
    reverseGradient,
    addStopAt,
    loadFromSelection,
    current() { return handles; },
  });
})();
