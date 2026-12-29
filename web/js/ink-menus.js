/* Full Inkscape menu tree, nested submenus, and a command palette. */
(function () {
  const menuPanel = document.getElementById("menu-panel");
  let flyout = null;
  let palette = null;

  function closeMenus() {
    menuPanel.hidden = true;
    menuPanel.replaceChildren();
    if (flyout) flyout.remove();
    flyout = null;
    document.querySelectorAll("[data-menu]").forEach((item) => item.classList.remove("open"));
  }

  function prettyShortcut(raw) {
    if (!raw) return "";
    return raw
      .replace(/<primary>/gi, "Ctrl+")
      .replace(/<ctrl>/gi, "Ctrl+")
      .replace(/<shift>/gi, "Shift+")
      .replace(/<alt>/gi, "Alt+")
      .replace(/<meta>/gi, "Meta+")
      .replace(/KP_/g, "Num ")
      .replace(/Page_Up/g, "Page Up")
      .replace(/Page_Down/g, "Page Down")
      .replace(/numbersign/g, "#")
      .replace(/plus/g, "+")
      .replace(/minus/g, "-");
  }

  function itemAction(item) {
    if (item.target) return item.action + "('" + item.target + "')";
    return item.action;
  }

  function makeRow(item) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "menu-row";
    const label = document.createElement("span");
    label.textContent = item.label;
    const action = item.type === "item" ? itemAction(item) : "";
    if (item.type === "item" && window.InkActions && !window.InkActions.isWired(action)) {
      label.className = "later";
      row.title = "Listed from Inkscape. This command is not implemented yet.";
    }
    row.appendChild(label);
    if (item.type === "submenu") {
      const caret = document.createElement("span");
      caret.className = "caret";
      caret.textContent = "▸";
      row.appendChild(caret);
    } else {
      const shortcut = window.InkActions ? window.InkActions.shortcutFor(item.action, item.target) : "";
      if (shortcut) {
        const hint = document.createElement("span");
        hint.className = "shortcut";
        hint.textContent = prettyShortcut(shortcut);
        row.appendChild(hint);
      }
    }
    return row;
  }

  function renderNodes(nodes, host) {
    nodes.forEach((item) => {
      if (item.type === "sep") {
        host.appendChild(document.createElement("hr"));
        return;
      }
      const row = makeRow(item);
      if (item.type === "submenu") {
        row.addEventListener("mouseenter", () => openFlyout(row, item));
        row.addEventListener("click", (event) => {
          event.stopPropagation();
          openFlyout(row, item);
        });
      } else {
        row.addEventListener("click", async (event) => {
          event.stopPropagation();
          closeMenus();
          await window.InkActions.activate(itemAction(item), item.target);
        });
      }
      host.appendChild(row);
    });
    if (!nodes.length) {
      const empty = document.createElement("div");
      empty.className = "menu-empty";
      empty.textContent = "No items";
      host.appendChild(empty);
    }
  }

  function openFlyout(anchor, item) {
    if (flyout) flyout.remove();
    flyout = document.createElement("div");
    flyout.className = "menu-flyout";
    renderNodes(item.children || [], flyout);
    document.body.appendChild(flyout);
    const box = anchor.getBoundingClientRect();
    flyout.style.left = Math.min(box.right, window.innerWidth - flyout.offsetWidth - 8) + "px";
    flyout.style.top = Math.min(box.top, window.innerHeight - flyout.offsetHeight - 8) + "px";
    anchor.classList.add("open");
  }

  function openMenu(button) {
    const name = button.dataset.menu;
    const menus = (window.InkActions.catalogs.menus && window.InkActions.catalogs.menus.menus) || [];
    const menu = menus.find((entry) => entry.id === name);
    const open = button.classList.contains("open");
    closeMenus();
    if (open || !menu) return;
    button.classList.add("open");
    menuPanel.hidden = false;
    menuPanel.style.left = button.offsetLeft + "px";
    renderNodes(menu.children, menuPanel);
  }

  function replaceMenubar() {
    const nav = document.querySelector(".menu-nav");
    const clone = nav.cloneNode(true);
    nav.replaceWith(clone);
    clone.addEventListener("click", (event) => {
      const button = event.target.closest("[data-menu]");
      if (!button) return;
      event.stopPropagation();
      openMenu(button);
    });
  }

  function togglePalette() {
    if (palette) {
      palette.remove();
      palette = null;
      return;
    }
    palette = document.createElement("div");
    palette.className = "command-palette";
    palette.innerHTML = '<input type="search" placeholder="Search commands" aria-label="Command palette"><div class="hits"></div><p class="hint">Enter runs the first match. Esc closes.</p>';
    document.body.appendChild(palette);
    const input = palette.querySelector("input");
    const hits = palette.querySelector(".hits");
    const actions = (window.InkActions.catalogs.actions && window.InkActions.catalogs.actions.actions) || [];

    function render(query) {
      const q = query.trim().toLowerCase();
      hits.replaceChildren();
      actions
        .filter((action) => !q || action.name.includes(q) || (action.label || "").toLowerCase().includes(q))
        .slice(0, 40)
        .forEach((action, index) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = index === 0 ? "active" : "";
          const wired = window.InkActions.isWired(action.name) || window.InkActions.isWired("app." + action.name) || window.InkActions.isWired("win." + action.name) || window.InkActions.isWired("doc." + action.name);
          button.textContent = (action.label || action.name) + "  (" + action.name + ")" + (wired ? "" : " — not implemented");
          button.addEventListener("click", async () => {
            togglePalette();
            await window.InkActions.activate(action.name.includes(".") ? action.name : "app." + action.name);
          });
          hits.appendChild(button);
        });
    }

    render("");
    input.addEventListener("input", () => render(input.value));
    input.addEventListener("keydown", async (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        togglePalette();
      }
      if (event.key === "Enter") {
        event.preventDefault();
        const first = hits.querySelector("button");
        if (first) first.click();
      }
    });
    input.focus();
  }

  async function boot() {
    await window.InkActions.loadCatalogs();
    replaceMenubar();
    document.addEventListener("click", (event) => {
      if (!event.target.closest("#menubar") && !event.target.closest(".menu-flyout")) closeMenus();
    });
    window.InkMenus = { closeMenus, togglePalette, openMenu };
    window.dispatchEvent(new Event("ink-menus-ready"));
  }

  boot().catch((err) => {
    const status = document.getElementById("status");
    if (status) status.textContent = err.message;
  });
})();
