/* SPDX-License-Identifier: GPL-2.0-or-later
 * Path Effects dialog, matching Inkscape's Live Path Effects editor layout:
 * add box, selection info, effect list, and parameters for the current effect.
 */
(function (global) {
  let currentId = null;
  let showExperimental = false;

  function root() {
    return document.getElementById("lpe-root");
  }

  function renderShell() {
    const el = root();
    if (!el || el.dataset.ready) return;
    el.dataset.ready = "1";
    el.innerHTML = `
      <div class="lpe-add">
        <input type="search" id="lpe-search" placeholder="Add Live Path Effect" autocomplete="off">
        <label class="check lpe-exp"><input type="checkbox" id="lpe-experimental"> Show experimental</label>
        <div class="lpe-gallery" id="lpe-gallery" hidden></div>
      </div>
      <p class="hint" id="lpe-selection">Select a path, shape, clone or group</p>
      <div class="lpe-list" id="lpe-list"></div>
      <div class="lpe-params" id="lpe-params"></div>
      <div class="lpe-actions">
        <button type="button" id="lpe-flatten" title="Flatten path effect(s)">Flatten</button>
      </div>
    `;
    const search = el.querySelector("#lpe-search");
    const gallery = el.querySelector("#lpe-gallery");
    search.addEventListener("focus", () => { gallery.hidden = false; fillGallery(search.value); });
    search.addEventListener("input", () => { gallery.hidden = false; fillGallery(search.value); });
    el.querySelector("#lpe-experimental").addEventListener("change", (evt) => {
      showExperimental = evt.target.checked;
      fillGallery(search.value);
    });
    el.querySelector("#lpe-flatten").onclick = async () => {
      await global.InkLPE.flattenSelection();
      await refresh();
      if (global.InkEditor) await global.InkEditor.syncFromEngine();
    };
    document.addEventListener("click", (evt) => {
      if (!el.contains(evt.target)) gallery.hidden = true;
    });
  }

  function fillGallery(query) {
    const gallery = document.getElementById("lpe-gallery");
    if (!gallery) return;
    const q = (query || "").trim().toLowerCase();
    const items = global.InkLPECatalog.visible(showExperimental).filter((e) => {
      if (!q) return true;
      return e.label.toLowerCase().includes(q) || e.key.toLowerCase().includes(q) || e.description.toLowerCase().includes(q);
    });
    const favs = favoriteKeys();
    const groups = {};
    items.forEach((e) => {
      const cat = favs.includes(e.key) ? "Favorites" : (global.InkLPECatalog.CATEGORY_LABEL[e.category] || e.category);
      (groups[cat] || (groups[cat] = [])).push(e);
    });
    Object.keys(groups).forEach((cat) => groups[cat].sort((a, b) => a.label.localeCompare(b.label)));
    gallery.replaceChildren();
    const order = ["Favorites", "Edit/Tools", "Distort", "Generate", "Convert", "Experimental"];
    order.concat(Object.keys(groups).filter((cat) => !order.includes(cat))).forEach((cat) => {
      if (!groups[cat]) return;
      const h = document.createElement("div");
      h.className = "lpe-cat";
      h.textContent = cat;
      gallery.appendChild(h);
      groups[cat].forEach((effect) => {
        const row = document.createElement("div");
        row.className = "lpe-pick-row";
        const b = document.createElement("button");
        b.type = "button";
        b.className = "lpe-pick";
        b.title = effect.description;
        b.textContent = effect.label;
        b.onclick = async () => {
          gallery.hidden = true;
          document.getElementById("lpe-search").value = "";
          await global.InkLPE.applyToSelection(effect.key);
          await refresh();
          if (global.InkEditor) await global.InkEditor.syncFromEngine();
        };
        const star = document.createElement("button");
        star.type = "button";
        star.className = "lpe-fav";
        star.title = favs.includes(effect.key) ? "Remove from favorites" : "Add to favorites";
        star.textContent = favs.includes(effect.key) ? "★" : "☆";
        star.onclick = (evt) => {
          evt.stopPropagation();
          toggleFavorite(effect.key);
          fillGallery(query);
        };
        row.append(b, star);
        gallery.appendChild(row);
      });
    });
  }

  function favoriteKeys() {
    try {
      return JSON.parse(localStorage.getItem("lpe-favorites") || "[]");
    } catch (err) {
      return [];
    }
  }

  function toggleFavorite(key) {
    const favs = favoriteKeys();
    const next = favs.includes(key) ? favs.filter((k) => k !== key) : favs.concat([key]);
    localStorage.setItem("lpe-favorites", JSON.stringify(next));
  }

  function paramControl(effect, spec) {
    const wrap = document.createElement("label");
    wrap.textContent = spec.label + " ";
    const value = effect.params[spec.key] != null ? effect.params[spec.key] : "";
    let input;
    if (spec.type === "check") {
      input = document.createElement("input");
      input.type = "checkbox";
      input.checked = value === "true" || value === true;
      input.onchange = async () => {
        await global.InkLPE.setParam(effect.id, spec.key, input.checked ? "true" : "false");
        await refresh();
      };
    } else if (spec.type === "select") {
      input = document.createElement("select");
      spec.options.forEach((opt) => {
        const o = document.createElement("option");
        o.value = opt; o.textContent = opt;
        input.appendChild(o);
      });
      input.value = value || spec.options[0];
      input.onchange = async () => {
        await global.InkLPE.setParam(effect.id, spec.key, input.value);
        await refresh();
      };
    } else {
      input = document.createElement("input");
      input.type = spec.type === "number" ? "number" : "text";
      input.step = "any";
      input.value = value;
      input.onchange = async () => {
        await global.InkLPE.setParam(effect.id, spec.key, input.value);
        await refresh();
      };
    }
    wrap.appendChild(input);
    return wrap;
  }

  async function refresh() {
    renderShell();
    if (!global.InkLPE) return;
    const info = await global.InkLPE.selectionInfo();
    const sel = document.getElementById("lpe-selection");
    const list = document.getElementById("lpe-list");
    const params = document.getElementById("lpe-params");
    if (!sel || !list || !params) return;
    sel.textContent = info.label;
    list.replaceChildren();
    params.replaceChildren();
    if (!info.effects.length) {
      currentId = null;
      return;
    }
    if (!currentId || !info.effects.some((e) => e.id === currentId)) currentId = info.effects[info.effects.length - 1].id;
    info.effects.forEach((effect) => {
      const row = document.createElement("div");
      row.className = "lpe-row" + (effect.id === currentId ? " active" : "");
      const vis = document.createElement("button");
      vis.type = "button";
      vis.title = effect.visible ? "Hide effect" : "Show effect";
      vis.textContent = effect.visible ? "◉" : "○";
      vis.onclick = async (evt) => {
        evt.stopPropagation();
        await global.InkLPE.setVisible(effect.id, !effect.visible);
        await refresh();
      };
      const name = document.createElement("button");
      name.type = "button";
      name.className = "lpe-name";
      name.textContent = effect.label;
      name.onclick = async () => { currentId = effect.id; await refresh(); };
      const up = document.createElement("button");
      up.type = "button"; up.textContent = "↑"; up.title = "Move up";
      up.onclick = async (evt) => { evt.stopPropagation(); await global.InkLPE.moveEffect(effect.id, -1); await refresh(); };
      const down = document.createElement("button");
      down.type = "button"; down.textContent = "↓"; down.title = "Move down";
      down.onclick = async (evt) => { evt.stopPropagation(); await global.InkLPE.moveEffect(effect.id, 1); await refresh(); };
      const del = document.createElement("button");
      del.type = "button"; del.textContent = "×"; del.title = "Remove effect";
      del.onclick = async (evt) => {
        evt.stopPropagation();
        await global.InkLPE.removeEffect(effect.id);
        await refresh();
      };
      row.append(vis, name, up, down, del);
      list.appendChild(row);
    });
    const current = info.effects.find((e) => e.id === currentId);
    if (!current) return;
    const meta = global.InkLPECatalog.byKey(current.key);
    const title = document.createElement("h3");
    title.textContent = current.label;
    params.appendChild(title);
    if (meta) {
      const desc = document.createElement("p");
      desc.className = "hint";
      desc.textContent = meta.description;
      params.appendChild(desc);
    }
    const specs = global.InkLPEEffects.PARAMS[current.key] || [];
    if (!specs.length) {
      const p = document.createElement("p");
      p.className = "hint";
      p.textContent = "This effect uses the path itself. Edit the original nodes to change the result.";
      params.appendChild(p);
    }
    specs.forEach((spec) => params.appendChild(paramControl(current, spec)));
  }

  function boot() {
    renderShell();
    refresh();
    window.addEventListener("ink-sync", () => { refresh(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  global.InkLPEDialog = { refresh };
})(typeof window !== "undefined" ? window : globalThis);
