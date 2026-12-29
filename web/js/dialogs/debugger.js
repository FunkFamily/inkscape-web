/* Debugger dialog. Follows Inkscape src/ui/dialog/debug.cpp (Memory and Messages).
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("debug", `
    <div class="dlg-tabs">
      <button type="button" data-db="mem" class="active">Memory</button>
      <button type="button" data-db="msg">Messages</button>
    </div>
    <div data-db-pane="mem">
      <pre id="debug-mem" class="hint"></pre>
    </div>
    <div data-db-pane="msg" hidden>
      <pre id="debug-msg" class="hint"></pre>
    </div>
    <button type="button" id="debug-refresh">Refresh</button>
  `);

  D.ready(() => {
    const root = document.querySelector('[data-dialog="debug"]');
    D.tabs(root, "db");
    const messages = [];
    const orig = D.editor().setStatus;
    D.editor().setStatus = function (text) {
      messages.push(String(text));
      if (messages.length > 100) messages.shift();
      return orig.call(this, text);
    };

    function refresh() {
      const ed = D.editor();
      const mem = {
        objects: ed.scene.drawList.length,
        selection: (ed.state() && ed.state().selection) || [],
        zoom: ed.view.scale,
        undoBytes: InkEngine.undoBytes ? InkEngine.undoBytes() : 0,
        undoDepth: InkEngine.undoDepth ? InkEngine.undoDepth() : 0,
      };
      if (performance && performance.memory) {
        mem.jsHeapUsed = performance.memory.usedJSHeapSize;
        mem.jsHeapTotal = performance.memory.totalJSHeapSize;
      }
      document.getElementById("debug-mem").textContent = JSON.stringify(mem, null, 2);
      document.getElementById("debug-msg").textContent = messages.join("\n");
    }
    document.getElementById("debug-refresh").onclick = refresh;
    window.addEventListener("ink-sync", refresh);
    refresh();
  });
})();
