/* SPDX-License-Identifier: GPL-3.0-or-later
 * Shared host for Inkscape toolbox tools that live in their own files.
 * Behaviour is taken from Inkscape 1.5 source at commit 4c39eccb.
 */
(function (global) {
  const DRAG_TOLERANCE = 4; // px, Inkscape /options/dragtolerance default is a few pixels
  const ZOOM_INCREMENT = Math.SQRT2; // /options/zoomincrement default M_SQRT2

  const tools = {};
  let host = null;
  let active = null;
  let drag = null;

  function register(name, impl) {
    tools[name] = impl;
  }

  function owns(name) {
    return !!tools[name];
  }

  function current() {
    return active && tools[active] ? tools[active] : null;
  }

  function bind(api) {
    host = api;
    global.InkTools.host = api;
  }

  function api() {
    return host;
  }

  function setActive(name) {
    if (active && tools[active] && tools[active].deactivate) tools[active].deactivate();
    active = name;
    drag = null;
    if (tools[name] && tools[name].activate) tools[name].activate();
    updateControls(name);
  }

  function updateControls(name) {
    const bar = document.getElementById("owned-tool-controls");
    if (!bar) return;
    bar.querySelectorAll("[data-for-tool]").forEach((el) => {
      el.hidden = el.dataset.forTool !== name;
    });
    const hint = document.getElementById("tool-controls-label");
    const impl = tools[name];
    if (hint && impl && impl.hint) hint.textContent = impl.hint;
  }

  function num(id, fallback) {
    const el = document.getElementById(id);
    if (!el) return fallback;
    const v = Number(el.value);
    return Number.isFinite(v) ? v : fallback;
  }

  function checked(id, fallback) {
    const el = document.getElementById(id);
    return el ? !!el.checked : fallback;
  }

  function fillColor() {
    const el = document.getElementById("fill-color");
    return (el && el.value) || "#4f8cc9";
  }

  function strokeColor() {
    const el = document.getElementById("stroke-color");
    return (el && el.value) || "#1b1b1b";
  }

  function parseHex(color) {
    if (!color) return null;
    const s = String(color).trim();
    let m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) {
      const n = parseInt(m[1], 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    m = /^#([0-9a-f]{3})$/i.exec(s);
    if (m) {
      return {
        r: parseInt(m[1][0] + m[1][0], 16),
        g: parseInt(m[1][1] + m[1][1], 16),
        b: parseInt(m[1][2] + m[1][2], 16),
        a: 1,
      };
    }
    m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(s);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] };
    return null;
  }

  function toHex(c) {
    const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return "#" + h(c.r) + h(c.g) + h(c.b);
  }

  function invertColor(c) {
    return { r: 255 - c.r, g: 255 - c.g, b: 255 - c.b, a: c.a };
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function movedPastTolerance(startClient, evt) {
    return Math.hypot(evt.clientX - startClient.x, evt.clientY - startClient.y) >= DRAG_TOLERANCE;
  }

  function parseStops(block) {
    const stops = [];
    const stopRe = /<stop\b[^>]*>/g;
    let sm;
    while ((sm = stopRe.exec(block))) {
      const tag = sm[0];
      const off = /offset="([^"]+)"/.exec(tag);
      const col = /stop-color="([^"]+)"/.exec(tag) || /stop-color:\s*([^;"]+)/.exec(tag);
      const op = /stop-opacity="([^"]+)"/.exec(tag);
      stops.push({
        o: off ? Number(off[1]) : null,
        c: col ? col[1] : "#000000",
        a: op ? Number(op[1]) : 1,
      });
    }
    if (stops.some((s) => s.o == null)) {
      stops.forEach((s, i) => { if (s.o == null) s.o = stops.length === 1 ? 0 : i / (stops.length - 1); });
    }
    stops.forEach((s) => { if (s.o > 1) s.o /= 100; });
    return stops;
  }

  function paintFor(ctx, value, item, defs) {
    if (!value || value === "none") return "none";
    const m = /^url\(#([^)]+)\)$/.exec(value);
    if (!m) return value;
    const id = m[1];
    const src = defs || "";
    const lin = src.match(new RegExp("<linearGradient[^>]*id=\"" + id + "\"[\\s\\S]*?</linearGradient>"));
    const rad = src.match(new RegExp("<radialGradient[^>]*id=\"" + id + "\"[\\s\\S]*?</radialGradient>"));
    const mesh = src.match(new RegExp("<meshgradient[^>]*id=\"" + id + "\"[\\s\\S]*?</meshgradient>"));
    const block = lin || rad || mesh;
    if (!block) return "#4f8cc9";
    let stopSrc = block[0];
    const href = /(?:xlink:)?href="#([^"]+)"/.exec(stopSrc);
    if (href && !/<stop\b/.test(stopSrc)) {
      const linked = src.match(new RegExp("<(?:linear|radial)Gradient[^>]*id=\"" + href[1] + "\"[\\s\\S]*?</(?:linear|radial)Gradient>"));
      if (linked) stopSrc = linked[0];
    }
    const stops = parseStops(stopSrc);
    const attr = (name, fallback) => {
      const m2 = new RegExp(name + "=\"([^\"]+)\"").exec(block[0]);
      return m2 ? Number(m2[1]) : fallback;
    };
    const box = item.box || { x0: 0, y0: 0, x1: 1, y1: 1 };
    let g;
    if (rad) {
      const cx = attr("cx", (box.x0 + box.x1) / 2);
      const cy = attr("cy", (box.y0 + box.y1) / 2);
      const r = attr("r", Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2);
      const fx = attr("fx", cx);
      const fy = attr("fy", cy);
      g = ctx.createRadialGradient(fx, fy, 0, cx, cy, Math.max(r, 0.001));
    } else if (mesh) {
      g = ctx.createLinearGradient(box.x0, box.y0, box.x1, box.y1);
    } else {
      g = ctx.createLinearGradient(
        attr("x1", box.x0), attr("y1", box.y0),
        attr("x2", box.x1), attr("y2", box.y1)
      );
    }
    (stops.length ? stops : [{ o: 0, c: "#4f8cc9" }, { o: 1, c: "#1b1b1b" }]).forEach((s) => {
      try { g.addColorStop(Math.min(1, Math.max(0, s.o)), s.c); } catch (err) { /* ignore bad stop */ }
    });
    return g;
  }

  function renderPage() {
    const h = host;
    const w = Math.max(1, Math.round(h.scene.width));
    const hgt = Math.max(1, Math.round(h.scene.height));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = hgt;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, hgt);
    const defs = h.scene.defs || "";
    h.scene.drawList.forEach((item) => {
      const obj = item.obj;
      ctx.save();
      const m = obj._world || [1, 0, 0, 1, 0, 0];
      ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity;
      if (obj.type === "text") {
        ctx.font = (obj.fontSize || 24) + "px " + (obj.fontFamily || "sans-serif");
        ctx.fillStyle = paintFor(ctx, obj.fill && obj.fill !== "none" ? obj.fill : "#000000", item, defs);
        ctx.fillText(obj.text || "", obj.x, obj.y);
      } else {
        const path = new Path2D(obj.d || "");
        if (obj.fill && obj.fill !== "none") {
          ctx.fillStyle = paintFor(ctx, obj.fill, item, defs);
          ctx.fill(path);
        }
        if (obj.stroke && obj.stroke !== "none") {
          ctx.strokeStyle = paintFor(ctx, obj.stroke, item, defs);
          ctx.lineWidth = obj.strokeWidth || 1;
          ctx.stroke(path);
        }
      }
      ctx.restore();
    });
    return { canvas, ctx, w, h: hgt };
  }

  async function pointerDown(evtDoc, snapshot) {
    const impl = current();
    if (!impl || !impl.pointerDown) return false;
    drag = { startDoc: evtDoc, startClient: { x: snapshot.clientX, y: snapshot.clientY }, snapshot };
    await impl.pointerDown(evtDoc, snapshot, drag);
    return true;
  }

  async function pointerMove(evtDoc, snapshot) {
    const impl = current();
    if (!impl) return false;
    if (impl.pointerMove) await impl.pointerMove(evtDoc, snapshot, drag);
    return true;
  }

  async function pointerUp(evtDoc, snapshot) {
    const impl = current();
    if (!impl) return false;
    if (impl.pointerUp) await impl.pointerUp(evtDoc, snapshot, drag);
    drag = null;
    return true;
  }

  function drawOverlay() {
    const impl = current();
    if (impl && impl.drawOverlay) impl.drawOverlay();
  }

  async function keyDown(evt) {
    const impl = current();
    if (impl && impl.keyDown) return !!(await impl.keyDown(evt));
    return false;
  }

  function dblClick(evtDoc, snapshot) {
    const impl = current();
    if (impl && impl.dblClick) {
      impl.dblClick(evtDoc, snapshot);
      return true;
    }
    return false;
  }

  function contextMenu(evt) {
    const impl = current();
    if (impl && impl.contextMenu) {
      impl.contextMenu(evt);
      return true;
    }
    return false;
  }

  global.InkTools = {
    DRAG_TOLERANCE,
    ZOOM_INCREMENT,
    register,
    owns,
    current,
    bind,
    api,
    setActive,
    updateControls,
    pointerDown,
    pointerMove,
    pointerUp,
    drawOverlay,
    keyDown,
    dblClick,
    contextMenu,
    num,
    checked,
    fillColor,
    strokeColor,
    parseHex,
    toHex,
    invertColor,
    dist,
    movedPastTolerance,
    parseStops,
    paintFor,
    renderPage,
    tools,
  };
})(window);
