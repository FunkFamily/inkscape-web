/* Shared helpers for Inkscape Web dialogs.
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Title and description children are kept beside the engine document because
 * the current WASM engine drops those SVG children on load. Save and load wrap
 * the engine so Object Properties can round-trip them.
 */
(function (global) {
  const STORE = document.getElementById("dialog-store");
  const overlay = {
    titles: {},
    descs: {},
    labels: {},
    page: null,
    events: [],
  };
  const PX = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, pt: 96 / 72, pc: 16 };

  function register(id, html) {
    const el = document.createElement("div");
    el.className = "dialog-body";
    el.dataset.dialog = id;
    el.innerHTML = html;
    STORE.appendChild(el);
    return el;
  }

  function ready(fn) {
    if (window.InkEditor && window.InkEngine) fn();
    else window.addEventListener("ink-ready", fn, { once: true });
  }

  function editor() {
    return window.InkEditor;
  }

  function parseSvg(svg) {
    return new DOMParser().parseFromString(svg, "image/svg+xml");
  }

  function serializeSvg(doc) {
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  function lengthToPx(value) {
    const raw = String(value || "").trim();
    const m = /^([+-]?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/i.exec(raw);
    if (!m) return null;
    const unit = (m[2] || "px").toLowerCase();
    if (unit === "%" || !PX[unit]) return null;
    return Number(m[1]) * PX[unit];
  }

  function extractOverlay(svg) {
    overlay.titles = {};
    overlay.descs = {};
    overlay.labels = {};
    overlay.page = null;
    if (!svg) return svg;
    try {
      const doc = parseSvg(svg);
      const root = doc.documentElement;
      const width = root.getAttribute("width");
      const height = root.getAttribute("height");
      const viewBox = root.getAttribute("viewBox");
      if (width || height || viewBox) {
        overlay.page = { width, height, viewBox };
        const wpx = lengthToPx(width);
        const hpx = lengthToPx(height);
        if (wpx) root.setAttribute("width", String(wpx));
        if (hpx) root.setAttribute("height", String(hpx));
        svg = serializeSvg(doc);
      }
      doc.querySelectorAll("[id]").forEach((node) => {
        const id = node.getAttribute("id");
        const title = Array.from(node.children).find((c) => c.localName === "title");
        const desc = Array.from(node.children).find((c) => c.localName === "desc");
        if (title) overlay.titles[id] = title.textContent || "";
        if (desc) overlay.descs[id] = desc.textContent || "";
        const label = node.getAttribute("inkscape:label");
        if (label) overlay.labels[id] = label;
      });
    } catch (err) {
      /* keep the original SVG if parsing fails */
    }
    return svg;
  }

  function injectOverlay(svg) {
    if (!svg) return svg;
    try {
      const doc = parseSvg(svg);
      Object.keys(overlay.titles).forEach((id) => {
        const node = doc.getElementById(id);
        if (!node) return;
        let title = Array.from(node.children).find((c) => c.localName === "title");
        if (!title) {
          title = doc.createElementNS("http://www.w3.org/2000/svg", "title");
          node.insertBefore(title, node.firstChild);
        }
        title.textContent = overlay.titles[id];
      });
      Object.keys(overlay.labels).forEach((id) => {
        const node = doc.getElementById(id);
        if (node && overlay.labels[id]) node.setAttribute("inkscape:label", overlay.labels[id]);
      });
      Object.keys(overlay.descs).forEach((id) => {
        const node = doc.getElementById(id);
        if (!node) return;
        let desc = Array.from(node.children).find((c) => c.localName === "desc");
        if (!desc) {
          desc = doc.createElementNS("http://www.w3.org/2000/svg", "desc");
          const title = Array.from(node.children).find((c) => c.localName === "title");
          node.insertBefore(desc, title ? title.nextSibling : node.firstChild);
        }
        desc.textContent = overlay.descs[id];
      });
      if (overlay.page) {
        const root = doc.documentElement;
        if (overlay.page.width) root.setAttribute("width", overlay.page.width);
        if (overlay.page.height) root.setAttribute("height", overlay.page.height);
        if (overlay.page.viewBox) root.setAttribute("viewBox", overlay.page.viewBox);
      }
      return serializeSvg(doc);
    } catch (err) {
      return svg;
    }
  }

  function wrapEngine() {
    if (!global.InkEngine || global.InkEngine.__dialogWrapped) return;
    const origCall = global.InkEngine.call.bind(global.InkEngine);
    const origSave = global.InkEngine.saveSvg.bind(global.InkEngine);
    global.InkEngine.call = async function (name, ...args) {
      if (name === "loadSvg" && args[0]) args[0] = extractOverlay(String(args[0]));
      const result = await origCall(name, ...args);
      if (name !== "loadSvg" && name !== "select" && name !== "clearSelection" && name !== "hitTest") {
        overlay.events.push({ name, at: Date.now() });
        if (overlay.events.length > 200) overlay.events.shift();
      }
      return result;
    };
    global.InkEngine.saveSvg = async function () {
      return injectOverlay(await origSave());
    };
    global.InkEngine.__dialogWrapped = true;
  }

  wrapEngine();
  document.addEventListener("DOMContentLoaded", wrapEngine);

  async function readSvg() {
    wrapEngine();
    return InkEngine.saveSvg();
  }

  async function writeSvg(svg) {
    wrapEngine();
    const ok = await InkEngine.call("loadSvg", svg);
    if (window.InkEditor) await window.InkEditor.syncFromEngine();
    return ok;
  }

  async function mutateSvg(fn) {
    const svg = await readSvg();
    const doc = parseSvg(svg);
    const result = await fn(doc);
    await writeSvg(serializeSvg(doc));
    return result;
  }

  function selectedIds() {
    const ed = editor();
    return (ed && ed.state() && ed.state().selection) || [];
  }

  function selectedObjects() {
    const ed = editor();
    return ed ? ed.selectedObjects() : [];
  }

  function setTitle(id, value) {
    if (!value) delete overlay.titles[id];
    else overlay.titles[id] = value;
  }

  function setLabel(id, value) {
    if (!value) delete overlay.labels[id];
    else overlay.labels[id] = value;
  }

  function labelOf(id) {
    return overlay.labels[id] || "";
  }

  function setDesc(id, value) {
    if (!value) delete overlay.descs[id];
    else overlay.descs[id] = value;
  }

  function titleOf(id) {
    return overlay.titles[id] || "";
  }

  function descOf(id) {
    return overlay.descs[id] || "";
  }

  function events() {
    return overlay.events.slice();
  }

  function record(name) {
    overlay.events.push({ name, at: Date.now() });
  }

  function tabs(root, attr) {
    root.querySelectorAll("[data-" + attr + "]").forEach((btn) => {
      btn.addEventListener("click", () => {
        root.querySelectorAll("[data-" + attr + "]").forEach((b) => b.classList.toggle("active", b === btn));
        root.querySelectorAll("[data-" + attr + "-pane]").forEach((p) => {
          p.hidden = p.getAttribute("data-" + attr + "-pane") !== btn.getAttribute("data-" + attr);
        });
      });
    });
  }

  function parseGpl(text) {
    const colors = [];
    String(text || "").split(/\r?\n/).forEach((line) => {
      const m = /^\s*(\d+)\s+(\d+)\s+(\d+)(?:\s+(.*))?$/.exec(line);
      if (!m) return;
      const hex = "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
      colors.push({ hex, name: ((m[4] || "").trim() || hex) });
    });
    return colors;
  }

  async function loadText(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Could not load " + url);
    return res.text();
  }

  function cssEscape(value) {
    if (global.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  }

  global.InkDialogs = {
    register,
    ready,
    editor,
    parseSvg,
    serializeSvg,
    readSvg,
    writeSvg,
    mutateSvg,
    selectedIds,
    selectedObjects,
    setTitle,
    setDesc,
    setLabel,
    titleOf,
    descOf,
    labelOf,
    events,
    record,
    tabs,
    parseGpl,
    loadText,
    cssEscape,
    wrapEngine,
  };
})(window);
