/* Inkscape-style window, dock, and floating-dialog layout.
   Dialog contents are moved as live DOM nodes so the editor controls keep working. */
(function () {
  const STORAGE_KEY = "inkscape-web-window-layout";

  const DIALOGS = {
    fill: { title: "Fill and Stroke", short: "Fi", shortcut: "Ctrl+Shift+F" },
    layers: { title: "Layers and Objects", short: "La", shortcut: "Ctrl+Shift+L" },
    align: { title: "Align and Distribute", short: "Al", shortcut: "Ctrl+Shift+A" },
    transform: { title: "Transform", short: "Tr", shortcut: "Ctrl+Shift+M" },
    objects: { title: "Object Properties", short: "Ob", shortcut: "Ctrl+Shift+O" },
    export: { title: "Export", short: "Ex", shortcut: "Ctrl+Shift+E" },
    swatches: { title: "Swatches", short: "Sw", shortcut: "Ctrl+Shift+W" },
    textfont: { title: "Text and Font", short: "Te", shortcut: "Ctrl+Shift+T" },
    legacytext: { title: "Legacy Text and Font", short: "Lt", shortcut: "" },
    fontcollections: { title: "Font Collections", short: "Fc", shortcut: "" },
    spellcheck: { title: "Check Spelling", short: "Sp", shortcut: "Ctrl+Alt+K" },
    find: { title: "Find/Replace", short: "Fn", shortcut: "Ctrl+F" },
    svgfonts: { title: "SVG Font Editor", short: "Sf", shortcut: "" },
    lpe: { title: "Path Effects", short: "PE", shortcut: "Ctrl+&" },
    trace: { title: "Trace Bitmap", short: "Tb", shortcut: "Alt+Shift+B" },
    gallery: { title: "Filter Gallery", short: "Fg", shortcut: "" },
    filters: { title: "Filter Editor", short: "Fl", shortcut: "" },
    extensions: { title: "Extension Gallery", short: "Eg", shortcut: "" },
    clonetiler: { title: "Tiled Clones", short: "Tc", shortcut: "" },
    symbols: { title: "Symbols", short: "Sy", shortcut: "Ctrl+Shift+Y" },
    resources: { title: "Document Resources", short: "Dr", shortcut: "" },
    selectors: { title: "Selectors and CSS", short: "Cs", shortcut: "Ctrl+Shift+Q" },
    xml: { title: "XML Editor", short: "Xm", shortcut: "Ctrl+Shift+X" },
    history: { title: "Undo History", short: "Uh", shortcut: "Ctrl+Shift+H" },
    iconpreview: { title: "Icon Preview", short: "Ip", shortcut: "" },
    document: { title: "Document Properties", short: "Do", shortcut: "Ctrl+Shift+D" },
    prefs: { title: "Preferences", short: "Pr", shortcut: "Ctrl+Shift+P" },
    debug: { title: "Debugger", short: "Db", shortcut: "" },
    prototype: { title: "Prototype", short: "Pt", shortcut: "" },
  };

  const STRIP = ["fill", "layers", "align", "transform", "objects", "export", "swatches", "textfont", "xml", "lpe", "filters", "symbols", "document", "prefs"];

  const MENUS = {
    file: [
      { label: "New", action: "btn-new", shortcut: "Ctrl+N" },
      { label: "Open…", action: "btn-open", shortcut: "Ctrl+O" },
      { label: "Save", action: "btn-save", shortcut: "Ctrl+S" },
      { type: "sep" },
      { label: "Export…", dialog: "export", shortcut: "Ctrl+Shift+E" },
      { type: "sep" },
      { label: "Document Resources…", dialog: "resources" },
      { label: "Document Properties…", dialog: "document", shortcut: "Ctrl+Shift+D" },
    ],
    edit: [
      { label: "Undo", action: "btn-undo", shortcut: "Ctrl+Z" },
      { label: "Redo", action: "btn-redo", shortcut: "Ctrl+Shift+Z" },
      { label: "Undo History…", dialog: "history", shortcut: "Ctrl+Shift+H" },
      { type: "sep" },
      { label: "Duplicate", action: "dup", shortcut: "Ctrl+D" },
      { label: "Delete", action: "btn-delete", shortcut: "Del" },
      { label: "Select All", action: "select-all", shortcut: "Ctrl+A" },
      { label: "Find/Replace…", dialog: "find", shortcut: "Ctrl+F" },
      { type: "sep" },
      { label: "XML Editor…", dialog: "xml", shortcut: "Ctrl+Shift+X" },
      { label: "Preferences", dialog: "prefs", shortcut: "Ctrl+Shift+P" },
    ],
    view: [
      { label: "Zoom In", action: "btn-zoom-in", shortcut: "+" },
      { label: "Zoom Out", action: "btn-zoom-out", shortcut: "-" },
      { label: "Zoom to Fit", action: "btn-zoom-fit", shortcut: "5" },
      { type: "sep" },
      { label: "Page Grid", action: "toggle-grid", shortcut: "#" },
      { label: "Guides", action: "toggle-guides", shortcut: "|" },
      { type: "sep" },
      { label: "Show/Hide Dialogs", action: "toggle-dialogs", shortcut: "F12" },
      { label: "Swatches…", dialog: "swatches", shortcut: "Ctrl+Shift+W" },
      { label: "Icon Preview", dialog: "iconpreview" },
      { type: "sep" },
      { label: "Reset Window Layout", action: "reset-layout" },
    ],
    layer: [
      { label: "Layers and Objects…", dialog: "layers", shortcut: "Ctrl+Shift+L" },
      { label: "Add Layer…", action: "btn-layer-add", shortcut: "Ctrl+Shift+N" },
      { label: "Duplicate Current Layer", action: "dup-layer" },
    ],
    object: [
      { label: "Fill and Stroke…", dialog: "fill", shortcut: "Ctrl+Shift+F" },
      { label: "Layers and Objects…", dialog: "layers", shortcut: "Ctrl+Shift+L" },
      { label: "Object Properties…", dialog: "objects", shortcut: "Ctrl+Shift+O" },
      { label: "Symbols…", dialog: "symbols", shortcut: "Ctrl+Shift+Y" },
      { label: "Selectors and CSS…", dialog: "selectors", shortcut: "Ctrl+Shift+Q" },
      { type: "sep" },
      { label: "Group", action: "group", shortcut: "Ctrl+G" },
      { label: "Ungroup", action: "ungroup", shortcut: "Ctrl+Shift+G" },
      { type: "sep" },
      { label: "Raise", action: "btn-raise" },
      { label: "Lower", action: "btn-lower" },
      { label: "Raise to Front", action: "btn-front" },
      { label: "Lower to Back", action: "btn-back" },
      { type: "sep" },
      { label: "Transform…", dialog: "transform", shortcut: "Ctrl+Shift+M" },
      { label: "Align and Distribute…", dialog: "align", shortcut: "Ctrl+Shift+A" },
    ],
    path: [
      { label: "Object to Path", action: "btn-to-path", shortcut: "Ctrl+Shift+C" },
      { label: "Trace Bitmap…", dialog: "trace", shortcut: "Alt+Shift+B" },
      { type: "sep" },
      { label: "Union", action: "btn-union" },
      { label: "Difference", action: "btn-difference" },
      { label: "Intersection", action: "btn-intersection" },
      { label: "Exclusion", action: "exclusion" },
      { label: "Division", action: "division" },
      { label: "Cut Path", action: "cut-path" },
      { type: "sep" },
      { label: "Combine", action: "combine", shortcut: "Ctrl+K" },
      { label: "Break Apart", action: "break-apart", shortcut: "Ctrl+Shift+K" },
      { type: "sep" },
      { label: "Path Effects…", dialog: "lpe" },
    ],
    text: [
      { label: "Text and Font…", dialog: "textfont", shortcut: "Ctrl+Shift+T" },
      { label: "SVG Font Editor…", dialog: "svgfonts" },
      { label: "Check Spelling…", dialog: "spellcheck" },
    ],
    filters: [
      { label: "Filter Gallery…", dialog: "gallery" },
      { label: "Filter Editor…", dialog: "filters" },
      { label: "Remove Filters", action: "filter-remove" },
    ],
    extensions: [
      { label: "Extension Gallery…", dialog: "extensions" },
    ],
    help: [
      { label: "About Inkscape Web", action: "about" },
    ],
  };

  const TOOL_HINTS = {
    select: "Click to select and transform objects. Drag to select many objects.",
    node: "Modify selected path points (nodes) directly.",
    booleans: "Construct shapes with the interactive Boolean tool.",
    marker: "Click a shape to start editing its markers. Drag controls to change orientation, scale, and position.",
    rect: "Drag to create a rectangle. Drag controls to round corners and resize.",
    arc: "Drag to create an ellipse. Hold Shift for a circle.",
    star: "Drag to create a star. Use the toolbar to switch to a polygon.",
    box3d: "Drag to create a 3D box.",
    spiral: "Drag to create a spiral.",
    pencil: "Drag to create a freehand line.",
    pen: "Click or click and drag to start a path. Double-click or Enter to finish.",
    calligraphy: "Drag to draw a calligraphic stroke.",
    text: "Click to create text, then type.",
    gradient: "Drag or double click to create a gradient on selected objects, drag handles to adjust gradients.",
    mesh: "Drag or double click to create a mesh on selected objects, drag handles to adjust meshes.",
    zoom: "Click or drag around an area to zoom in, Shift+Click to zoom out.",
    measure: "Drag to measure the dimensions of objects. Press Alt+C to copy the length to the clipboard.",
    dropper: "Click to set fill, Shift+Click to set stroke; drag to average color in area; with Alt to pick inverse color.",
    tweak: "To tweak a path by pushing, select it and drag over it.",
    spray: "Drag, click or click and scroll to spray the selected objects.",
    connector: "Click and drag between shapes to create a connector.",
    paintbucket: "Click to paint a bounded area, Shift+Click to union the new fill with the current selection, Ctrl+Click to change the clicked object's fill and stroke.",
    eraser: "Drag to erase.",
    lpetool: "Choose a subtool from the toolbar.",
    pages: "Create and manage pages.",
    picker: "Pick objects.",
  };
  window.InkToolHints = TOOL_HINTS;

  const PALETTE = [
    "#000000", "#ffffff", "#c0c0c0", "#808080", "#800000", "#ff0000",
    "#808000", "#ffff00", "#008000", "#00ff00", "#008080", "#00ffff",
    "#000080", "#0000ff", "#800080", "#ff00ff", "#4f8cc9", "#f6c453",
    "#e07a5f", "#81b29a", "#3d405b", "#f2cc8f", "#264653", "#2a9d8f",
    "#e9c46a", "#f4a261", "#e76f51", "#1d3557", "#457b9d", "#a8dadc",
  ];

  const defaultState = () => ({
    docked: ["fill", "layers"],
    active: "fill",
    floating: {},
    closed: STRIP.filter((id) => id !== "fill" && id !== "layers"),
    dockWidth: 300,
    dialogsVisible: true,
    z: 40,
  });

  const store = document.getElementById("dialog-store");
  const dock = document.getElementById("dock");
  const dockSplit = document.getElementById("dock-split");
  const dockTabs = document.getElementById("dock-tabs");
  const dockBody = document.getElementById("dock-body");
  const dockTitle = document.getElementById("dock-title");
  const floatLayer = document.getElementById("float-layer");
  const menuPanel = document.getElementById("menu-panel");
  const statusEl = document.getElementById("status");
  const strip = document.getElementById("dialog-strip");
  const bodies = {};

  Object.keys(DIALOGS).forEach((id) => {
    bodies[id] = store.querySelector(`[data-dialog="${id}"]`);
  });

  let state = loadState();
  let drag = null;

  function loadState() {
    const params = new URLSearchParams(location.search);
    if (params.get("reset") === "1") {
      localStorage.removeItem(STORAGE_KEY);
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const next = defaultState();
      next.docked = (parsed.docked || []).filter((id) => DIALOGS[id]);
      next.active = DIALOGS[parsed.active] ? parsed.active : next.docked[0] || "fill";
      next.floating = {};
      Object.entries(parsed.floating || {}).forEach(([id, pos]) => {
        if (!DIALOGS[id] || next.docked.includes(id)) return;
        next.floating[id] = {
          x: Number(pos.x) || 80,
          y: Number(pos.y) || 80,
          w: Number(pos.w) || 280,
          h: Number(pos.h) || 260,
          z: Number(pos.z) || 40,
        };
      });
      next.closed = STRIP.filter((id) => !next.docked.includes(id) && !next.floating[id]);
      next.dockWidth = Math.min(520, Math.max(180, Number(parsed.dockWidth) || 300));
      next.dialogsVisible = parsed.dialogsVisible !== false;
      next.z = Number(parsed.z) || 40;
      return next;
    } catch (err) {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function notifyLayout() {
    window.dispatchEvent(new Event("resize"));
  }

  function isOpen(id) {
    return state.docked.includes(id) || Boolean(state.floating[id]);
  }

  function parkBody(id) {
    const body = bodies[id];
    if (body && body.parentNode !== store) store.appendChild(body);
  }

  function renderStrip() {
    strip.replaceChildren();
    STRIP.forEach((id) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = DIALOGS[id].short;
      button.title = DIALOGS[id].title + (DIALOGS[id].shortcut ? " (" + DIALOGS[id].shortcut + ")" : "");
      button.dataset.dialog = id;
      if (isOpen(id)) button.classList.add("open");
      button.addEventListener("click", () => {
        if (isOpen(id) && state.docked.includes(id) && state.active === id) {
          closeDialog(id);
        } else {
          openDialog(id);
        }
      });
      strip.appendChild(button);
    });
  }

  function renderDock() {
    dock.classList.toggle("hidden", !state.dialogsVisible);
    dockSplit.classList.toggle("hidden", !state.dialogsVisible);
    dock.style.width = state.dockWidth + "px";
    dockTabs.replaceChildren();
    Array.from(dockBody.querySelectorAll(".dialog-body")).forEach((node) => store.appendChild(node));
    const empty = dockBody.querySelector(".dock-empty");
    if (empty) empty.remove();

    if (!state.dialogsVisible) {
      renderStrip();
      return;
    }

    if (!state.docked.length) {
      dockTitle.textContent = "Dialogs";
      const msg = document.createElement("p");
      msg.className = "dock-empty";
      msg.textContent = "No docked dialogs. Open one from the Object menu, or drop a floating dialog here.";
      dockBody.appendChild(msg);
      renderStrip();
      return;
    }

    if (!state.docked.includes(state.active)) state.active = state.docked[0];

    state.docked.forEach((id) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = DIALOGS[id].title;
      button.className = id === state.active ? "active" : "";
      button.dataset.dialog = id;
      button.addEventListener("click", () => {
        state.active = id;
        saveState();
        renderDock();
      });
      button.addEventListener("pointerdown", (event) => startTabDrag(event, id));
      dockTabs.appendChild(button);
    });

    dockTitle.textContent = DIALOGS[state.active].title;
    const body = bodies[state.active];
    body.hidden = false;
    dockBody.appendChild(body);
    renderStrip();
  }

  function renderFloats() {
    Array.from(floatLayer.querySelectorAll(".dialog-body")).forEach((node) => store.appendChild(node));
    floatLayer.replaceChildren();
    if (!state.dialogsVisible) return;

    Object.entries(state.floating).forEach(([id, pos]) => {
      const win = document.createElement("section");
      win.className = "float-window";
      win.dataset.dialog = id;
      win.style.left = pos.x + "px";
      win.style.top = pos.y + "px";
      win.style.width = pos.w + "px";
      win.style.height = pos.h + "px";
      win.style.zIndex = String(pos.z);
      win.innerHTML =
        "<header>" +
        "<strong></strong>" +
        "<span>" +
        '<button type="button" data-dock="' + id + '" title="Dock this dialog">⇤</button>' +
        '<button type="button" data-close="' + id + '" title="Close">×</button>' +
        "</span>" +
        "</header>" +
        '<div class="content"></div>' +
        '<div class="resize" data-resize="' + id + '"></div>';
      win.querySelector("strong").textContent = DIALOGS[id].title;
      const body = bodies[id];
      body.hidden = false;
      win.querySelector(".content").appendChild(body);
      win.addEventListener("pointerdown", () => focusFloat(id));
      win.querySelector("header").addEventListener("pointerdown", (event) => {
        if (event.target.closest("button")) return;
        startFloatDrag(event, id);
      });
      win.querySelector("[data-close]").addEventListener("click", () => closeDialog(id));
      win.querySelector("[data-dock]").addEventListener("click", () => dockDialog(id));
      win.querySelector("[data-resize]").addEventListener("pointerdown", (event) => startResize(event, id));
      floatLayer.appendChild(win);
    });
  }

  function renderAll() {
    Object.keys(DIALOGS).forEach(parkBody);
    renderDock();
    renderFloats();
    saveState();
    notifyLayout();
  }

  function openDialog(id) {
    if (!DIALOGS[id]) return;
    state.closed = state.closed.filter((item) => item !== id);
    state.dialogsVisible = true;
    if (state.floating[id]) {
      focusFloat(id);
      setStatus(DIALOGS[id].title + " is floating.");
      renderAll();
      return;
    }
    if (!state.docked.includes(id)) state.docked.push(id);
    state.active = id;
    setStatus("Opened " + DIALOGS[id].title + " in the dock.");
    renderAll();
  }

  function closeDialog(id) {
    delete state.floating[id];
    state.docked = state.docked.filter((item) => item !== id);
    if (!state.closed.includes(id)) state.closed.push(id);
    if (state.active === id) state.active = state.docked[0] || "";
    parkBody(id);
    setStatus("Closed " + DIALOGS[id].title + ".");
    renderAll();
  }

  function floatDialog(id, x, y, size) {
    state.docked = state.docked.filter((item) => item !== id);
    state.z += 1;
    state.floating[id] = {
      x: Math.max(8, x),
      y: Math.max(36, y),
      w: (size && size.w) || 280,
      h: (size && size.h) || 280,
      z: state.z,
    };
    if (state.active === id) state.active = state.docked[0] || "";
    setStatus(DIALOGS[id].title + " is floating. Drag it back onto the right dock to attach it.");
    renderAll();
  }

  function dockDialog(id, beforeId) {
    delete state.floating[id];
    state.docked = state.docked.filter((item) => item !== id);
    if (beforeId && state.docked.includes(beforeId)) {
      state.docked.splice(state.docked.indexOf(beforeId), 0, id);
    } else {
      state.docked.push(id);
    }
    state.active = id;
    state.dialogsVisible = true;
    setStatus(DIALOGS[id].title + " is docked.");
    renderAll();
  }

  function focusFloat(id) {
    if (!state.floating[id]) return;
    state.z += 1;
    state.floating[id].z = state.z;
    const win = floatLayer.querySelector('[data-dialog="' + id + '"]');
    floatLayer.querySelectorAll(".float-window").forEach((node) => node.classList.remove("focused"));
    if (win) {
      win.classList.add("focused");
      win.style.zIndex = String(state.z);
    }
    saveState();
  }

  function hitDock(x, y) {
    if (!state.dialogsVisible) return false;
    const box = dock.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }

  function tabAt(x, y) {
    const buttons = Array.from(dockTabs.querySelectorAll("button"));
    for (const button of buttons) {
      const box = button.getBoundingClientRect();
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        return button.dataset.dialog;
      }
    }
    return null;
  }

  function startTabDrag(event, id) {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;

    function onMove(moveEvent) {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      if (!state.floating[id]) {
        floatDialog(id, moveEvent.clientX - 40, moveEvent.clientY - 12);
      }
      if (state.floating[id]) {
        state.floating[id].x = moveEvent.clientX - 40;
        state.floating[id].y = moveEvent.clientY - 12;
        const win = floatLayer.querySelector('[data-dialog="' + id + '"]');
        if (win) {
          win.style.left = state.floating[id].x + "px";
          win.style.top = state.floating[id].y + "px";
        }
      }
      dock.classList.toggle("drop-target", hitDock(moveEvent.clientX, moveEvent.clientY));
    }

    function onUp(upEvent) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dock.classList.remove("drop-target");
      if (!moved) return;
      if (state.floating[id] && hitDock(upEvent.clientX, upEvent.clientY)) {
        dockDialog(id, tabAt(upEvent.clientX, upEvent.clientY));
      } else {
        saveState();
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startFloatDrag(event, id) {
    if (event.button !== 0) return;
    focusFloat(id);
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...state.floating[id] };

    function onMove(moveEvent) {
      if (!state.floating[id]) return;
      state.floating[id].x = origin.x + (moveEvent.clientX - startX);
      state.floating[id].y = origin.y + (moveEvent.clientY - startY);
      const win = floatLayer.querySelector('[data-dialog="' + id + '"]');
      if (win) {
        win.style.left = state.floating[id].x + "px";
        win.style.top = state.floating[id].y + "px";
      }
      dock.classList.toggle("drop-target", hitDock(moveEvent.clientX, moveEvent.clientY));
    }

    function onUp(upEvent) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dock.classList.remove("drop-target");
      if (state.floating[id] && hitDock(upEvent.clientX, upEvent.clientY)) {
        dockDialog(id, tabAt(upEvent.clientX, upEvent.clientY));
      } else {
        saveState();
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startResize(event, id) {
    event.preventDefault();
    event.stopPropagation();
    focusFloat(id);
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...state.floating[id] };

    function onMove(moveEvent) {
      if (!state.floating[id]) return;
      state.floating[id].w = Math.max(220, origin.w + (moveEvent.clientX - startX));
      state.floating[id].h = Math.max(140, origin.h + (moveEvent.clientY - startY));
      const win = floatLayer.querySelector('[data-dialog="' + id + '"]');
      if (win) {
        win.style.width = state.floating[id].w + "px";
        win.style.height = state.floating[id].h + "px";
      }
    }

    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      saveState();
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function toggleDialogs() {
    state.dialogsVisible = !state.dialogsVisible;
    setStatus(state.dialogsVisible ? "Dialogs shown." : "Dialogs hidden. Press F12 to show them again.");
    renderAll();
  }

  function resetLayout() {
    localStorage.removeItem(STORAGE_KEY);
    state = defaultState();
    setStatus("Window layout reset.");
    renderAll();
  }

  function closeMenus() {
    menuPanel.hidden = true;
    document.querySelectorAll("[data-menu]").forEach((item) => item.classList.remove("open"));
  }

  function runMenuItem(item) {
    closeMenus();
    if (item.later) {
      setStatus(item.label.replace("…", "") + " is a later phase.");
      return;
    }
    if (item.dialog) {
      openDialog(item.dialog);
      return;
    }
    if (item.action === "toggle-dialogs") {
      toggleDialogs();
      return;
    }
    if (item.action === "reset-layout") {
      resetLayout();
      return;
    }
    if (item.action === "about") {
      setStatus("Inkscape Web uses a GPU canvas and a browser window layout. Tools, dialogs, snapping, guides, and grids are in this build.");
      return;
    }
    if (item.action === "toggle-grid") {
      const box = document.getElementById("show-grid");
      if (box) { box.checked = !box.checked; box.dispatchEvent(new Event("change")); }
      return;
    }
    if (item.action === "toggle-guides") {
      const box = document.getElementById("show-guides");
      if (box) { box.checked = !box.checked; box.dispatchEvent(new Event("change")); }
      return;
    }
    const run = async (op, a) => {
      if (!window.InkEngine) return;
      if (op === "booleanOp") await InkEngine.call("booleanOp", a);
      else await InkEngine.run(op, a);
      if (window.InkEditor) await window.InkEditor.syncFromEngine();
    };
    if (item.action === "dup") { run("duplicate"); return; }
    if (item.action === "select-all") { run("selectAll"); return; }
    if (item.action === "group") { run("group"); return; }
    if (item.action === "ungroup") { run("ungroup"); return; }
    if (item.action === "combine") { run("combine"); return; }
    if (item.action === "break-apart") { run("breakApart"); return; }
    if (item.action === "exclusion") { run("booleanOp", "exclusion"); return; }
    if (item.action === "division") { run("booleanOp", "division"); return; }
    if (item.action === "cut-path") { run("booleanOp", "cut"); return; }
    if (item.action === "dup-layer") { run("duplicateLayer"); return; }
    if (item.action === "filter-remove") {
      const btn = document.getElementById("filter-remove");
      if (btn) btn.click();
      return;
    }
    const button = document.getElementById(item.action);
    if (button) button.click();
  }

  document.getElementById("menubar").addEventListener("click", (event) => {
    const button = event.target.closest("[data-menu]");
    if (!button) return;
    const name = button.dataset.menu;
    const open = button.classList.contains("open");
    closeMenus();
    if (open) return;
    button.classList.add("open");
    menuPanel.hidden = false;
    menuPanel.style.left = button.offsetLeft + "px";
    MENUS[name].forEach((item) => {
      if (item.type === "sep") {
        menuPanel.appendChild(document.createElement("hr"));
        return;
      }
      const row = document.createElement("button");
      row.type = "button";
      const label = document.createElement("span");
      label.textContent = item.label;
      if (item.later) label.className = "later";
      row.appendChild(label);
      if (item.shortcut) {
        const shortcut = document.createElement("span");
        shortcut.className = "shortcut";
        shortcut.textContent = item.shortcut;
        row.appendChild(shortcut);
      }
      row.addEventListener("click", () => runMenuItem(item));
      menuPanel.appendChild(row);
    });
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest("#menubar")) closeMenus();
  });

  document.getElementById("dock-float").addEventListener("click", () => {
    if (!state.active) return;
    const box = dock.getBoundingClientRect();
    floatDialog(state.active, Math.max(80, box.left - 320), box.top + 24);
  });
  document.getElementById("dock-close").addEventListener("click", () => {
    if (state.active) closeDialog(state.active);
  });

  dockSplit.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startW = state.dockWidth;
    dockSplit.classList.add("dragging");
    function onMove(moveEvent) {
      state.dockWidth = Math.min(520, Math.max(180, startW - (moveEvent.clientX - startX)));
      dock.style.width = state.dockWidth + "px";
      notifyLayout();
    }
    function onUp() {
      dockSplit.classList.remove("dragging");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      saveState();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  function updateToolControls() {
    const active = document.querySelector(".tool.active");
    const tool = active ? active.dataset.tool : "select";
    document.getElementById("tool-controls-label").textContent = TOOL_HINTS[tool] || "";
    const sides = document.getElementById("shape-sides-wrap");
    if (sides) sides.hidden = tool !== "star";
    if (window.InkTools) window.InkTools.updateControls(tool);
  }

  document.getElementById("toolbox").addEventListener("click", () => {
    setTimeout(updateToolControls, 0);
  });
  const toolObserver = new MutationObserver(updateToolControls);
  document.querySelectorAll(".tool").forEach((btn) => {
    toolObserver.observe(btn, { attributes: true, attributeFilter: ["class"] });
  });

  function fillPalette() {
    const palette = document.getElementById("palette");
    PALETTE.forEach((color) => {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.className = "swatch";
      swatch.dataset.color = color;
      swatch.style.background = color;
      swatch.title = color + ". Click sets fill. Shift-click sets stroke.";
      palette.appendChild(swatch);
    });
    palette.addEventListener("click", (event) => {
      const swatch = event.target.closest(".swatch");
      if (!swatch) return;
      const color = swatch.dataset.color;
      if (event.shiftKey) {
        if (color === "none") {
          document.getElementById("stroke-none").checked = true;
          document.getElementById("stroke-none").dispatchEvent(new Event("change"));
        } else {
          document.getElementById("stroke-none").checked = false;
          document.getElementById("stroke-color").value = color;
          document.getElementById("stroke-color").dispatchEvent(new Event("input"));
        }
      } else if (color === "none") {
        document.getElementById("fill-none").checked = true;
        document.getElementById("fill-none").dispatchEvent(new Event("change"));
      } else {
        document.getElementById("fill-none").checked = false;
        document.getElementById("fill-color").value = color;
        document.getElementById("fill-color").dispatchEvent(new Event("input"));
      }
    });
  }

  function drawRulers() {
    const h = document.getElementById("ruler-h");
    const v = document.getElementById("ruler-v");
    h.replaceChildren();
    v.replaceChildren();
    for (let x = 0; x < h.clientWidth; x += 50) {
      const tick = document.createElement("span");
      tick.style.left = x + "px";
      tick.textContent = String(x);
      h.appendChild(tick);
    }
    for (let y = 0; y < v.clientHeight; y += 50) {
      const tick = document.createElement("span");
      tick.style.top = y + "px";
      tick.textContent = String(y);
      v.appendChild(tick);
    }
  }

  function updateLayerStatus() {
    const current = document.querySelector("#layer-list li.current span");
    const layerStatus = document.getElementById("layer-status");
    if (layerStatus) layerStatus.textContent = current ? current.textContent : "No layer";
  }

  const layerList = document.getElementById("layer-list");
  const layerObserver = new MutationObserver(updateLayerStatus);
  layerObserver.observe(layerList, { childList: true, subtree: true, attributes: true });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, textarea, select")) return;
    if (event.key === "F12") {
      event.preventDefault();
      toggleDialogs();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
    const key = event.key.toLowerCase();
    const map = { f: "fill", l: "layers", a: "align", m: "transform", e: "export", d: "document", t: "textfont", x: "xml", o: "objects", w: "swatches", y: "symbols", q: "selectors", h: "history", p: "prefs" };
    if (map[key]) {
      event.preventDefault();
      openDialog(map[key]);
    }
  });

  window.addEventListener("resize", drawRulers);

  fillPalette();
  updateToolControls();
  renderAll();
  drawRulers();
  updateLayerStatus();

  const demo = new URLSearchParams(location.search).get("demo");
  if (demo === "float") {
    floatDialog("fill", 420, 140, { w: 280, h: 300 });
  }
})();
