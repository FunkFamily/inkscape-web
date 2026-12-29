/* SPDX-License-Identifier: GPL-3.0-or-later
 * Interactive Boolean tool. Matches Inkscape src/ui/tools/booleans-tool.cpp
 * and booleans-builder.cpp: overlapping shapes are split into fragments,
 * click or drag chooses fragments, Enter keeps the chosen pieces.
 */
(function () {
  const T = window.InkTools;
  let items = [];
  let modeAdd = true;
  let preview = [];
  let committed = false;
  let fragments = [];
  let originals = [];
  let building = Promise.resolve();

  function subtractMode() {
    return T.checked("booleans-subtract", false);
  }
  function shouldAdd(shift) {
    const prefDelete = subtractMode();
    return prefDelete === !!shift;
  }

  function drawIds() {
    return T.api().scene.drawList.map((d) => d.id);
  }

  async function duplicateIds(ids) {
    await InkEngine.call("select", ids.join(","), 0);
    await InkEngine.run("duplicate");
    await T.api().syncFromEngine();
    return (T.api().state().selection || []).slice();
  }

  async function boolCopies(idA, idB, op) {
    const copies = await duplicateIds([idA, idB]);
    if (copies.length < 2) return null;
    await InkEngine.call("select", copies.join(","), 0);
    const ok = await InkEngine.call("booleanOp", op);
    await T.api().syncFromEngine();
    if (!ok) return null;
    const sel = T.api().state().selection || [];
    return sel[0] || null;
  }

  async function clearIds(ids) {
    if (!ids.length) return;
    await InkEngine.call("select", ids.join(","), 0);
    await InkEngine.call("deleteSelection");
    await T.api().syncFromEngine();
  }

  async function buildFragments(ids) {
    fragments = [];
    if (ids.length < 2) return;
    const made = [];
    const ab = await boolCopies(ids[0], ids[1], "difference");
    if (ab) made.push(ab);
    const ba = await boolCopies(ids[1], ids[0], "difference");
    if (ba) made.push(ba);
    const both = await boolCopies(ids[0], ids[1], "intersection");
    if (both) made.push(both);
    fragments = made.filter(Boolean).map((id) => ({ id, selected: false }));
    await InkEngine.call("select", ids.join(","), 0);
    await InkEngine.run("setAttr", "visible", "false");
    await T.api().syncFromEngine();
  }

  async function restoreOriginals() {
    if (!originals.length) return;
    await InkEngine.call("select", originals.join(","), 0);
    await InkEngine.run("setAttr", "visible", "true");
    const extra = fragments.map((f) => f.id);
    await clearIds(extra);
    fragments = [];
    await T.api().syncFromEngine();
  }

  function fragmentAt(p) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    for (let i = fragments.length - 1; i >= 0; i--) {
      const obj = T.api().scene.find(fragments[i].id);
      if (!obj || !obj.d) continue;
      if (ctx.isPointInPath(new Path2D(obj.d), p.x, p.y)) return fragments[i];
    }
    return null;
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
      originals = items.slice();
      building = originals.length >= 2 ? buildFragments(originals) : Promise.resolve();
      await building;
    },
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      modeAdd = shouldAdd(snap.shiftKey);
      const frag = fragmentAt(p);
      preview = frag ? [frag.id] : [];
      if (frag) frag.selected = modeAdd;
    },
    pointerMove(p, snap) {
      const frag = fragmentAt(p);
      if (frag && !preview.includes(frag.id)) {
        preview.push(frag.id);
        frag.selected = shouldAdd(snap.shiftKey);
      }
      modeAdd = shouldAdd(snap.shiftKey);
      T.api().paint();
    },
    async pointerUp() {
      T.api().paint();
    },
    async keyDown(evt) {
      if (evt.key === "Enter") {
        await commit();
        return true;
      }
      if (evt.key === "Escape") {
        await restoreOriginals();
        preview = [];
        T.api().setTool("select");
        return true;
      }
      return false;
    },
    async deactivate() {
      if (!committed && fragments.length) await restoreOriginals();
    },
    drawOverlay() {
      const h = T.api();
      fragments.forEach((frag) => {
        const item = h.scene.drawList.find((d) => d.id === frag.id);
        if (!item || !item.obj.d) return;
        h.overlay.appendChild(h.svgEl("path", {
          d: item.obj.d,
          fill: frag.selected ? (modeAdd ? "rgba(40,160,80,0.28)" : "rgba(200,40,40,0.28)") : "rgba(40,160,80,0.08)",
          stroke: frag.selected ? "#2a9d4a" : "#2b6cb0",
          "stroke-width": 1 / h.view.scale,
        }));
      });
    },
  });

  async function commit() {
    const h = T.api();
    await building;
    if (fragments.length) {
      const any = fragments.some((f) => f.selected);
      const keep = fragments.filter((f) => !any || f.selected).map((f) => f.id);
      const drop = fragments.filter((f) => any && !f.selected).map((f) => f.id);
      if (keep.length > 1) {
        await InkEngine.call("select", keep.join(","), 0);
        await InkEngine.call("booleanOp", modeAdd ? "union" : "difference");
      } else if (keep.length === 1) {
        await InkEngine.call("select", keep[0], 0);
      }
      await clearIds(drop.concat(originals));
      fragments = [];
      originals = [];
      committed = true;
      preview = [];
      await h.syncFromEngine();
      h.setStatus("Boolean fragments finished.");
      return;
    }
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
  window.InkTools.tools.booleans.selectFragmentAt = async function (p) {
    const frag = fragmentAt(p);
    if (!frag) return null;
    frag.selected = true;
    preview = [frag.id];
    return frag.id;
  };
})();
