/* Layers and Objects dialog, matching Inkscape src/ui/dialog/objects.cpp
 * and share/ui/dialog-objects.glade.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const C = window.InkDialogCommon;

  C.body("layers", `
    <div class="objects-header">
      <button type="button" id="btn-layer-add" title="Add layer">+</button>
      <span class="spacer"></span>
      <button type="button" id="btn-layer-up" title="Raise selection one step">↑</button>
      <button type="button" id="btn-layer-down" title="Lower selection one step">↓</button>
      <button type="button" id="btn-layer-del" title="Delete selected items">🗑</button>
      <button type="button" id="objects-settings-btn" title="Layers and Objects dialog settings">⚙</button>
      <input type="search" id="objects-search" placeholder="Search" aria-label="Search objects">
    </div>
    <div id="objects-settings" class="objects-settings" hidden>
      <label class="check"><input type="checkbox" id="objects-layers-only"> Only show layers</label>
      <label class="check"><input type="checkbox" id="objects-expand" checked> Expand to display selection</label>
      <p class="hint">Fade Other Objects on Canvas</p>
      <label class="check"><input type="radio" name="objects-fade" value="never" checked> Never</label>
      <label class="check"><input type="radio" name="objects-fade" value="group"> When in Groups</label>
      <label class="check"><input type="radio" name="objects-fade" value="layer"> When in Groups or Layers</label>
    </div>
    <div id="object-blend-pop" class="objects-settings" hidden>
      <label>Opacity <input type="range" id="object-opacity-slider" min="0" max="100" value="100"></label>
      <p class="hint">Blend mode</p>
      <div id="object-blend-modes" class="btn-row"></div>
    </div>
    <ul id="layer-list" class="objects-tree"></ul>
    <button type="button" id="btn-layer-dup" hidden>Duplicate</button>
  `);

  const BLENDS = ["normal", "multiply", "screen", "darken", "lighten", "overlay", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];
  const expanded = new Set();
  let fadeMode = "never";
  let popupId = null;

  function matchesSearch(obj, term) {
    if (!term) return true;
    const hay = ((obj.label || "") + " " + (obj.id || "") + " " + (obj.type || "")).toLowerCase();
    if (hay.includes(term)) return true;
    return (obj.children || []).some((c) => matchesSearch(c, term));
  }

  function walk(nodes, fn, depth, parentLayer) {
    (nodes || []).forEach((obj) => fn(obj, depth, parentLayer));
  }

  function render() {
    const ed = C.editor();
    const list = document.getElementById("layer-list");
    if (!ed || !list) return;
    const st = ed.state();
    if (!st) return;
    const term = (document.getElementById("objects-search").value || "").toLowerCase();
    const layersOnly = document.getElementById("objects-layers-only").checked;
    const expandSel = document.getElementById("objects-expand").checked;
    const selection = st.selection || [];
    list.replaceChildren();

    function addRow(obj, depth, parentLayer) {
      if (layersOnly && obj.type !== "layer") return;
      if (!matchesSearch(obj, term)) return;
      const li = document.createElement("li");
      li.dataset.id = obj.id;
      li.dataset.type = obj.type;
      li.style.paddingLeft = 4 + depth * 14 + "px";
      const isSel = selection.includes(obj.id);
      const isLayer = obj.type === "layer";
      if (obj.id === st.currentLayer || isSel) li.classList.add("current");
      if (isSel) li.classList.add("selected");

      const twist = document.createElement("button");
      twist.type = "button";
      twist.className = "twist";
      const hasKids = (obj.children || []).length > 0 && !layersOnly;
      const open = expanded.has(obj.id) || (expandSel && (obj.children || []).some((c) => selection.includes(c.id) || (c.children || []).some((g) => selection.includes(g.id))));
      if (open) expanded.add(obj.id);
      twist.textContent = hasKids ? (expanded.has(obj.id) ? "▾" : "▸") : "";
      twist.disabled = !hasKids;
      twist.addEventListener("click", (evt) => {
        evt.stopPropagation();
        if (expanded.has(obj.id)) expanded.delete(obj.id);
        else expanded.add(obj.id);
        render();
      });

      const swatch = document.createElement("span");
      swatch.className = "obj-swatch";
      swatch.style.background = obj.fill && obj.fill !== "none" && String(obj.fill)[0] === "#" ? obj.fill : "#888";
      swatch.title = "Highlight colour";

      const name = document.createElement("span");
      name.className = "obj-name";
      name.textContent = obj.label || obj.inkscapeLabel || obj.id;
      name.title = obj.id;

      const blend = document.createElement("button");
      blend.type = "button";
      blend.className = "icon-btn";
      const opacity = obj.opacity == null ? 1 : obj.opacity;
      blend.textContent = opacity < 1 || (obj.mixBlendMode && obj.mixBlendMode !== "normal") ? "◐" : "○";
      blend.title = "Opacity: " + Math.round(opacity * 1000) / 10 + "%  Blend mode: " + (obj.mixBlendMode || "normal");
      blend.addEventListener("click", (evt) => {
        evt.stopPropagation();
        popupId = obj.id;
        document.getElementById("object-blend-pop").hidden = false;
        document.getElementById("object-opacity-slider").value = Math.round(opacity * 100);
      });

      const eye = document.createElement("button");
      eye.type = "button";
      eye.className = "icon-btn";
      eye.textContent = obj.visible === false ? "◌" : "👁";
      eye.title = obj.visible === false ? "Show" : "Hide";
      eye.addEventListener("click", async (evt) => {
        evt.stopPropagation();
        if (obj.type === "layer") {
          await InkEngine.call("toggleLayer", obj.id);
          await C.reloadFromSavedSvg();
          return;
        }
        else {
          await InkEngine.call("select", obj.id, 0);
          await InkEngine.run("setAttr", "visible", obj.visible === false ? "true" : "false");
        }
        await C.sync();
      });

      const lock = document.createElement("button");
      lock.type = "button";
      lock.className = "icon-btn";
      lock.textContent = obj.locked ? "🔒" : "🔓";
      lock.title = obj.locked ? "Unlock" : "Lock";
      lock.addEventListener("click", async (evt) => {
        evt.stopPropagation();
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.run("setAttr", "locked", obj.locked ? "false" : "true");
        await C.sync();
      });

      li.append(twist, swatch, name, blend, eye, lock);
      li.addEventListener("click", async (evt) => {
        if (obj.type === "layer") await InkEngine.call("setCurrentLayer", obj.id);
        else await InkEngine.call("select", obj.id, evt.shiftKey ? 1 : 0);
        await C.sync();
      });
      li.addEventListener("dblclick", async () => {
        const next = prompt(obj.type === "layer" ? "Layer name" : "Object label", obj.label || obj.id);
        if (!next) return;
        if (obj.type === "layer") await InkEngine.call("renameLayer", obj.id, next);
        else {
          await InkEngine.call("select", obj.id, 0);
          await InkEngine.run("setAttr", "label", next);
        }
        await C.sync();
      });
      li.draggable = true;
      li.addEventListener("dragstart", (evt) => {
        evt.dataTransfer.setData("text/plain", obj.id);
      });
      li.addEventListener("dragover", (evt) => evt.preventDefault());
      li.addEventListener("drop", async (evt) => {
        evt.preventDefault();
        const src = evt.dataTransfer.getData("text/plain");
        if (!src || src === obj.id) return;
        await reorder(src, obj.id);
      });
      list.appendChild(li);

      if (hasKids && expanded.has(obj.id) && !layersOnly) {
        (obj.children || []).slice().reverse().forEach((child) => addRow(child, depth + 1, isLayer ? obj : parentLayer));
      }
    }

    (st.layers || []).slice().reverse().forEach((layer) => addRow(layer, 0, layer));
    applyFade();
  }

  async function reorder(srcId, destId) {
    const ed = C.editor();
    const dest = ed.scene.find(destId);
    if (!dest) return;
    if (dest.type === "layer") {
      await InkEngine.call("select", srcId, 0);
      await InkEngine.run("moveToLayer", destId);
      await C.reloadFromSavedSvg();
      return;
    }
    await C.rewriteSvg((doc) => {
      const src = doc.getElementById(srcId);
      const target = doc.getElementById(destId);
      if (!src || !target || !target.parentNode) return;
      target.parentNode.insertBefore(src, target);
    });
  }

  function applyFade() {
    const ed = C.editor();
    if (!ed) return;
    const canvas = document.getElementById("gpu-canvas");
    if (!canvas) return;
    canvas.style.opacity = "1";
    document.body.dataset.fadeMode = fadeMode;
  }

  async function raise(toEnd) {
    const st = C.editor().state();
    const sel = (st && st.selection) || [];
    if (!sel.length) {
      if (toEnd) await InkEngine.run("raise");
      return;
    }
    await InkEngine.call(toEnd ? "raiseFront" : "raise");
    await C.sync();
  }

  async function lower(toEnd) {
    await InkEngine.call(toEnd ? "lowerBack" : "lower");
    await C.sync();
  }

  C.ready(() => {
    const modes = document.getElementById("object-blend-modes");
    BLENDS.forEach((mode) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = mode;
      b.addEventListener("click", async () => {
        if (!popupId) return;
        await InkEngine.call("select", popupId, 0);
        await InkEngine.run("setAttr", "mix-blend-mode", mode);
        await C.sync();
      });
      modes.appendChild(b);
    });

    document.getElementById("btn-layer-add").onclick = async () => {
      await InkEngine.call("addLayer", "");
      await C.reloadFromSavedSvg();
      const st = C.editor().state();
      const layer = (st.layers || []).find((l) => l.id === st.currentLayer);
      const next = window.prompt("Layer name", (layer && layer.label) || "Layer");
      if (next && layer) {
        await InkEngine.call("renameLayer", layer.id, next);
        await C.reloadFromSavedSvg();
      }
    };
    document.getElementById("btn-layer-dup").onclick = async () => {
      await InkEngine.run("duplicateLayer", C.editor().state().currentLayer);
      await C.reloadFromSavedSvg();
    };
    document.getElementById("btn-layer-del").onclick = async () => {
      const sel = C.selectedIds();
      if (sel.length) await InkEngine.call("deleteSelection");
      else await InkEngine.call("deleteLayer", C.editor().state().currentLayer);
      await C.reloadFromSavedSvg();
    };
    document.getElementById("btn-layer-up").onclick = (evt) => raise(evt.shiftKey);
    document.getElementById("btn-layer-down").onclick = (evt) => lower(evt.shiftKey);
    document.getElementById("objects-settings-btn").onclick = () => {
      const box = document.getElementById("objects-settings");
      box.hidden = !box.hidden;
    };
    document.getElementById("objects-search").addEventListener("input", render);
    document.getElementById("objects-layers-only").addEventListener("change", render);
    document.getElementById("objects-expand").addEventListener("change", render);
    document.querySelectorAll('input[name="objects-fade"]').forEach((r) => {
      r.addEventListener("change", () => { if (r.checked) { fadeMode = r.value; applyFade(); } });
    });
    document.getElementById("object-opacity-slider").addEventListener("change", async (e) => {
      if (!popupId) return;
      await InkEngine.call("select", popupId, 0);
      await InkEngine.call("setOpacity", Number(e.target.value) / 100);
      await C.sync();
    });

    window.InkLayersDialog = { render };
    window.addEventListener("ink-sync", render);
    render();
  });
})();
