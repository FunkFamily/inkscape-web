/* Inkscape-style window, dock, and floating-dialog layout.
   Dialog contents are moved as live DOM nodes so the editor controls keep working. */
(function () {
  const STORAGE_KEY = "inkscape-web-window-layout";

  const DIALOGS = {
    fill: { title: "Fill and Stroke", short: "Fi", shortcut: "Ctrl+Shift+F" },
    layers: { title: "Layers and Objects", short: "La", shortcut: "Ctrl+Shift+L" },
    align: { title: "Align and Distribute", short: "Al", shortcut: "Ctrl+Shift+A" },
    transform: { title: "Transform", short: "Tr", shortcut: "Ctrl+Shift+M" },
    export: { title: "Export", short: "Ex", shortcut: "Ctrl+Shift+E" },
    document: { title: "Document Properties", short: "Do", shortcut: "Ctrl+Shift+D" },
    textfont: { title: "Text and Font", short: "Te", shortcut: "Ctrl+Shift+T" },
    xml: { title: "XML Editor", short: "Xm", shortcut: "Ctrl+Shift+X" },
    objects: { title: "Object Properties", short: "Ob", shortcut: "Ctrl+Shift+O" },
    swatches: { title: "Swatches", short: "Sw", shortcut: "" },
    lpe: { title: "Path Effects", short: "PE", shortcut: "" },
    filters: { title: "Filter Editor", short: "Fl", shortcut: "" },
    symbols: { title: "Symbols", short: "Sy", shortcut: "" },
    prefs: { title: "Preferences", short: "Pr", shortcut: "" },
  };

  const STRIP = ["fill", "layers", "align", "transform", "export", "document", "textfont", "xml", "objects", "swatches", "lpe", "filters", "symbols", "prefs"];

  const MENUS = {
    file: [
      { label: "New", action: "btn-new", shortcut: "" },
      { label: "Open…", action: "btn-open", shortcut: "" },
      { label: "Save", action: "btn-save", shortcut: "" },
      { type: "sep" },
      { label: "Export PNG", action: "btn-export-png" },
      { label: "Export…", dialog: "export" },
      { type: "sep" },
      { label: "Document Properties…", dialog: "document", shortcut: "Ctrl+Shift+D" },
    ],
    edit: [
      { label: "Undo", action: "btn-undo", shortcut: "Ctrl+Z" },
      { label: "Redo", action: "btn-redo", shortcut: "Ctrl+Shift+Z" },
      { type: "sep" },
      { label: "Delete", action: "btn-delete", shortcut: "Del" },
      { type: "sep" },
      { label: "XML Editor…", dialog: "xml", shortcut: "Ctrl+Shift+X" },
      { label: "Preferences", dialog: "prefs" },
    ],
    view: [
      { label: "Zoom In", action: "btn-zoom-in" },
      { label: "Zoom Out", action: "btn-zoom-out" },
      { label: "Zoom to Fit", action: "btn-zoom-fit" },
      { type: "sep" },
      { label: "Show/Hide Dialogs", action: "toggle-dialogs", shortcut: "F12" },
      { label: "Swatches…", dialog: "swatches" },
      { type: "sep" },
      { label: "Reset Window Layout", action: "reset-layout" },
    ],
    layer: [
      { label: "Layers and Objects…", dialog: "layers", shortcut: "Ctrl+Shift+L" },
      { label: "Add Layer", action: "btn-layer-add" },
    ],
    object: [
      { label: "Fill and Stroke…", dialog: "fill", shortcut: "Ctrl+Shift+F" },
      { label: "Layers and Objects…", dialog: "layers", shortcut: "Ctrl+Shift+L" },
      { label: "Object Properties…", dialog: "objects", shortcut: "Ctrl+Shift+O" },
      { label: "Transform…", dialog: "transform", shortcut: "Ctrl+Shift+M" },
      { label: "Align and Distribute…", dialog: "align", shortcut: "Ctrl+Shift+A" },
      { type: "sep" },
      { label: "Raise", action: "btn-raise" },
      { label: "Lower", action: "btn-lower" },
      { label: "Raise to Front", action: "btn-front" },
      { label: "Lower to Back", action: "btn-back" },
      { type: "sep" },
      { label: "Convert to Path", action: "btn-to-path" },
      { label: "Symbols…", dialog: "symbols" },
    ],
    path: [
      { label: "Union", action: "btn-union" },
      { label: "Difference", action: "btn-difference" },
      { label: "Intersection", action: "btn-intersection" },
      { type: "sep" },
      { label: "Path Effects…", dialog: "lpe" },
    ],
    text: [
      { label: "Text and Font…", dialog: "textfont", shortcut: "Ctrl+Shift+T" },
    ],
    filters: [
      { label: "Filter Editor…", dialog: "filters" },
    ],
    extensions: [
      { label: "Extension Gallery…", later: true },
    ],
    help: [
      { label: "About Inkscape Web", action: "about" },
    ],
  };

  const TOOL_HINTS = {
    select: "Select: click an object, then drag. Shift-click adds to the selection.",
    node: "Nodes: click a path, then drag its points.",
    rect: "Rectangle: drag on the page. Hold Shift for a square.",
    ellipse: "Ellipse: drag on the page. Hold Shift for a circle.",
    star: "Star: drag from the centre. Hold Shift for an even star.",
    polygon: "Polygon: drag from the centre.",
    pen: "Pen: click to add points. Double-click or Enter to finish.",
    text: "Text: click the page, type, then press Enter.",
    pan: "Pan: drag the canvas. You can also hold Space and drag.",
  };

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
      setStatus("Inkscape Web uses a GPU canvas and a browser window layout. Drawing tools already work. Full Inkscape dialogs come later.");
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
    document.getElementById("shape-sides-wrap").hidden = tool !== "star" && tool !== "polygon";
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
    const map = { f: "fill", l: "layers", a: "align", m: "transform", e: "export", d: "document", t: "textfont", x: "xml", o: "objects" };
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
