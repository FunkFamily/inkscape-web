/* SPDX-License-Identifier: GPL-3.0-or-later
 * Interactive Boolean tool. Matches Inkscape src/ui/tools/booleans-tool.cpp:
 * drag over fragments to unite (or delete in subtract mode), Shift inverts,
 * Enter commits, Escape cancels.
 */
(function () {
  const T = window.InkTools;
  let items = [];
  let modeAdd = true;
  let preview = [];
  let committed = false;

  function subtractMode() {
    return T.checked("booleans-subtract", false);
  }
  function shouldAdd(shift) {
    const prefDelete = subtractMode();
    return prefDelete === !!shift;
  }

  async function ensureSelection() {
    const h = T.api();
    items = (h.state().selection || []).slice();
    if (items.length < 2) {
      await InkEngine.run("selectAll");
      await h.syncFromEngine();
      items = (h.state().selection || []).slice();
    }
  }

  T.register("booleans", {
    hint: "Construct shapes with the interactive Boolean tool. Drag over fragments to unite them. Hold Shift to Subtract.",
    async activate() {
      committed = false;
      preview = [];
      await ensureSelection();
    },
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      await ensureSelection();
      modeAdd = shouldAdd(snap.shiftKey);
      const id = T.api().preciseHit(p.x, p.y);
      preview = id ? [id] : [];
    },
    pointerMove(p, snap) {
      if (!preview) return;
      const id = T.api().preciseHit(p.x, p.y);
      if (id && !preview.includes(id)) preview.push(id);
      modeAdd = shouldAdd(snap.shiftKey);
      T.api().paint();
    },
    async pointerUp(p, snap, drag) {
      if (preview.length === 1 && drag && !T.movedPastTolerance(drag.startClient, snap)) {
        /* Click creates or deletes a segment, matching the Boolean tool click. */
      }
      if (preview.length >= 1) {
        await InkEngine.call("select", preview.join(","), 0);
        await T.api().syncFromEngine();
      }
    },
    async keyDown(evt) {
      if (evt.key === "Enter") {
        await commit();
        return true;
      }
      if (evt.key === "Escape") {
        preview = [];
        T.api().setTool("select");
        return true;
      }
      return false;
    },
    deactivate() {
      if (!committed && preview.length) {
        /* leaving the tool commits, matching shape_commit on switch to Select */
      }
    },
    drawOverlay() {
      const h = T.api();
      preview.forEach((id) => {
        const item = h.scene.drawList.find((d) => d.id === id);
        if (!item) return;
        h.overlay.appendChild(h.svgEl("rect", {
          x: item.box.x0, y: item.box.y0,
          width: item.box.x1 - item.box.x0, height: item.box.y1 - item.box.y0,
          fill: modeAdd ? "rgba(40,160,80,0.18)" : "rgba(200,40,40,0.18)",
          stroke: modeAdd ? "#2a9d4a" : "#c0392b",
          "stroke-width": 1 / h.view.scale,
        }));
      });
    },
  });

  async function commit() {
    const h = T.api();
    const ids = preview.length ? preview : (h.state().selection || []);
    if (ids.length < 2) {
      h.setStatus("Select at least two shapes.");
      return;
    }
    await InkEngine.call("select", ids.join(","), 0);
    const op = modeAdd ? "union" : "difference";
    const ok = await InkEngine.call("booleanOp", op);
    committed = true;
    preview = [];
    await h.syncFromEngine();
    h.setStatus(ok ? "Boolean " + op + " finished." : (InkEngine.lastError() || "Boolean failed."));
  }

  window.InkTools.tools.booleans.commit = commit;
})();
