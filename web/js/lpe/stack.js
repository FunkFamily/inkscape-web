/* SPDX-License-Identifier: GPL-2.0-or-later
 * Live path-effect stack: original path stays editable, effects recompute the shown path.
 * SVG storage matches Inkscape: inkscape:original-d, inkscape:path-effect, defs/inkscape:path-effect.
 */
(function (global) {
  let busy = false;

  function parseXml(svg) {
    return new DOMParser().parseFromString(svg, "image/svg+xml");
  }

  function effectNodes(doc) {
    return Array.from(doc.getElementsByTagName("*")).filter((n) => {
      const name = (n.localName || n.tagName || "").toLowerCase();
      return name === "path-effect";
    });
  }

  function readEffects(doc) {
    const map = {};
    effectNodes(doc).forEach((n) => {
      const id = n.getAttribute("id");
      if (!id) return;
      const attrs = {};
      Array.from(n.attributes).forEach((a) => { attrs[a.localName || a.name] = a.value; });
      map[id] = attrs;
    });
    return map;
  }

  function objectsFromDoc(doc) {
    const objects = {};
    doc.querySelectorAll("[id]").forEach((el) => {
      objects[el.id] = {
        id: el.id,
        d: el.getAttribute("d") || "",
        originalD: el.getAttribute("inkscape:original-d") || "",
        pathEffect: el.getAttribute("inkscape:path-effect") || "",
      };
    });
    return objects;
  }

  function pageBox(doc) {
    const svg = doc.documentElement;
    const vb = (svg.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb.every(Number.isFinite)) {
      return { x0: vb[0], y0: vb[1], x1: vb[0] + vb[2], y1: vb[1] + vb[3] };
    }
    const w = parseFloat(svg.getAttribute("width")) || 800;
    const h = parseFloat(svg.getAttribute("height")) || 600;
    return { x0: 0, y0: 0, x1: w, y1: h };
  }

  function stackIds(el) {
    const raw = el.getAttribute("inkscape:path-effect") || "";
    return raw.split(";").map((s) => s.replace(/^#/, "").trim()).filter(Boolean);
  }

  function stackFor(el, effects) {
    return stackIds(el).map((id) => effects[id]).filter(Boolean);
  }

  function defsXml(doc) {
    const defs = doc.querySelector("defs");
    if (!defs) return "<defs id=\"defs1\"></defs>";
    return new XMLSerializer().serializeToString(defs);
  }

  function recomputeDoc(doc) {
    const effects = readEffects(doc);
    const objects = objectsFromDoc(doc);
    const ctx = { objects, pageBox: pageBox(doc) };
    const updates = [];
    doc.querySelectorAll("[id]").forEach((el) => {
      const ids = stackIds(el);
      if (!ids.length) return;
      const stack = stackFor(el, effects);
      let original = el.getAttribute("inkscape:original-d") || el.getAttribute("d") || "";
      if (!original) return;
      const next = global.InkLPEEffects.applyStack(original, stack, ctx);
      updates.push({
        id: el.id,
        original,
        d: next || original,
        pathEffect: el.getAttribute("inkscape:path-effect") || "",
      });
    });
    return updates;
  }

  async function svgDoc() {
    const svg = await global.InkEngine.saveSvg();
    return parseXml(svg);
  }

  function selectedIds() {
    const engineState = global.InkEngine && global.InkEngine.state && global.InkEngine.state();
    if (engineState && engineState.selection && engineState.selection.length) {
      return engineState.selection.slice();
    }
    const ed = global.InkEditor;
    if (ed && ed.state && ed.state()) return (ed.state().selection || []).slice();
    return [];
  }

  async function restoreSelection(ids) {
    if (!ids || !ids.length) return;
    await global.InkEngine.call("select", ids.join(","), 0);
  }

  async function writeUpdates(doc, updates, selection) {
    await global.InkEngine.call("beginUndo");
    await global.InkEngine.run("setDefs", defsXml(doc));
    for (const u of updates) {
      await global.InkEngine.call("select", u.id, 0);
      if (u.original != null) await global.InkEngine.run("setAttr", "inkscape:original-d", u.original);
      if (u.pathEffect != null) {
        if (u.pathEffect) await global.InkEngine.run("setAttr", "inkscape:path-effect", u.pathEffect);
        else await global.InkEngine.run("setAttr", "inkscape:path-effect", "");
      }
      if (u.clearOriginal) await global.InkEngine.run("setAttr", "inkscape:original-d", "");
      if (u.d != null) await global.InkEngine.run("setPath", u.d);
    }
    await restoreSelection(selection);
    await global.InkEngine.call("endUndo");
  }

  function nextEffectId(doc) {
    let n = 1;
    const ids = new Set(effectNodes(doc).map((e) => e.getAttribute("id")));
    while (ids.has("path-effect" + n)) n++;
    return "path-effect" + n;
  }

  function ensureDefs(doc) {
    let defs = doc.querySelector("defs");
    if (!defs) {
      defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
      doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
    }
    return defs;
  }

  async function applyToSelection(key, extra) {
    if (busy || !global.InkEngine) return null;
    busy = true;
    try {
      const selection = selectedIds();
      if (!selection.length) return null;
      await global.InkEngine.call("convertToPath");
      const doc = await svgDoc();
      const catalog = global.InkLPECatalog.byKey(key);
      if (!catalog) return null;
      const defs = ensureDefs(doc);
      const applied = [];
      const updates = [];
      selection.forEach((id) => {
        const el = doc.getElementById(id);
        if (!el) return;
        const d = el.getAttribute("inkscape:original-d") || el.getAttribute("d") || "";
        if (!d) return;
        const fxId = nextEffectId(doc);
        const node = doc.createElementNS("http://www.inkscape.org/namespaces/inkscape", "inkscape:path-effect");
        const params = Object.assign(global.InkLPEEffects.defaultsFor(key), extra || {});
        Object.keys(params).forEach((k) => node.setAttribute(k, String(params[k])));
        node.setAttribute("id", fxId);
        node.setAttribute("effect", key);
        defs.appendChild(node);
        const prev = el.getAttribute("inkscape:path-effect");
        const pathEffect = prev ? prev + ";#" + fxId : "#" + fxId;
        el.setAttribute("inkscape:original-d", d);
        el.setAttribute("inkscape:path-effect", pathEffect);
        applied.push(fxId);
        updates.push({ id, original: d, pathEffect, d });
      });
      const recomputed = recomputeDoc(doc);
      recomputed.forEach((u) => {
        const row = updates.find((x) => x.id === u.id);
        if (row) row.d = u.d;
      });
      await writeUpdates(doc, updates, selection);
      return applied;
    } finally {
      busy = false;
    }
  }

  async function mutateSelection(mutator) {
    if (busy || !global.InkEngine) return;
    busy = true;
    try {
      const selection = selectedIds();
      const doc = await svgDoc();
      mutator(doc);
      const updates = [];
      selection.forEach((id) => {
        const el = doc.getElementById(id);
        if (!el) return;
        const ids = stackIds(el);
        if (!ids.length) {
          const orig = el.getAttribute("inkscape:original-d") || el.getAttribute("d") || "";
          updates.push({ id, original: "", pathEffect: "", d: orig, clearOriginal: true });
        }
      });
      recomputeDoc(doc).forEach((u) => updates.push(u));
      await writeUpdates(doc, updates, selection);
    } finally {
      busy = false;
    }
  }

  async function removeEffect(effectId) {
    return mutateSelection((doc) => {
      selectedIds().forEach((id) => {
        const el = doc.getElementById(id);
        if (!el) return;
        const next = stackIds(el).filter((p) => p !== effectId);
        if (next.length) el.setAttribute("inkscape:path-effect", next.map((p) => "#" + p).join(";"));
        else {
          el.removeAttribute("inkscape:path-effect");
          const orig = el.getAttribute("inkscape:original-d");
          if (orig) el.setAttribute("d", orig);
          el.removeAttribute("inkscape:original-d");
        }
      });
      const node = doc.getElementById(effectId);
      if (node) node.parentNode.removeChild(node);
    });
  }

  async function setVisible(effectId, visible) {
    return mutateSelection((doc) => {
      const node = doc.getElementById(effectId);
      if (node) node.setAttribute("is_visible", visible ? "true" : "false");
    });
  }

  async function setParam(effectId, key, value) {
    return mutateSelection((doc) => {
      const node = doc.getElementById(effectId);
      if (node) node.setAttribute(key, value);
    });
  }

  async function flattenSelection() {
    return mutateSelection((doc) => {
      selectedIds().forEach((id) => {
        const el = doc.getElementById(id);
        if (!el) return;
        stackIds(el).forEach((fx) => {
          const node = doc.getElementById(fx);
          if (node) node.parentNode.removeChild(node);
        });
        el.removeAttribute("inkscape:path-effect");
        el.removeAttribute("inkscape:original-d");
      });
    });
  }

  async function moveEffect(effectId, dir) {
    return mutateSelection((doc) => {
      selectedIds().forEach((id) => {
        const el = doc.getElementById(id);
        if (!el) return;
        const parts = stackIds(el);
        const i = parts.indexOf(effectId);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= parts.length) return;
        const tmp = parts[i]; parts[i] = parts[j]; parts[j] = tmp;
        el.setAttribute("inkscape:path-effect", parts.map((p) => "#" + p).join(";"));
      });
    });
  }

  async function selectionInfo() {
    if (!global.InkEngine) return { ids: [], effects: [], label: "Engine is not ready." };
    const doc = await svgDoc();
    const effects = readEffects(doc);
    const ids = selectedIds();
    if (ids.length !== 1) {
      return { ids, effects: [], label: ids.length ? "Select only one path, shape, clone or group" : "Select a path, shape, clone or group" };
    }
    const el = doc.getElementById(ids[0]);
    if (!el) return { ids, effects: [], label: "Select a path, shape, clone or group" };
    const stack = stackFor(el, effects).map((fx) => {
      const meta = global.InkLPECatalog.byKey(fx.effect) || { label: fx.effect, key: fx.effect };
      return { id: fx.id, key: fx.effect, label: meta.label, visible: fx.is_visible !== "false", params: fx };
    });
    return {
      ids,
      effects: stack,
      originalD: el.getAttribute("inkscape:original-d") || "",
      d: el.getAttribute("d") || "",
      label: stack.length ? ("Effects on " + (el.getAttribute("inkscape:label") || ids[0])) : "No path effects on this object.",
    };
  }

  async function onSync() {
    if (busy || !global.InkEngine) return;
    busy = true;
    try {
      const selection = selectedIds();
      const doc = await svgDoc();
      const updates = recomputeDoc(doc);
      const dirty = [];
      for (const u of updates) {
        const el = doc.getElementById(u.id);
        if (!el) continue;
        if ((el.getAttribute("d") || "") !== u.d || (el.getAttribute("inkscape:original-d") || "") !== u.original) {
          dirty.push(u);
        }
      }
      if (!dirty.length) return;
      await writeUpdates(doc, dirty, selection);
      if (global.InkEditor && global.InkEditor.syncFromEngine) {
        busy = false;
        await global.InkEditor.syncFromEngine();
        busy = true;
      }
    } catch (err) {
      // Keep the editor running if a path cannot be recomputed.
    } finally {
      busy = false;
    }
  }

  async function prepareOriginalEdit() {
    if (busy || !global.InkEngine) return;
    const selection = selectedIds();
    if (!selection.length) return;
    const doc = await svgDoc();
    const updates = [];
    selection.forEach((id) => {
      const el = doc.getElementById(id);
      if (!el) return;
      const orig = el.getAttribute("inkscape:original-d");
      if (orig && stackIds(el).length) {
        updates.push({
          id,
          original: orig,
          pathEffect: el.getAttribute("inkscape:path-effect") || "",
          d: orig,
        });
      }
    });
    if (!updates.length) return;
    busy = true;
    try {
      await writeUpdates(doc, updates, selection);
    } finally {
      busy = false;
    }
  }

  global.InkLPE = {
    applyToSelection,
    removeEffect,
    setVisible,
    setParam,
    flattenSelection,
    moveEffect,
    selectionInfo,
    onSync,
    prepareOriginalEdit,
    recomputeDoc,
    applyStack: (d, effects, ctx) => global.InkLPEEffects.applyStack(d, effects, ctx),
    isBusy: () => busy,
  };
})(typeof window !== "undefined" ? window : globalThis);
