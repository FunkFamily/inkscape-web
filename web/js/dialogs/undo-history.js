/* Undo History dialog. Follows Inkscape src/ui/dialog/undo-history.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("history", `
    <ul id="history-list" class="history-list"></ul>
  `);

  D.ready(() => {
    async function refresh() {
      const raw = await InkEngine.query("history");
      let counts = { undo: 0, redo: 0 };
      try { counts = JSON.parse(raw); } catch (e) { /* keep defaults */ }
      const list = document.getElementById("history-list");
      list.replaceChildren();
      const open = document.createElement("li");
      open.textContent = "[unchanged]";
      list.appendChild(open);
      const events = D.events();
      const undoCount = Number(counts.undo) || 0;
      const start = Math.max(0, events.length - undoCount);
      events.slice(start).forEach((ev, i) => {
        const li = document.createElement("li");
        li.textContent = ev.name;
        li.onclick = async () => {
          const target = start + i + 1;
          const now = events.length;
          const delta = now - target;
          for (let n = 0; n < delta; n++) await InkEngine.call("undo");
          await D.editor().syncFromEngine();
        };
        list.appendChild(li);
      });
      if (!events.length && undoCount) {
        for (let i = 0; i < undoCount; i++) {
          const li = document.createElement("li");
          li.textContent = "Change " + (i + 1);
          list.appendChild(li);
        }
      }
    }
    window.addEventListener("ink-sync", refresh);
    refresh();
  });
})();
