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
    tools,
  };
})(window);
