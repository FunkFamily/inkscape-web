/* Action catalog and dispatcher for Inkscape menus and shortcuts.
   Wires to commands that already exist. Unimplemented actions stay listed. */
(function () {
  const DIALOG_IDS = {
    FillStroke: "fill",
    Objects: "layers",
    AlignDistribute: "align",
    Transform: "transform",
    ObjectProperties: "objects",
    Export: "export",
    Swatches: "swatches",
    Text: "textfont",
    Spellcheck: "spellcheck",
    Find: "find",
    SVGFonts: "svgfonts",
    LivePathEffect: "lpe",
    Trace: "trace",
    FilterGallery: "gallery",
    FilterEffects: "filters",
    ExtensionsGallery: "extensions",
    CloneTiler: "clonetiler",
    Symbols: "symbols",
    DocumentResources: "resources",
    Selectors: "selectors",
    XMLEditor: "xml",
    UndoHistory: "history",
    IconPreview: "iconpreview",
    DocumentProperties: "document",
    Preferences: "prefs",
  };

  const TOOL_IDS = {
    Select: "select",
    Node: "node",
    Booleans: "booleans",
    Marker: "marker",
    Rect: "rect",
    Arc: "arc",
    Star: "star",
    "3DBox": "box3d",
    Spiral: "spiral",
    Pencil: "pencil",
    Pen: "pen",
    Calligraphic: "calligraphy",
    Text: "text",
    Gradient: "gradient",
    Mesh: "mesh",
    Zoom: "zoom",
    Measure: "measure",
    Dropper: "dropper",
    Tweak: "tweak",
    Spray: "spray",
    Connector: "connector",
    PaintBucket: "paintbucket",
    Eraser: "eraser",
    LPETool: "lpetool",
    Pages: "pages",
    Picker: "picker",
  };

  const HELP_URLS = {
    "help-url-manual": "https://inkscape.org/manual",
    "help-url-beginners-guide": "https://inkscape.org/manual/beginners_guide",
    "help-url-inkex": "https://inkscape.org/manual/inkex",
    "help-url-keys": "https://inkscape.org/en/doc/keys-master.html",
    "help-url-man": "https://inkscape.org/en/doc/inkscape-man-master.html",
    "help-url-svg11-spec": "http://www.w3.org/TR/SVG11/",
    "help-url-svg2-spec": "http://www.w3.org/TR/SVG2/",
    "help-url-faq": "https://inkscape.org/en/learn/faq/",
    "help-url-ask-question": "https://inkscape.org/en/community/",
    "help-url-report-bug": "https://inkscape.org/en/contribute/report-bugs/",
    "help-url-release-notes": "https://inkscape.org/en/release/inkscape-master",
    "help-url-donate": "https://inkscape.org/en/donate#lang=en&version=1.5.0-dev",
  };

  const catalogs = { menus: null, shortcuts: null, actions: null };
  const wired = new Set();
  let lastAction = "";
  let savedView = null;
  let zoomHistory = [];
  let zoomIndex = -1;
  let clipStyle = null;

  function status(text) {
    const el = document.getElementById("status");
    if (el) el.textContent = text;
    if (window.InkEditor && window.InkEditor.setStatus) window.InkEditor.setStatus(text);
  }

  function editor() {
    return window.InkEditor;
  }

  async function sync() {
    if (window.InkEditor) await window.InkEditor.syncFromEngine();
  }

  async function run(op, a, b, n1, n2, n3, n4) {
    await InkEngine.run(op, a, b, n1, n2, n3, n4);
    await sync();
  }

  async function call(name, ...args) {
    await InkEngine.call(name, ...args);
    await sync();
  }

  function clickId(id) {
    const el = document.getElementById(id);
    if (el) el.click();
    return Boolean(el);
  }

  function openDialog(id) {
    if (window.InkWindows) window.InkWindows.openDialog(id);
  }

  function parseAction(raw) {
    const text = String(raw || "");
    const m = /^([^(]+)\((.*)\)$/.exec(text);
    if (!m) return { name: text, arg: null };
    let arg = m[2].trim();
    if ((arg.startsWith("'") && arg.endsWith("'")) || (arg.startsWith('"') && arg.endsWith('"'))) {
      arg = arg.slice(1, -1);
    }
    return { name: m[1], arg };
  }

  function shortName(full) {
    return String(full || "").replace(/^(app|win|doc|window)\./, "");
  }

  function currentLayers() {
    const ed = editor();
    return (ed && ed.scene && ed.scene.layers) || [];
  }

  function currentLayerIndex() {
    const layers = currentLayers();
    const id = (editor() && editor().state() && editor().state().currentLayer) || "";
    return layers.findIndex((layer) => layer.id === id);
  }

  function selectionBoxes() {
    const ed = editor();
    if (!ed) return [];
    const ids = (ed.state() && ed.state().selection) || [];
    return ids
      .map((id) => ed.scene.drawList.find((item) => item.id === id))
      .filter(Boolean);
  }

  function unionBox(items) {
    if (!items.length) return null;
    const box = { ...items[0].box };
    items.forEach((item) => {
      box.x0 = Math.min(box.x0, item.box.x0);
      box.y0 = Math.min(box.y0, item.box.y0);
      box.x1 = Math.max(box.x1, item.box.x1);
      box.y1 = Math.max(box.y1, item.box.y1);
    });
    return box;
  }

  function rememberZoom() {
    const ed = editor();
    if (!ed) return;
    const snap = { x: ed.view.x, y: ed.view.y, scale: ed.view.scale };
    zoomHistory = zoomHistory.slice(0, zoomIndex + 1);
    zoomHistory.push(snap);
    if (zoomHistory.length > 40) zoomHistory.shift();
    zoomIndex = zoomHistory.length - 1;
  }

  function applyZoom(scale, cx, cy) {
    const ed = editor();
    if (!ed) return;
    rememberZoom();
    const wrap = document.getElementById("canvas-wrap");
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    const next = Math.min(32, Math.max(0.1, scale));
    if (cx == null) cx = w / 2;
    if (cy == null) cy = h / 2;
    const docX = (cx - ed.view.x) / ed.view.scale;
    const docY = (cy - ed.view.y) / ed.view.scale;
    ed.view.scale = next;
    ed.view.x = cx - docX * next;
    ed.view.y = cy - docY * next;
    ed.paint();
  }

  function fitBox(box, pad) {
    const ed = editor();
    if (!ed || !box) return;
    rememberZoom();
    const wrap = document.getElementById("canvas-wrap");
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    const bw = Math.max(box.w || box.x1 - box.x0, 1);
    const bh = Math.max(box.h || box.y1 - box.y0, 1);
    const x = box.x != null ? box.x : box.x0;
    const y = box.y != null ? box.y : box.y0;
    ed.view.scale = Math.min(32, Math.max(0.1, Math.min((w - pad * 2) / bw, (h - pad * 2) / bh)));
    ed.view.x = w / 2 - (x + bw / 2) * ed.view.scale;
    ed.view.y = h / 2 - (y + bh / 2) * ed.view.scale;
    ed.paint();
  }

  function drawingBox() {
    const ed = editor();
    if (!ed || !ed.scene.drawList.length) return null;
    return unionBox(ed.scene.drawList);
  }

  async function copySelection(cut) {
    const svg = await InkEngine.saveSvg();
    const selection = ((editor() && editor().state() && editor().state().selection) || []).slice();
    if (editor() && editor().clipboard) {
      editor().clipboard.svg = svg;
      editor().clipboard.selection = selection;
    }
    const items = selectionBoxes();
    clipStyle = items[0]
      ? { fill: items[0].fill, stroke: items[0].stroke, strokeWidth: items[0].strokeWidth }
      : null;
    if (cut) {
      await InkEngine.call("deleteSelection");
      await sync();
    }
  }

  async function pasteDuplicate(inPlace) {
    await InkEngine.run("duplicate");
    if (!inPlace) await InkEngine.call("translate", 10, 10);
    await sync();
  }

  async function selectSame(kind) {
    const items = selectionBoxes();
    if (!items.length) return;
    const sample = items[0];
    const ed = editor();
    const hits = (ed.scene.drawList || []).filter((item) => {
      if (kind === "fill") return item.fill === sample.fill;
      if (kind === "stroke") return item.stroke === sample.stroke;
      if (kind === "stroke-style") return item.strokeWidth === sample.strokeWidth;
      if (kind === "fill-stroke") return item.fill === sample.fill && item.stroke === sample.stroke;
      if (kind === "type") return item.type === sample.type;
      return false;
    });
    await InkEngine.call("select", hits.map((item) => item.id).join(","), 0);
    await sync();
  }

  async function alignSelection(spec) {
    const items = selectionBoxes();
    if (!items.length) return;
    const parts = String(spec || "").split(/\s+/).filter(Boolean);
    const target = { x0: 0, y0: 0, x1: editor().scene.width, y1: editor().scene.height };
    await InkEngine.call("beginUndo");
    for (const item of items) {
      let dx = 0;
      let dy = 0;
      if (parts.includes("left")) dx = target.x0 - item.box.x0;
      if (parts.includes("right")) dx = target.x1 - item.box.x1;
      if (parts.includes("hcenter")) dx = (target.x0 + target.x1) / 2 - (item.box.x0 + item.box.x1) / 2;
      if (parts.includes("top")) dy = target.y0 - item.box.y0;
      if (parts.includes("bottom")) dy = target.y1 - item.box.y1;
      if (parts.includes("vcenter")) dy = (target.y0 + target.y1) / 2 - (item.box.y0 + item.box.y1) / 2;
      await InkEngine.call("select", item.id, 0);
      await InkEngine.call("translate", dx, dy);
    }
    await InkEngine.call("select", items.map((item) => item.id).join(","), 0);
    await InkEngine.call("endUndo");
    await sync();
  }

  async function transformSelection(kind, value) {
    const box = editor() && editor().bboxOfSelection();
    if (!box) return;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    if (kind === "rotate") await call("rotate", value, cx, cy);
    if (kind === "scale") await call("scale", value, value, cx, cy);
    if (kind === "grow") {
      const sx = (box.w + value * 2) / Math.max(box.w, 1);
      const sy = (box.h + value * 2) / Math.max(box.h, 1);
      await call("scale", sx, sy, cx, cy);
    }
  }

  function toggleBody(cls) {
    document.body.classList.toggle(cls);
  }

  function setNamedFlag(key, value) {
    const ed = editor();
    if (!ed) return Promise.resolve();
    const nv = ed.namedview();
    nv[key] = value;
    return ed.saveNamedview();
  }

  const handlers = {
    "document-new": async () => clickId("btn-new"),
    "document-open": async () => clickId("btn-open"),
    "document-save": async () => clickId("btn-save"),
    undo: async () => clickId("btn-undo"),
    redo: async () => clickId("btn-redo"),
    cut: async () => copySelection(true),
    copy: async () => copySelection(false),
    paste: async () => pasteDuplicate(false),
    "paste-in-place": async () => pasteDuplicate(true),
    "paste-style": async () => {
      if (!clipStyle) {
        status("Nothing copied for Paste Style.");
        return;
      }
      if (clipStyle.fill) await InkEngine.call("setFill", clipStyle.fill);
      if (clipStyle.stroke) await InkEngine.call("setStroke", clipStyle.stroke);
      if (clipStyle.strokeWidth) await InkEngine.call("setStrokeWidth", clipStyle.strokeWidth);
      await sync();
    },
    duplicate: async () => run("duplicate"),
    clone: async () => run("clone"),
    delete: async () => clickId("btn-delete"),
    "select-all": async () => run("selectAll"),
    "select-all-layers": async () => run("selectAllLayers"),
    "select-invert": async () => run("invertSelection"),
    "select-invert-all": async () => run("invertSelectionAll"),
    "select-none": async () => call("clearSelection"),
    "select-clear": async () => call("clearSelection"),
    "select-same-fill": async () => selectSame("fill"),
    "select-same-stroke-color": async () => selectSame("stroke"),
    "select-same-stroke-style": async () => selectSame("stroke-style"),
    "select-same-fill-and-stroke": async () => selectSame("fill-stroke"),
    "select-same-object-type": async () => selectSame("type"),
    "selection-group": async () => run("group"),
    "selection-ungroup": async () => run("ungroup"),
    "selection-top": async () => clickId("btn-front"),
    "selection-raise": async () => clickId("btn-raise"),
    "selection-lower": async () => clickId("btn-lower"),
    "selection-bottom": async () => clickId("btn-back"),
    "object-to-path": async () => clickId("btn-to-path"),
    "path-union": async () => clickId("btn-union"),
    "path-difference": async () => clickId("btn-difference"),
    "path-intersection": async () => clickId("btn-intersection"),
    "path-exclusion": async () => {
      await InkEngine.call("booleanOp", "exclusion");
      await sync();
    },
    "path-division": async () => {
      await InkEngine.call("booleanOp", "division");
      await sync();
    },
    "path-cut": async () => {
      await InkEngine.call("booleanOp", "cut");
      await sync();
    },
    "path-combine": async () => run("combine"),
    "path-break-apart": async () => run("breakApart"),
    "object-flip-horizontal": async () => run("flip", "horizontal"),
    "object-flip-vertical": async () => run("flip", "vertical"),
    "object-rotate-90-cw": async () => transformSelection("rotate", 90),
    "object-rotate-90-ccw": async () => transformSelection("rotate", -90),
    "swap-fill-and-stroke": async () => {
      const item = selectionBoxes()[0];
      if (!item) return;
      await InkEngine.call("setFill", item.stroke || "none");
      await InkEngine.call("setStroke", item.fill || "none");
      await sync();
    },
    "edit-remove-filter": async () => clickId("filter-remove"),
    "canvas-zoom-in": async () => clickId("btn-zoom-in"),
    "canvas-zoom-out": async () => clickId("btn-zoom-out"),
    "canvas-zoom-page": async () => clickId("btn-zoom-fit"),
    "canvas-zoom-1-1": async () => applyZoom(1),
    "canvas-zoom-1-2": async () => applyZoom(0.5),
    "canvas-zoom-2-1": async () => applyZoom(2),
    "canvas-zoom-selection": async () => {
      const box = editor() && editor().bboxOfSelection();
      if (box) fitBox(box, 40);
    },
    "canvas-zoom-drawing": async () => {
      const box = drawingBox();
      if (box) fitBox({ x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 }, 40);
    },
    "canvas-zoom-page-width": async () => {
      const ed = editor();
      if (!ed) return;
      const wrap = document.getElementById("canvas-wrap");
      applyZoom((wrap.clientWidth - 80) / Math.max(ed.scene.width, 1));
    },
    "canvas-zoom-center-page": async () => {
      const ed = editor();
      if (!ed) return;
      const wrap = document.getElementById("canvas-wrap");
      ed.view.x = wrap.clientWidth / 2 - (ed.scene.width / 2) * ed.view.scale;
      ed.view.y = wrap.clientHeight / 2 - (ed.scene.height / 2) * ed.view.scale;
      ed.paint();
    },
    "canvas-zoom-prev": async () => {
      if (zoomIndex > 0) {
        zoomIndex -= 1;
        Object.assign(editor().view, zoomHistory[zoomIndex]);
        editor().paint();
      }
    },
    "canvas-zoom-next": async () => {
      if (zoomIndex < zoomHistory.length - 1) {
        zoomIndex += 1;
        Object.assign(editor().view, zoomHistory[zoomIndex]);
        editor().paint();
      }
    },
    "canvas-transform-save": async () => {
      const ed = editor();
      savedView = { x: ed.view.x, y: ed.view.y, scale: ed.view.scale };
      status("Saved the current view.");
    },
    "canvas-transform-toggle": async () => {
      if (!savedView) return;
      const ed = editor();
      const now = { x: ed.view.x, y: ed.view.y, scale: ed.view.scale };
      Object.assign(ed.view, savedView);
      savedView = now;
      ed.paint();
    },
    "show-grids": async () => {
      const box = document.getElementById("show-grid");
      if (box) {
        box.checked = !box.checked;
        box.dispatchEvent(new Event("change"));
      }
    },
    "show-all-guides": async () => {
      const box = document.getElementById("show-guides");
      if (box) {
        box.checked = !box.checked;
        box.dispatchEvent(new Event("change"));
      }
    },
    "create-guides-around-page": async () => {
      const ed = editor();
      const nv = ed.namedview();
      const w = ed.scene.width;
      const h = ed.scene.height;
      nv.guides = nv.guides.concat([
        { id: "g-top", x: 0, y: 0, ox: 0, oy: 1, locked: false },
        { id: "g-bottom", x: 0, y: h, ox: 0, oy: 1, locked: false },
        { id: "g-left", x: 0, y: 0, ox: 1, oy: 0, locked: false },
        { id: "g-right", x: w, y: 0, ox: 1, oy: 0, locked: false },
      ]);
      nv.showguides = true;
      await ed.saveNamedview();
    },
    "lock-all-guides": async () => {
      const ed = editor();
      const nv = ed.namedview();
      nv.guides.forEach((guide) => {
        guide.locked = true;
      });
      await ed.saveNamedview();
    },
    "delete-all-guides": async () => {
      const ed = editor();
      const nv = ed.namedview();
      nv.guides = [];
      await ed.saveNamedview();
    },
    "dialog-toggle": async () => window.InkWindows && window.InkWindows.toggleDialogs(),
    "dialog-open": async (arg) => {
      const id = DIALOG_IDS[arg];
      if (id) openDialog(id);
      else status("That dialog is not in this build.");
    },
    preferences: async () => openDialog("prefs"),
    "tool-switch": async (arg) => {
      const id = TOOL_IDS[arg];
      if (id && editor()) await editor().setTool(id);
    },
    "snap-global-toggle": async () => {
      const box = document.getElementById("snap-global");
      if (box) {
        box.checked = !box.checked;
        box.dispatchEvent(new Event("change"));
      }
    },
    "layer-new": async () => clickId("btn-layer-add"),
    "layer-duplicate": async () => run("duplicateLayer", editor().state().currentLayer),
    "layer-delete": async () => call("deleteLayer", editor().state().currentLayer),
    "layer-rename": async () => {
      const layer = currentLayers()[currentLayerIndex()];
      if (!layer) return;
      const next = window.prompt("Layer name", layer.label || layer.id);
      if (next) await call("renameLayer", layer.id, next);
    },
    "layer-hide-toggle": async () => call("toggleLayer", editor().state().currentLayer),
    "layer-lock-toggle": async () => run("lockLayer", editor().state().currentLayer),
    "layer-previous": async () => {
      const layers = currentLayers();
      const idx = currentLayerIndex();
      if (idx > 0) await call("setCurrentLayer", layers[idx - 1].id);
    },
    "layer-next": async () => {
      const layers = currentLayers();
      const idx = currentLayerIndex();
      if (idx >= 0 && idx < layers.length - 1) await call("setCurrentLayer", layers[idx + 1].id);
    },
    "selection-move-to-layer-above": async () => {
      const layers = currentLayers();
      const idx = currentLayerIndex();
      if (idx > 0) await run("moveToLayer", layers[idx - 1].id);
    },
    "selection-move-to-layer-below": async () => {
      const layers = currentLayers();
      const idx = currentLayerIndex();
      if (idx >= 0 && idx < layers.length - 1) await run("moveToLayer", layers[idx + 1].id);
    },
    "selection-hide": async () => run("setAttr", "visible", "false"),
    "selection-unhide": async () => run("setAttr", "visible", "true"),
    "selection-lock": async () => run("setAttr", "locked", "true"),
    "selection-unlock": async () => run("setAttr", "locked", "false"),
    "unhide-all": async () => {
      const ed = editor();
      const ids = (ed.scene.drawList || []).map((item) => item.id);
      if (!ids.length) return;
      const keep = (ed.state().selection || []).slice();
      await InkEngine.call("select", ids.join(","), 0);
      await InkEngine.run("setAttr", "visible", "true");
      await InkEngine.call("select", keep.join(","), 0);
      await sync();
    },
    "unlock-all": async () => {
      const ed = editor();
      const ids = (ed.scene.drawList || []).map((item) => item.id);
      if (!ids.length) return;
      const keep = (ed.state().selection || []).slice();
      await InkEngine.call("select", ids.join(","), 0);
      await InkEngine.run("setAttr", "locked", "false");
      await InkEngine.call("select", keep.join(","), 0);
      await sync();
    },
    "object-align": async (arg) => alignSelection(arg),
    "transform-rotate": async (arg) => transformSelection("rotate", Number(arg) || 0),
    "transform-scale": async (arg) => transformSelection("scale", Number(arg) || 1),
    "transform-grow-step": async (arg) => transformSelection("grow", Number(arg) || 0),
    "canvas-commands-bar": async () => toggleBody("hide-commands"),
    "canvas-snap-controls-bar": async () => toggleBody("hide-snap"),
    "canvas-tool-control-bar": async () => toggleBody("hide-tool-controls"),
    "canvas-toolbox": async () => toggleBody("hide-toolbox"),
    "canvas-rulers": async () => toggleBody("hide-rulers"),
    "canvas-palette": async () => toggleBody("hide-palette"),
    "canvas-statusbar": async () => toggleBody("hide-statusbar"),
    "canvas-scroll-bars": async () => {
      const wrap = document.getElementById("canvas-wrap");
      wrap.style.overflow = wrap.style.overflow === "auto" ? "hidden" : "auto";
    },
    "canvas-interface-mode": async () => toggleBody("wide-screen"),
    "view-fullscreen": async () => {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen().catch(() => {});
      else await document.exitFullscreen().catch(() => {});
    },
    "canvas-command-palette": async () => window.InkMenus && window.InkMenus.togglePalette(),
    "action-list": async () => window.InkMenus && window.InkMenus.togglePalette(),
    about: async () =>
      status("Inkscape Web uses a GPU canvas and a browser window layout. Menus and shortcuts follow Inkscape's lists."),
    "inkscape-version": async () => status("Inkscape Web, following Inkscape 1.5.0-dev menus and shortcuts."),
    quit: async () => status("Quit is listed, but a browser tab cannot quit like desktop Inkscape."),
    "document-close": async () => status("Close Document is listed, but that command is not implemented yet."),
    "window-close": async () => status("Close Window is listed, but that command is not implemented yet."),
    "help-url-manual": async () => window.open(HELP_URLS["help-url-manual"], "_blank", "noopener"),
    "help-url-beginners-guide": async () => window.open(HELP_URLS["help-url-beginners-guide"], "_blank", "noopener"),
    "help-url-inkex": async () => window.open(HELP_URLS["help-url-inkex"], "_blank", "noopener"),
    "help-url-keys": async () => window.open(HELP_URLS["help-url-keys"], "_blank", "noopener"),
    "help-url-man": async () => window.open(HELP_URLS["help-url-man"], "_blank", "noopener"),
    "help-url-svg11-spec": async () => window.open(HELP_URLS["help-url-svg11-spec"], "_blank", "noopener"),
    "help-url-svg2-spec": async () => window.open(HELP_URLS["help-url-svg2-spec"], "_blank", "noopener"),
    "help-url-faq": async () => window.open(HELP_URLS["help-url-faq"], "_blank", "noopener"),
    "help-url-ask-question": async () => window.open(HELP_URLS["help-url-ask-question"], "_blank", "noopener"),
    "help-url-report-bug": async () => window.open(HELP_URLS["help-url-report-bug"], "_blank", "noopener"),
    "help-url-release-notes": async () => window.open(HELP_URLS["help-url-release-notes"], "_blank", "noopener"),
    "help-url-donate": async () => window.open(HELP_URLS["help-url-donate"], "_blank", "noopener"),
  };

  Object.keys(handlers).forEach((name) => wired.add(name));

  function isWired(full) {
    const parsed = parseAction(full);
    const name = shortName(parsed.name);
    if (name === "dialog-open") return Boolean(DIALOG_IDS[parsed.arg]);
    if (name === "tool-switch") return Boolean(TOOL_IDS[parsed.arg]);
    if (name === "quit" || name === "document-close" || name === "window-close") return false;
    if (handlers[name]) return true;
    return false;
  }

  async function activate(full, target) {
    const parsed = parseAction(full);
    if (target && parsed.name.endsWith("dialog-open") && !parsed.arg) parsed.arg = target;
    if (target && parsed.name.endsWith("canvas-display-mode") && parsed.arg == null) parsed.arg = target;
    if (target && parsed.name.endsWith("canvas-split-mode") && parsed.arg == null) parsed.arg = target;
    const name = shortName(parsed.name);
    lastAction = full;
    const handler = handlers[name] || handlers[parsed.name];
    if (!handler) {
      status((parsed.name || full) + " is listed, but that command is not implemented yet.");
      return { ok: false, wired: false, action: full };
    }
    await handler(parsed.arg);
    return { ok: true, wired: true, action: full };
  }

  async function loadCatalogs() {
    if (catalogs.actions) return catalogs;
    const [menus, shortcuts, actions] = await Promise.all([
      fetch("data/ink-menus.json").then((r) => r.json()),
      fetch("data/ink-shortcuts.json").then((r) => r.json()),
      fetch("data/ink-actions.json").then((r) => r.json()),
    ]);
    catalogs.menus = menus;
    catalogs.shortcuts = shortcuts;
    catalogs.actions = actions;
    return catalogs;
  }

  function shortcutFor(action, target) {
    const binds = (catalogs.shortcuts && catalogs.shortcuts.binds) || [];
    const want = target ? action + "('" + target + "')" : action;
    const hit = binds.find((bind) => bind.gaction === want || bind.gaction === action);
    return hit && hit.keys && hit.keys[0] ? hit.keys[0] : "";
  }

  window.InkActions = {
    catalogs,
    loadCatalogs,
    activate,
    isWired,
    parseAction,
    shortcutFor,
    helpUrls: HELP_URLS,
    lastAction: () => lastAction,
    wiredNames: () => Array.from(wired),
  };
})();
