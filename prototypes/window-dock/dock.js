const DIALOGS = {
  fill: {
    title: "Fill and Stroke",
    html: `
      <h2>Fill and Stroke</h2>
      <label>Fill colour <input type="color" value="#3366cc"></label>
      <label>Stroke colour <input type="color" value="#000000"></label>
      <label>Stroke width <input type="number" value="1" min="0" step="0.1"></label>
    `,
  },
  layers: {
    title: "Layers and Objects",
    html: `
      <h2>Layers and Objects</h2>
      <label>Layer <select><option>Layer 1</option></select></label>
      <p>No objects selected.</p>
    `,
  },
  align: {
    title: "Align and Distribute",
    html: `
      <h2>Align and Distribute</h2>
      <label>Relative to <select><option>Page</option><option>Selection</option></select></label>
      <p>Alignment buttons would go here.</p>
    `,
  },
};

const MENUS = {
  file: ["New", "Open…", "Save", "Save As…"],
  edit: ["Undo", "Redo", "Copy", "Paste"],
  view: ["Zoom In", "Zoom Out", "Show/Hide Dialogs"],
  object: ["Fill and Stroke", "Layers and Objects", "Align and Distribute"],
};

const state = {
  docked: ["fill", "layers"],
  active: "fill",
  floating: {},
};

const dock = document.getElementById("dock");
const dockTabs = document.getElementById("dock-tabs");
const dockBody = document.getElementById("dock-body");
const floatLayer = document.getElementById("float-layer");
const statusbar = document.getElementById("statusbar");
const menuPanel = document.getElementById("menu-panel");

function setStatus(text) {
  statusbar.textContent = text;
}

function renderDock() {
  dockTabs.innerHTML = "";
  if (state.docked.length === 0) {
    dockBody.innerHTML = "<p>No docked dialogs. Use Object menu to open one.</p>";
    return;
  }
  if (!state.docked.includes(state.active)) {
    state.active = state.docked[0];
  }
  for (const id of state.docked) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = DIALOGS[id].title;
    button.className = id === state.active ? "active" : "";
    button.dataset.dialog = id;
    button.addEventListener("click", () => {
      state.active = id;
      renderDock();
    });
    button.addEventListener("pointerdown", (event) => startDrag(event, id, "dock"));
    dockTabs.appendChild(button);
  }
  dockBody.innerHTML = DIALOGS[state.active].html;
}

function renderFloats() {
  floatLayer.innerHTML = "";
  for (const [id, pos] of Object.entries(state.floating)) {
    const win = document.createElement("section");
    win.className = "float-window";
    win.style.left = `${pos.x}px`;
    win.style.top = `${pos.y}px`;
    win.dataset.dialog = id;
    win.innerHTML = `
      <header>
        <strong>${DIALOGS[id].title}</strong>
        <button type="button" data-close="${id}" aria-label="Close">×</button>
      </header>
      <div class="content">${DIALOGS[id].html}</div>
    `;
    win.querySelector("header").addEventListener("pointerdown", (event) => {
      if (event.target.closest("button")) return;
      startDrag(event, id, "float");
    });
    win.querySelector("[data-close]").addEventListener("click", () => closeDialog(id));
    floatLayer.appendChild(win);
  }
}

function openDialog(id) {
  if (state.floating[id]) {
    setStatus(`${DIALOGS[id].title} is already floating.`);
    return;
  }
  if (!state.docked.includes(id)) state.docked.push(id);
  state.active = id;
  renderDock();
  setStatus(`Opened ${DIALOGS[id].title} in the dock.`);
}

function closeDialog(id) {
  delete state.floating[id];
  state.docked = state.docked.filter((item) => item !== id);
  renderDock();
  renderFloats();
  setStatus(`Closed ${DIALOGS[id].title}.`);
}

function floatDialog(id, x, y) {
  state.docked = state.docked.filter((item) => item !== id);
  state.floating[id] = { x: Math.max(12, x), y: Math.max(48, y) };
  renderDock();
  renderFloats();
  setStatus(`${DIALOGS[id].title} is floating. Drag it back onto the right dock to attach it.`);
}

function dockDialog(id) {
  delete state.floating[id];
  if (!state.docked.includes(id)) state.docked.push(id);
  state.active = id;
  renderDock();
  renderFloats();
  setStatus(`${DIALOGS[id].title} is docked again.`);
}

function startDrag(event, id, from) {
  if (event.button !== 0) return;
  const startX = event.clientX;
  const startY = event.clientY;
  let moved = false;
  const origin = state.floating[id] || { x: startX, y: startY };

  function onMove(moveEvent) {
    const dx = moveEvent.clientX - startX;
    const dy = moveEvent.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    if (from === "dock" && !state.floating[id]) {
      floatDialog(id, moveEvent.clientX - 40, moveEvent.clientY - 12);
      from = "float";
    }
    if (state.floating[id]) {
      state.floating[id] = {
        x: origin.x + dx,
        y: origin.y + dy,
      };
      const win = floatLayer.querySelector(`[data-dialog="${id}"]`);
      if (win) {
        win.style.left = `${state.floating[id].x}px`;
        win.style.top = `${state.floating[id].y}px`;
      }
    }
    const overDock = hitDock(moveEvent.clientX, moveEvent.clientY);
    dock.classList.toggle("drop-target", overDock);
  }

  function onUp(upEvent) {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    dock.classList.remove("drop-target");
    if (moved && state.floating[id] && hitDock(upEvent.clientX, upEvent.clientY)) {
      dockDialog(id);
    }
  }

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function hitDock(x, y) {
  const box = dock.getBoundingClientRect();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

document.getElementById("menubar").addEventListener("click", (event) => {
  const button = event.target.closest("[data-menu]");
  if (!button) return;
  const name = button.dataset.menu;
  const open = button.classList.contains("open");
  document.querySelectorAll("[data-menu]").forEach((item) => item.classList.remove("open"));
  if (open) {
    menuPanel.hidden = true;
    return;
  }
  button.classList.add("open");
  menuPanel.hidden = false;
  menuPanel.innerHTML = MENUS[name]
    .map((item) => `<button type="button">${item}</button>`)
    .join("");
  menuPanel.querySelectorAll("button").forEach((item) => {
    item.addEventListener("click", () => {
      const label = item.textContent;
      if (label === "Fill and Stroke") openDialog("fill");
      else if (label === "Layers and Objects") openDialog("layers");
      else if (label === "Align and Distribute") openDialog("align");
      else setStatus(`${label} is a placeholder in this window spike.`);
      menuPanel.hidden = true;
      button.classList.remove("open");
    });
  });
});

document.getElementById("toolbox").addEventListener("click", (event) => {
  const button = event.target.closest("[data-tool]");
  if (!button) return;
  document.querySelectorAll(".tool").forEach((item) => item.classList.remove("active"));
  button.classList.add("active");
  document.getElementById("tool-controls").textContent =
    `${button.title} tool selected. This prototype only shows the window layout.`;
});

renderDock();
renderFloats();

const demo = new URLSearchParams(location.search).get("demo");
if (demo === "float") {
  floatDialog("fill", 520, 160);
  setStatus("Fill and Stroke is floating. Drag it back onto the right dock to attach it.");
}
