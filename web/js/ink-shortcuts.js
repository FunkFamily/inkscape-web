/* Default Inkscape keyboard shortcuts from share/keys/inkscape.xml. */
(function () {
  const KEY_FROM_EVENT = {
    " ": "space",
    Spacebar: "space",
    "+": "plus",
    "=": "equal",
    "-": "minus",
    _: "underscore",
    "%": "percent",
    "#": "numbersign",
    "|": "bar",
    "?": "question",
    "!": "exclam",
    "`": "grave",
    "~": "asciitilde",
    "*": "asterisk",
    "/": "slash",
    "&": "ampersand",
    "^": "asciicircum",
    "(": "parenleft",
    ")": "parenright",
    ".": "period",
    ",": "comma",
    ">": "greater",
    "<": "less",
    "[": "bracketleft",
    "]": "bracketright",
    Backspace: "BackSpace",
    PageUp: "Page_Up",
    PageDown: "Page_Down",
    Delete: "Delete",
    Insert: "Insert",
    Escape: "Escape",
    Tab: "Tab",
    Home: "Home",
    End: "End",
    Enter: "Return",
  };

  const CODE_KEYS = {
    NumpadAdd: "KP_Add",
    NumpadSubtract: "KP_Subtract",
    NumpadMultiply: "KP_Multiply",
    NumpadDivide: "KP_Divide",
    NumpadDecimal: "KP_Decimal",
    NumpadEnter: "KP_Enter",
    Numpad0: "KP_0",
    Numpad1: "KP_1",
    Numpad2: "KP_2",
    Numpad3: "KP_3",
    Numpad4: "KP_4",
    Numpad5: "KP_5",
    Numpad6: "KP_6",
    Numpad7: "KP_7",
    Numpad8: "KP_8",
    Numpad9: "KP_9",
    NumpadHome: "KP_Home",
    NumpadEnd: "KP_End",
    NumpadPageUp: "KP_Page_Up",
    NumpadPageDown: "KP_Page_Down",
    NumpadDelete: "KP_Delete",
  };

  function normalizeBindKey(raw) {
    return String(raw || "")
      .trim()
      .replace(/<primary>/gi, "primary+")
      .replace(/<ctrl>/gi, "primary+")
      .replace(/<shift>/gi, "shift+")
      .replace(/<alt>/gi, "alt+")
      .replace(/<meta>/gi, "meta+")
      .replace(/\s+/g, "");
  }

  function eventKeyName(evt) {
    if (CODE_KEYS[evt.code]) return CODE_KEYS[evt.code];
    if (KEY_FROM_EVENT[evt.key]) return KEY_FROM_EVENT[evt.key];
    if (/^F\d+$/.test(evt.key)) return evt.key;
    if (evt.key && evt.key.length === 1) return evt.key.toLowerCase();
    return evt.key;
  }

  function eventChord(evt) {
    const parts = [];
    if (evt.ctrlKey || evt.metaKey) parts.push("primary");
    if (evt.altKey) parts.push("alt");
    if (evt.shiftKey) parts.push("shift");
    parts.push(eventKeyName(evt));
    return parts.join("+");
  }

  function chordsMatch(bindKey, evt) {
    const want = normalizeBindKey(bindKey);
    const got = eventChord(evt);
    if (want === got) return true;
    // Shifted punctuation often arrives as the shifted character without a Shift flag in the bind.
    const bare = eventKeyName(evt);
    if (!evt.ctrlKey && !evt.metaKey && !evt.altKey && want === bare) return true;
    if ((evt.ctrlKey || evt.metaKey) && !evt.altKey && want === "primary+" + bare) return true;
    if ((evt.ctrlKey || evt.metaKey) && evt.shiftKey && !evt.altKey && want === "primary+shift+" + bare) return true;
    if (evt.shiftKey && !evt.ctrlKey && !evt.metaKey && !evt.altKey && want === "shift+" + bare) return true;
    if (evt.altKey && !evt.ctrlKey && !evt.metaKey && want === (evt.shiftKey ? "shift+alt+" : "alt+") + bare) return true;
    return false;
  }

  function findBind(evt) {
    const binds = (window.InkActions.catalogs.shortcuts && window.InkActions.catalogs.shortcuts.binds) || [];
    for (let i = binds.length - 1; i >= 0; i -= 1) {
      const bind = binds[i];
      if (!bind.keys || !bind.keys.length) continue;
      if (bind.keys.some((key) => chordsMatch(key, evt))) return bind;
    }
    return null;
  }

  function typingInField(evt) {
    return evt.target && evt.target.matches && evt.target.matches("input, textarea, select");
  }

  async function onKey(evt) {
    if (!window.InkActions || !window.InkActions.catalogs.shortcuts) return;
    if (evt.code === "Space") return;
    if (typingInField(evt) && evt.key !== "F12" && evt.key !== "Escape") return;
    const bind = findBind(evt);
    if (!bind) return;
    evt.preventDefault();
    evt.stopImmediatePropagation();
    await window.InkActions.activate(bind.gaction);
  }

  async function boot() {
    await window.InkActions.loadCatalogs();
    window.addEventListener("keydown", onKey, true);
    window.InkShortcuts = { findBind, eventChord, chordsMatch };
    window.dispatchEvent(new Event("ink-shortcuts-ready"));
    if (new URLSearchParams(location.search).get("selftest") === "1") {
      await waitForEditor();
      await runSelfTest();
    }
  }

  function waitForEditor() {
    if (window.InkEditor && window.InkMenus) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setInterval(() => {
        if (window.InkEditor && window.InkMenus) {
          clearInterval(timer);
          resolve();
        }
      }, 50);
    });
  }

  function countMenuItems(nodes) {
    let n = 0;
    (nodes || []).forEach((node) => {
      if (node.type === "item") n += 1;
      if (node.type === "submenu") n += countMenuItems(node.children);
    });
    return n;
  }

  async function runSelfTest() {
    const results = [];
    const menus = window.InkActions.catalogs.menus;
    const shortcuts = window.InkActions.catalogs.shortcuts;
    const actions = window.InkActions.catalogs.actions;
    const menuCount = (menus.menus || []).reduce((sum, menu) => sum + countMenuItems(menu.children), 0);
    results.push({ name: "menu-item-count", ok: menuCount === 226, detail: String(menuCount) });
    results.push({ name: "shortcut-bind-count", ok: shortcuts.bindCount === 280 || shortcuts.binds.length === 280, detail: String(shortcuts.binds.length) });
    results.push({ name: "action-count", ok: actions.actions.length === 349, detail: String(actions.actions.length) });

    document.querySelector('[data-menu="edit"]').click();
    const labels = Array.from(document.querySelectorAll("#menu-panel .menu-row span:first-child")).map((el) => el.textContent);
    results.push({ name: "edit-menu-has-cut", ok: labels.includes("Cut"), detail: labels.slice(0, 8).join(",") });
    results.push({ name: "edit-menu-has-paste-options", ok: labels.includes("Paste Options"), detail: labels.join("|") });
    document.body.click();

    document.querySelector('[data-menu="file"]').click();
    const fileLabels = Array.from(document.querySelectorAll("#menu-panel .menu-row span:first-child")).map((el) => el.textContent);
    results.push({ name: "file-menu-has-save-as", ok: fileLabels.includes("Save As..."), detail: fileLabels.join("|") });
    document.body.click();

    await window.InkActions.activate("app.document-new");
    await InkEngine.call("addRect", 40, 40, 80, 50);
    await window.InkEditor.syncFromEngine();
    const before = (window.InkEditor.scene.drawList || []).length;
    await window.InkActions.activate("app.duplicate");
    const after = (window.InkEditor.scene.drawList || []).length;
    results.push({ name: "duplicate-adds-object", ok: after === before + 1, detail: before + "->" + after });

    await window.InkActions.activate("win.select-none");
    const cleared = ((window.InkEditor.state() && window.InkEditor.state().selection) || []).length === 0;
    results.push({ name: "deselect-clears-selection", ok: cleared, detail: String((window.InkEditor.state().selection || []).length) });

    await window.InkActions.activate("win.canvas-zoom-1-1");
    results.push({ name: "zoom-1-1", ok: Math.abs(window.InkEditor.view.scale - 1) < 0.001, detail: String(window.InkEditor.view.scale) });

    const unwired = await window.InkActions.activate("app.path-inset");
    results.push({ name: "unwired-inset-stays-unmatched", ok: unwired.wired === false, detail: JSON.stringify(unwired) });

    results.push({
      name: "help-faq-url",
      ok: window.InkActions.helpUrls["help-url-faq"] === "https://inkscape.org/en/learn/faq/",
      detail: window.InkActions.helpUrls["help-url-faq"],
    });

    const failed = results.filter((row) => !row.ok);
    const pre = document.createElement("pre");
    pre.id = "selftest-results";
    pre.textContent = JSON.stringify({ ok: failed.length === 0, failed: failed.length, results }, null, 2);
    document.body.appendChild(pre);
    document.title = failed.length ? "selftest-fail" : "selftest-ok";
    window.InkSelfTest = { ok: failed.length === 0, results };
  }

  boot().catch((err) => {
    const status = document.getElementById("status");
    if (status) status.textContent = err.message;
  });
})();
