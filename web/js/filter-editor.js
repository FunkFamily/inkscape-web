/* SPDX-License-Identifier: GPL-3.0-or-later
 * Filter Editor and Filter Gallery dialogs, modelled on Inkscape's
 * FilterEffectsDialog and Filter Gallery (ExtensionsGallery in Filters mode).
 */
(function () {
  const STORE = document.getElementById("dialog-store");

  function mount(id, html) {
    let el = STORE.querySelector('[data-dialog="' + id + '"]');
    if (!el) {
      el = document.createElement("div");
      el.className = "dialog-body";
      el.dataset.dialog = id;
      STORE.appendChild(el);
    }
    el.innerHTML = html;
    return el;
  }

  mount("filters", `
    <div class="filter-editor">
      <div class="filter-actions">
        <button type="button" id="fe-new">New</button>
        <button type="button" id="fe-dup">Duplicate</button>
        <button type="button" id="fe-del">Delete</button>
        <button type="button" id="fe-select">Select</button>
      </div>
      <label class="check"><input type="checkbox" id="fe-apply-sel"> Apply selected filter to the current selection</label>
      <ul class="filter-list" id="fe-filter-list"></ul>
      <h3>Filter effects</h3>
      <div class="filter-actions">
        <select id="fe-add-type"></select>
        <button type="button" id="fe-add-prim">Add Effect</button>
        <button type="button" id="fe-dup-prim">Duplicate</button>
        <button type="button" id="fe-up-prim">Up</button>
        <button type="button" id="fe-down-prim">Down</button>
        <button type="button" id="fe-del-prim">Remove</button>
      </div>
      <ul class="filter-prim-list" id="fe-prim-list"></ul>
      <h3>Effect parameters</h3>
      <div class="filter-params" id="fe-params"></div>
      <h3>Filter general settings</h3>
      <div class="filter-params" id="fe-general"></div>
      <button type="button" id="filter-remove">Remove filters from selection</button>
    </div>
  `);

  mount("gallery", `
    <div class="filter-gallery">
      <input type="search" id="fg-search" placeholder="Search filters">
      <div class="filter-gallery-cats" id="fg-cats"></div>
      <ul class="filter-gallery-list" id="fg-list"></ul>
      <p class="hint" id="fg-tip"></p>
      <button type="button" id="fg-apply">Apply</button>
    </div>
  `);

  const state = {
    filterId: "",
    primId: "",
    presets: [],
    category: "All Filters",
    galleryId: "",
  };

  function ready(fn) {
    if (window.InkEditor) fn();
    else window.addEventListener("ink-ready", fn, { once: true });
  }

  function selectedObjects() {
    return window.InkEditor ? window.InkEditor.selectedObjects() : [];
  }

  async function refreshFromEngine() {
    if (!window.InkEngine || !window.InkFilters) return;
    const { parsed } = await InkFilters.readEngine();
    if (window.InkEditor) InkFilters.annotateScene(window.InkEditor.scene, parsed);
    if (window.InkFilterRender) InkFilterRender.clear();
    if (window.InkEditor) window.InkEditor.paint();
    renderEditor(parsed);
  }

  function currentFilter(parsed) {
    return (parsed.filters || []).find((f) => f.id === state.filterId) || parsed.filters[0] || null;
  }

  function renderEditor(parsed) {
    const list = document.getElementById("fe-filter-list");
    if (!list) return;
    const filters = parsed.filters || [];
    if (!filters.find((f) => f.id === state.filterId) && filters[0]) state.filterId = filters[0].id;
    const used = {};
    Object.keys(parsed.objectFilters || {}).forEach((id) => {
      const fid = InkFilters.filterUrl(parsed.objectFilters[id]);
      if (fid) used[fid] = (used[fid] || 0) + 1;
    });
    list.replaceChildren();
    filters.forEach((f) => {
      const li = document.createElement("li");
      li.className = f.id === state.filterId ? "active" : "";
      li.innerHTML = "<span></span><span></span>";
      li.children[0].textContent = f.label;
      li.children[1].textContent = String(used[f.id] || 0);
      li.addEventListener("click", () => {
        state.filterId = f.id;
        state.primId = "";
        renderEditor(parsed);
      });
      list.appendChild(li);
    });
    const filter = currentFilter(parsed);
    const prims = filter ? (filter.node.children || []).filter((n) => n.name && n.name !== "#text") : [];
    if (!prims.find((p) => p.attrs.id === state.primId) && prims[0]) state.primId = prims[0].attrs.id;
    const plist = document.getElementById("fe-prim-list");
    plist.replaceChildren();
    prims.forEach((p) => {
      const spec = InkFilters.PRIMITIVES.find((x) => x.type === InkFilters.localName(p.name));
      const li = document.createElement("li");
      li.className = p.attrs.id === state.primId ? "active" : "";
      const inputs = InkFilters.INPUTS_TWO[InkFilters.localName(p.name)] ? "in, in2" : "in";
      li.textContent = (spec ? spec.label : p.name) + " · " + inputs;
      li.addEventListener("click", () => {
        state.primId = p.attrs.id;
        renderEditor(parsed);
      });
      plist.appendChild(li);
    });
    renderParams(filter, prims.find((p) => p.attrs.id === state.primId));
    renderGeneral(filter);
    const sel = selectedObjects()[0];
    const box = document.getElementById("fe-apply-sel");
    if (box) box.checked = !!(sel && filter && InkFilters.filterUrl(sel.filter) === filter.id);
  }

  function field(label, value, onChange, type) {
    const wrap = document.createElement("label");
    wrap.textContent = label;
    const input = document.createElement("input");
    input.type = type || "text";
    input.value = value == null ? "" : value;
    input.addEventListener("change", () => onChange(input.value));
    wrap.appendChild(input);
    return wrap;
  }

  function renderParams(filter, prim) {
    const box = document.getElementById("fe-params");
    box.replaceChildren();
    if (!filter || !prim) {
      box.innerHTML = '<p class="hint">Add an effect from the list, or select a filter.</p>';
      return;
    }
    const type = InkFilters.localName(prim.name);
    const set = async (patch) => {
      let defs = (await InkEngine.query("defs")) || "";
      defs = InkFilters.updatePrimitive(defs, filter.id, prim.attrs.id, patch);
      defs = InkFilters.applyAutoRegion(defs, filter.id, selectedObjects());
      await InkFilters.saveDefs(defs);
      await window.InkEditor.syncFromEngine();
    };
    const a = prim.attrs || {};
    const add = (label, key, fallback) => box.appendChild(field(label, a[key] != null ? a[key] : fallback, (v) => set({ [key]: v })));
    add("Input", "in", "");
    if (InkFilters.INPUTS_TWO[type]) add("Second input", "in2", "");
    add("Result", "result", "");
    if (type === "feGaussianBlur") add("Size", "stdDeviation", "1");
    if (type === "feOffset") { add("Delta X", "dx", "0"); add("Delta Y", "dy", "0"); }
    if (type === "feDropShadow") {
      add("Delta X", "dx", "2"); add("Delta Y", "dy", "2"); add("Blur", "stdDeviation", "2");
      add("Colour", "flood-color", "#000000"); add("Opacity", "flood-opacity", "1");
    }
    if (type === "feMorphology") { add("Operator", "operator", "erode"); add("Radius", "radius", "1"); }
    if (type === "feBlend") add("Mode", "mode", "normal");
    if (type === "feComposite") {
      add("Operator", "operator", "over");
      add("K1", "k1", "0"); add("K2", "k2", "0"); add("K3", "k3", "0"); add("K4", "k4", "0");
    }
    if (type === "feColorMatrix") { add("Type", "type", "matrix"); add("Values", "values", ""); }
    if (type === "feFlood") { add("Colour", "flood-color", "#000000"); add("Opacity", "flood-opacity", "1"); }
    if (type === "feDisplacementMap") {
      add("Scale", "scale", "0"); add("X channel", "xChannelSelector", "A"); add("Y channel", "yChannelSelector", "A");
    }
    if (type === "feConvolveMatrix") {
      add("Order", "order", "3 3"); add("Kernel", "kernelMatrix", ""); add("Divisor", "divisor", ""); add("Bias", "bias", "0");
    }
    if (type === "feTurbulence") {
      add("Type", "type", "turbulence"); add("Base frequency", "baseFrequency", ""); add("Octaves", "numOctaves", "1"); add("Seed", "seed", "0");
    }
    if (type === "feDiffuseLighting" || type === "feSpecularLighting") {
      add("Lighting colour", "lighting-color", "#ffffff"); add("Surface scale", "surfaceScale", "1");
      if (type === "feDiffuseLighting") add("Diffuse constant", "diffuseConstant", "1");
      if (type === "feSpecularLighting") { add("Specular constant", "specularConstant", "1"); add("Exponent", "specularExponent", "1"); }
    }
    if (type === "feImage") add("Source", "href", a["xlink:href"] || "");
  }

  function renderGeneral(filter) {
    const box = document.getElementById("fe-general");
    box.replaceChildren();
    if (!filter) {
      box.innerHTML = '<p class="hint">No filter selected.</p>';
      return;
    }
    const a = filter.node.attrs;
    const auto = a["inkscape:auto-region"] !== "false";
    const check = document.createElement("label");
    check.className = "check";
    check.innerHTML = '<input type="checkbox" id="fe-auto-region"> Automatic Region';
    box.appendChild(check);
    const cb = check.querySelector("input");
    cb.checked = auto;
    cb.addEventListener("change", async () => {
      let defs = await InkEngine.query("defs");
      defs = InkFilters.updateFilter(defs, filter.id, { "inkscape:auto-region": cb.checked ? "true" : "false" });
      if (cb.checked) defs = InkFilters.applyAutoRegion(defs, filter.id, selectedObjects());
      await InkFilters.saveDefs(defs);
      await window.InkEditor.syncFromEngine();
    });
    const set = async (patch) => {
      let defs = await InkEngine.query("defs");
      defs = InkFilters.updateFilter(defs, filter.id, Object.assign({ "inkscape:auto-region": "false" }, patch));
      await InkFilters.saveDefs(defs);
      await window.InkEditor.syncFromEngine();
    };
    box.appendChild(field("X", a.x || "-0.1", (v) => set({ x: v })));
    box.appendChild(field("Y", a.y || "-0.1", (v) => set({ y: v })));
    box.appendChild(field("Width", a.width || "1.2", (v) => set({ width: v })));
    box.appendChild(field("Height", a.height || "1.2", (v) => set({ height: v })));
    box.appendChild(field("Label", a["inkscape:label"] || filter.id, async (v) => {
      let defs = await InkEngine.query("defs");
      defs = InkFilters.updateFilter(defs, filter.id, { "inkscape:label": v });
      await InkFilters.saveDefs(defs);
      await window.InkEditor.syncFromEngine();
    }));
  }

  function renderGallery() {
    const cats = document.getElementById("fg-cats");
    const list = document.getElementById("fg-list");
    const q = (document.getElementById("fg-search").value || "").toLowerCase();
    const menus = ["All Filters"].concat([...new Set(state.presets.map((p) => p.menu))].sort());
    cats.replaceChildren();
    menus.forEach((name) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = name;
      b.className = name === state.category ? "active" : "";
      b.addEventListener("click", () => { state.category = name; renderGallery(); });
      cats.appendChild(b);
    });
    list.replaceChildren();
    state.presets.filter((p) => (state.category === "All Filters" || p.menu === state.category) &&
      (!q || p.label.toLowerCase().includes(q) || p.tooltip.toLowerCase().includes(q))).forEach((p) => {
      const li = document.createElement("li");
      li.className = p.id === state.galleryId ? "active" : "";
      li.textContent = p.label;
      li.title = p.tooltip;
      li.addEventListener("click", () => {
        state.galleryId = p.id;
        document.getElementById("fg-tip").textContent = p.tooltip || p.menu;
        renderGallery();
      });
      list.appendChild(li);
    });
  }

  ready(async () => {
    const typeSel = document.getElementById("fe-add-type");
    InkFilters.PRIMITIVES.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.type;
      opt.textContent = p.category + ": " + p.label;
      typeSel.appendChild(opt);
    });

    document.getElementById("fe-new").onclick = async () => {
      const id = await InkFilters.createFilterOnSelection(selectedObjects());
      state.filterId = id;
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("fe-dup").onclick = async () => {
      if (!state.filterId) return;
      let defs = await InkEngine.query("defs");
      const dup = InkFilters.duplicateFilter(defs, state.filterId);
      await InkFilters.saveDefs(dup.defsXml);
      state.filterId = dup.id;
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("fe-del").onclick = async () => {
      if (!state.filterId) return;
      const svg = await InkEngine.saveSvg();
      const parsed = InkFilters.parseDocumentFilters(svg);
      const users = Object.keys(parsed.objectFilters).filter((id) => InkFilters.filterUrl(parsed.objectFilters[id]) === state.filterId);
      for (const id of users) {
        await InkEngine.call("select", id, 0);
        await InkFilters.removeFiltersFromSelection();
      }
      let defs = await InkEngine.query("defs");
      defs = InkFilters.removeFilterDef(defs, state.filterId);
      await InkFilters.saveDefs(defs);
      state.filterId = "";
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("fe-select").onclick = async () => {
      if (!state.filterId) return;
      const parsed = InkFilters.parseDocumentFilters(await InkEngine.saveSvg());
      const ids = Object.keys(parsed.objectFilters).filter((id) => InkFilters.filterUrl(parsed.objectFilters[id]) === state.filterId);
      if (ids.length) await InkEngine.call("select", ids.join(","), 0);
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("fe-apply-sel").onchange = async (e) => {
      if (!state.filterId) return;
      if (e.target.checked) await InkFilters.applyFilterToSelection(state.filterId, selectedObjects());
      else await InkFilters.removeFiltersFromSelection();
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("fe-add-prim").onclick = async () => {
      if (!state.filterId) {
        state.filterId = await InkFilters.createFilterOnSelection(selectedObjects());
      }
      let defs = await InkEngine.query("defs");
      const added = InkFilters.addPrimitive(defs, state.filterId, document.getElementById("fe-add-type").value);
      defs = InkFilters.applyAutoRegion(added.defsXml, state.filterId, selectedObjects());
      await InkFilters.saveDefs(defs);
      if (selectedObjects().length) await InkFilters.applyFilterToSelection(state.filterId, selectedObjects());
      if (added.primitive) state.primId = added.primitive.attrs.id;
      await window.InkEditor.syncFromEngine();
    };
    async function moveSelectedPrimitive(delta) {
      if (!state.filterId || !state.primId) return;
      let defs = await InkEngine.query("defs");
      defs = InkFilters.movePrimitive(defs, state.filterId, state.primId, delta);
      defs = InkFilters.applyAutoRegion(defs, state.filterId, selectedObjects());
      await InkFilters.saveDefs(defs);
      await window.InkEditor.syncFromEngine();
    }
    document.getElementById("fe-up-prim").onclick = () => moveSelectedPrimitive(-1);
    document.getElementById("fe-down-prim").onclick = () => moveSelectedPrimitive(1);
    document.getElementById("fe-dup-prim").onclick = async () => {
      if (!state.filterId || !state.primId) return;
      let defs = await InkEngine.query("defs");
      defs = InkFilters.duplicatePrimitive(defs, state.filterId, state.primId);
      await InkFilters.saveDefs(defs);
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("fe-del-prim").onclick = async () => {
      if (!state.filterId || !state.primId) return;
      let defs = await InkEngine.query("defs");
      defs = InkFilters.removePrimitive(defs, state.filterId, state.primId);
      defs = InkFilters.applyAutoRegion(defs, state.filterId, selectedObjects());
      await InkFilters.saveDefs(defs);
      state.primId = "";
      await window.InkEditor.syncFromEngine();
    };
    document.getElementById("filter-remove").onclick = async () => {
      await InkFilters.removeFiltersFromSelection();
      await window.InkEditor.syncFromEngine();
    };

    try {
      const res = await fetch("filters/filters.svg");
      state.presets = InkFilters.parsePresetCatalog(await res.text());
    } catch (err) {
      state.presets = [];
    }
    renderGallery();
    document.getElementById("fg-search").addEventListener("input", renderGallery);
    document.getElementById("fg-apply").onclick = async () => {
      const preset = state.presets.find((p) => p.id === state.galleryId);
      if (!preset || !selectedObjects().length) return;
      let defs = await InkEngine.query("defs");
      const copied = InkFilters.copyPreset(defs, preset.node);
      defs = InkFilters.applyAutoRegion(copied.defsXml, copied.id, selectedObjects());
      await InkFilters.saveDefs(defs);
      await InkFilters.applyFilterToSelection(copied.id, selectedObjects());
      state.filterId = copied.id;
      await window.InkEditor.syncFromEngine();
    };

    window.addEventListener("ink-sync", () => { refreshFromEngine(); });
    await refreshFromEngine();
  });
})();
