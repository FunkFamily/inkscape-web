/* SPDX-License-Identifier: GPL-3.0-or-later
 * Inkscape-style SVG filters for the browser editor.
 * Filter creation, primitive defaults, automatic regions, and preset copy
 * follow Inkscape 1.5 source: filter-chemistry.cpp, sp-filter.cpp,
 * filter-effects-dialog.cpp, and share/filters/filters.svg.
 */
(function (global) {
  const PRIMITIVES = [
    { type: "feGaussianBlur", label: "Gaussian Blur", category: "Effect", defaults: { stdDeviation: "1" } },
    { type: "feMorphology", label: "Morphology", category: "Effect", defaults: { radius: "1" } },
    { type: "feOffset", label: "Offset", category: "Effect", defaults: { dx: "0", dy: "0" } },
    { type: "feConvolveMatrix", label: "Convolve Matrix", category: "Effect", defaults: { order: "3 3", kernelMatrix: "0 0 0 0 0 0 0 0 0" } },
    { type: "feDisplacementMap", label: "Displacement Map", category: "Effect", defaults: {} },
    { type: "feDropShadow", label: "Drop Shadow", category: "Effect", defaults: { dx: "2", dy: "2", stdDeviation: "2" } },
    { type: "feTile", label: "Tile", category: "Effect", defaults: {} },
    { type: "feComposite", label: "Composite", category: "Compositing", defaults: {} },
    { type: "feBlend", label: "Blend", category: "Compositing", defaults: { mode: "normal" } },
    { type: "feMerge", label: "Merge", category: "Compositing", defaults: {} },
    { type: "feColorMatrix", label: "Color Matrix", category: "Color editing", defaults: {} },
    { type: "feComponentTransfer", label: "Component Transfer", category: "Color editing", defaults: {} },
    { type: "feDiffuseLighting", label: "Diffuse Lighting", category: "Color editing", defaults: {} },
    { type: "feSpecularLighting", label: "Specular Lighting", category: "Color editing", defaults: {} },
    { type: "feFlood", label: "Flood", category: "Generating", defaults: {} },
    { type: "feImage", label: "Image", category: "Generating", defaults: {} },
    { type: "feTurbulence", label: "Turbulence", category: "Generating", defaults: {} },
  ];

  const INPUTS_TWO = { feBlend: 1, feComposite: 1, feDisplacementMap: 1 };

  function escapeXml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function unescapeXml(value) {
    return String(value || "")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  }

  function parseAttrs(text) {
    const attrs = {};
    const re = /([:\w.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(text))) attrs[m[1]] = unescapeXml(m[3] != null ? m[3] : m[4]);
    return attrs;
  }

  function serializeAttrs(attrs) {
    return Object.keys(attrs).map((k) => k + '="' + escapeXml(attrs[k]) + '"').join(" ");
  }

  function parseXml(xml) {
    const root = { name: "#document", attrs: {}, children: [] };
    const stack = [root];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<\/?[^>]+>|[^<]+/g;
    let m;
    while ((m = re.exec(xml || ""))) {
      const tok = m[0];
      if (tok.startsWith("<!--") || tok.startsWith("<?")) continue;
      if (tok.startsWith("<![CDATA[")) {
        stack[stack.length - 1].children.push({ name: "#text", text: tok.slice(9, -3), attrs: {}, children: [] });
        continue;
      }
      if (tok[0] !== "<") {
        if (tok.trim()) stack[stack.length - 1].children.push({ name: "#text", text: tok, attrs: {}, children: [] });
        continue;
      }
      if (tok[1] === "/") {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const self = /\/>$/.test(tok);
      const inner = tok.slice(1, self ? -2 : -1).trim();
      const sp = inner.search(/\s/);
      const name = sp === -1 ? inner : inner.slice(0, sp);
      const node = { name, attrs: parseAttrs(sp === -1 ? "" : inner.slice(sp)), children: [] };
      stack[stack.length - 1].children.push(node);
      if (!self) stack.push(node);
    }
    return root;
  }

  function serializeNode(node) {
    if (!node) return "";
    if (node.name === "#text") return escapeXml(node.text || "");
    if (node.name === "#document") return (node.children || []).map(serializeNode).join("");
    const attrs = serializeAttrs(node.attrs || {});
    const kids = (node.children || []).map(serializeNode).join("");
    if (!kids) return "<" + node.name + (attrs ? " " + attrs : "") + "/>";
    return "<" + node.name + (attrs ? " " + attrs : "") + ">" + kids + "</" + node.name + ">";
  }

  function localName(name) {
    const i = String(name || "").indexOf(":");
    return i === -1 ? name : name.slice(i + 1);
  }

  function findAll(node, pred, out) {
    out = out || [];
    if (!node) return out;
    if (pred(node)) out.push(node);
    (node.children || []).forEach((c) => findAll(c, pred, out));
    return out;
  }

  function findFirst(node, pred) {
    return findAll(node, pred)[0] || null;
  }

  function defsRoot(defsXml) {
    const parsed = parseXml(defsXml && defsXml.trim() ? defsXml : '<defs id="defs1"></defs>');
    return findFirst(parsed, (n) => localName(n.name) === "defs") || { name: "defs", attrs: { id: "defs1" }, children: [] };
  }

  function writeDefs(defs) {
    if (!defs.attrs.id) defs.attrs.id = "defs1";
    return serializeNode(defs);
  }

  function listFilters(defsXml) {
    return findAll(defsRoot(defsXml), (n) => localName(n.name) === "filter").map((node) => ({
      id: node.attrs.id || "",
      label: node.attrs["inkscape:label"] || node.attrs.id || "Filter",
      node,
    }));
  }

  function nextId(prefix, used) {
    let n = 0;
    let id;
    do {
      id = prefix + n;
      n += 1;
    } while (used.has(id));
    return id;
  }

  function collectIds(node, used) {
    used = used || new Set();
    if (node.attrs && node.attrs.id) used.add(node.attrs.id);
    (node.children || []).forEach((c) => collectIds(c, used));
    return used;
  }

  function newFilter(defsXml, label) {
    const defs = defsRoot(defsXml);
    const used = collectIds(defs);
    const filters = listFilters(writeDefs(defs));
    const id = nextId("filter", used);
    const node = {
      name: "filter",
      attrs: {
        id,
        style: "color-interpolation-filters:sRGB",
        "inkscape:label": label || ("filter" + filters.length),
      },
      children: [],
    };
    defs.children.push(node);
    return { defsXml: writeDefs(defs), filter: node };
  }

  function findFilter(defsXml, id) {
    return listFilters(defsXml).find((f) => f.id === id) || null;
  }

  function addPrimitive(defsXml, filterId, type) {
    const spec = PRIMITIVES.find((p) => p.type === type);
    if (!spec) return { defsXml, primitive: null };
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!filter) return { defsXml: writeDefs(defs), primitive: null };
    const used = collectIds(defs);
    const node = {
      name: type,
      attrs: Object.assign({ id: nextId(type, used) }, spec.defaults),
      children: [],
    };
    if (type === "feMerge") {
      node.children.push({ name: "feMergeNode", attrs: { in: "SourceGraphic" }, children: [] });
    }
    if (type === "feDiffuseLighting" || type === "feSpecularLighting") {
      node.children.push({ name: "feDistantLight", attrs: { azimuth: "225", elevation: "45" }, children: [] });
    }
    if (type === "feComponentTransfer") {
      ["feFuncR", "feFuncG", "feFuncB", "feFuncA"].forEach((fn) => {
        node.children.push({ name: fn, attrs: { type: "identity" }, children: [] });
      });
    }
    filter.children.push(node);
    return { defsXml: writeDefs(defs), primitive: node };
  }

  function duplicateFilter(defsXml, filterId) {
    const defs = defsRoot(defsXml);
    const src = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!src) return { defsXml: writeDefs(defs), id: "" };
    const copy = parseXml(serializeNode(src)).children[0];
    const used = collectIds(defs);
    function reid(node) {
      if (node.attrs && node.attrs.id) {
        node.attrs.id = nextId(localName(node.name), used);
        used.add(node.attrs.id);
      }
      (node.children || []).forEach(reid);
    }
    reid(copy);
    copy.attrs["inkscape:label"] = (src.attrs["inkscape:label"] || src.attrs.id) + " copy";
    defs.children.push(copy);
    return { defsXml: writeDefs(defs), id: copy.attrs.id };
  }

  function removeFilterDef(defsXml, filterId) {
    const defs = defsRoot(defsXml);
    defs.children = (defs.children || []).filter((n) => !(localName(n.name) === "filter" && n.attrs.id === filterId));
    return writeDefs(defs);
  }

  function updateFilter(defsXml, filterId, patch) {
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!filter) return writeDefs(defs);
    Object.keys(patch || {}).forEach((k) => {
      if (patch[k] == null || patch[k] === "") delete filter.attrs[k];
      else filter.attrs[k] = String(patch[k]);
    });
    return writeDefs(defs);
  }

  function updatePrimitive(defsXml, filterId, primId, patch) {
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!filter) return writeDefs(defs);
    const prim = (filter.children || []).find((n) => n.attrs && n.attrs.id === primId);
    if (!prim) return writeDefs(defs);
    Object.keys(patch || {}).forEach((k) => {
      if (patch[k] == null || patch[k] === "") delete prim.attrs[k];
      else prim.attrs[k] = String(patch[k]);
    });
    return writeDefs(defs);
  }

  function removePrimitive(defsXml, filterId, primId) {
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (filter) filter.children = (filter.children || []).filter((n) => !(n.attrs && n.attrs.id === primId));
    return writeDefs(defs);
  }

  function movePrimitive(defsXml, filterId, primId, delta) {
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!filter) return writeDefs(defs);
    const kids = filter.children || [];
    const index = kids.findIndex((n) => n.attrs && n.attrs.id === primId);
    const next = index + delta;
    if (index < 0 || next < 0 || next >= kids.length) return writeDefs(defs);
    const swap = kids[index];
    kids[index] = kids[next];
    kids[next] = swap;
    return writeDefs(defs);
  }

  function duplicatePrimitive(defsXml, filterId, primId) {
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!filter) return writeDefs(defs);
    const src = (filter.children || []).find((n) => n.attrs && n.attrs.id === primId);
    if (!src) return writeDefs(defs);
    const copy = parseXml(serializeNode(src)).children[0];
    const used = collectIds(defs);
    copy.attrs.id = nextId(localName(copy.name), used);
    filter.children.push(copy);
    return writeDefs(defs);
  }

  function parsePair(value, fallback) {
    if (value == null || value === "") return [fallback, fallback];
    const parts = String(value).trim().split(/[\s,]+/).map(Number);
    const x = Number.isFinite(parts[0]) ? parts[0] : fallback;
    const y = parts.length > 1 && Number.isFinite(parts[1]) ? parts[1] : x;
    return [x, y];
  }

  function expandRect(box, dx, dy) {
    return { x0: box.x0 - dx, y0: box.y0 - dy, x1: box.x1 + dx, y1: box.y1 + dy };
  }

  function unionRect(a, b) {
    return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
  }

  function primitiveRegion(prim, box) {
    const name = localName(prim.name);
    const a = prim.attrs || {};
    if (name === "feGaussianBlur") {
      const [x, y] = parsePair(a.stdDeviation, 0);
      return expandRect(box, 2.4 * x, 2.4 * y);
    }
    if (name === "feOffset") {
      const dx = Number(a.dx) || 0;
      const dy = Number(a.dy) || 0;
      return unionRect(box, { x0: box.x0 + dx, y0: box.y0 + dy, x1: box.x1 + dx, y1: box.y1 + dy });
    }
    if (name === "feMorphology") {
      const [x, y] = parsePair(a.radius, 0);
      const sign = a.operator === "dilate" ? 1 : -1;
      return expandRect(box, sign * x, sign * y);
    }
    if (name === "feDropShadow") {
      const [x, y] = parsePair(a.stdDeviation, 2);
      const dx = a.dx == null ? 2 : Number(a.dx);
      const dy = a.dy == null ? 2 : Number(a.dy);
      return expandRect(box, 3 * x + Math.abs(dx), 3 * y + Math.abs(dy));
    }
    return box;
  }

  function objectBoxes(obj) {
    let g = null;
    if (obj.type === "text") {
      const w = Math.max(8, (obj.text || "").length * (obj.fontSize || 24) * 0.6);
      const h = obj.fontSize || 24;
      g = { x0: obj.x, y0: obj.y - h, x1: obj.x + w, y1: obj.y };
    } else if (obj.d) {
      const nums = String(obj.d).match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        const x = Number(nums[i]);
        const y = Number(nums[i + 1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      if (Number.isFinite(x0)) g = { x0, y0, x1, y1 };
    }
    if (!g && obj.w) g = { x0: obj.x, y0: obj.y, x1: obj.x + obj.w, y1: obj.y + obj.h };
    if (!g) return null;
    const stroke = obj.stroke && obj.stroke !== "none" ? (obj.strokeWidth || 1) / 2 : 0;
    const visual = expandRect(g, stroke, stroke);
    return { geometric: g, visual };
  }

  function autoRegionFor(filterNode, objects) {
    let inbox = null;
    let outbox = null;
    (objects || []).forEach((obj) => {
      const boxes = objectBoxes(obj);
      if (!boxes) return;
      inbox = inbox ? unionRect(inbox, boxes.geometric) : { ...boxes.geometric };
      outbox = outbox ? unionRect(outbox, boxes.visual) : { ...boxes.visual };
    });
    if (!inbox || !outbox) {
      return { x: "-0.1", y: "-0.1", width: "1.2", height: "1.2" };
    }
    (filterNode.children || []).forEach((prim) => {
      if (prim.name && prim.name !== "#text") outbox = primitiveRegion(prim, outbox);
    });
    outbox = unionRect(outbox, objectBoxes(objects[0]) ? objects.reduce((acc, obj) => {
      const b = objectBoxes(obj);
      return b ? (acc ? unionRect(acc, b.visual) : { ...b.visual }) : acc;
    }, null) : outbox);
    const w = inbox.x1 - inbox.x0;
    const h = inbox.y1 - inbox.y0;
    if (!(w > 0) || !(h > 0)) return { x: "-0.1", y: "-0.1", width: "1.2", height: "1.2" };
    const fmt = (v) => {
      const s = v.toFixed(6).replace(/\.?0+$/, "");
      return s === "-0" ? "0" : s;
    };
    return {
      x: fmt((outbox.x0 - inbox.x0) / w),
      y: fmt((outbox.y0 - inbox.y0) / h),
      width: fmt((outbox.x1 - outbox.x0) / w),
      height: fmt((outbox.y1 - outbox.y0) / h),
    };
  }

  function applyAutoRegion(defsXml, filterId, objects) {
    const defs = defsRoot(defsXml);
    const filter = findFirst(defs, (n) => localName(n.name) === "filter" && n.attrs.id === filterId);
    if (!filter) return writeDefs(defs);
    if (filter.attrs["inkscape:auto-region"] === "false") return writeDefs(defs);
    if (filter.attrs.filterUnits === "userSpaceOnUse") return writeDefs(defs);
    const region = autoRegionFor(filter, objects);
    filter.attrs.x = region.x;
    filter.attrs.y = region.y;
    filter.attrs.width = region.width;
    filter.attrs.height = region.height;
    return writeDefs(defs);
  }

  function parsePresetCatalog(svgText) {
    const root = parseXml(svgText);
    return findAll(root, (n) => localName(n.name) === "filter").map((node) => ({
      id: node.attrs.id,
      label: node.attrs["inkscape:label"] || node.attrs.id,
      menu: node.attrs["inkscape:menu"] || "Filters",
      tooltip: node.attrs["inkscape:menu-tooltip"] || "",
      node,
    }));
  }

  function copyPreset(defsXml, presetNode) {
    const defs = defsRoot(defsXml);
    const copy = parseXml(serializeNode(presetNode)).children[0];
    const used = collectIds(defs);
    function reid(node) {
      if (node.attrs && node.attrs.id) {
        const prefix = localName(node.name) === "filter" ? "filter" : localName(node.name);
        node.attrs.id = nextId(prefix, used);
        used.add(node.attrs.id);
      }
      (node.children || []).forEach(reid);
    }
    reid(copy);
    defs.children.push(copy);
    return { defsXml: writeDefs(defs), id: copy.attrs.id, filter: copy };
  }

  function filterUrl(value) {
    const m = /url\(#([^)]+)\)/.exec(value || "");
    return m ? m[1] : "";
  }

  function objectFilterId(obj) {
    if (!obj) return "";
    return filterUrl(obj.filter || obj.styleFilter || "");
  }

  function parseDocumentFilters(svgText) {
    const root = parseXml(svgText);
    const svg = findFirst(root, (n) => localName(n.name) === "svg") || root;
    const defs = findFirst(svg, (n) => localName(n.name) === "defs");
    const objects = {};
    findAll(svg, (n) => n.attrs && n.attrs.id).forEach((n) => {
      const style = n.attrs.style || "";
      const fromStyle = /(?:^|;)\s*filter\s*:\s*([^;]+)/.exec(style);
      const value = n.attrs.filter || (fromStyle ? fromStyle[1].trim() : "");
      if (value) objects[n.attrs.id] = value;
    });
    return {
      defsXml: defs ? serializeNode(defs) : '<defs id="defs1"></defs>',
      objectFilters: objects,
      filters: listFilters(defs ? serializeNode(defs) : ""),
    };
  }

  function annotateScene(scene, parsed) {
    if (!scene) return;
    const walk = (obj) => {
      if (!obj) return;
      const value = parsed.objectFilters[obj.id] || "";
      obj.filter = value && value !== "none" ? value : "";
      (obj.children || []).forEach(walk);
    };
    (scene.layers || []).forEach(walk);
    if (scene.rebuildIndex) scene.rebuildIndex();
    scene.drawList.forEach((item) => {
      item.obj.filter = parsed.objectFilters[item.id] || item.obj.filter || "";
    });
    scene.fullDirty = true;
  }

  async function readEngine() {
    const svg = await InkEngine.saveSvg();
    const parsed = parseDocumentFilters(svg);
    return { svg, parsed };
  }

  async function saveDefs(defsXml) {
    await InkEngine.run("setDefs", defsXml);
  }

  async function applyFilterToSelection(filterId, objects) {
    let defs = (await InkEngine.query("defs")) || '<defs id="defs1"></defs>';
    defs = applyAutoRegion(defs, filterId, objects || []);
    await saveDefs(defs);
    await InkEngine.run("setAttr", "filter", "url(#" + filterId + ")");
  }

  async function removeFiltersFromSelection() {
    await InkEngine.run("setAttr", "filter", "");
  }

  async function createFilterOnSelection(objects) {
    let defs = (await InkEngine.query("defs")) || '<defs id="defs1"></defs>';
    const created = newFilter(defs);
    await saveDefs(created.defsXml);
    if (objects && objects.length) await applyFilterToSelection(created.filter.attrs.id, objects);
    return created.filter.attrs.id;
  }

  const api = {
    PRIMITIVES,
    INPUTS_TWO,
    parseXml,
    serializeNode,
    listFilters,
    newFilter,
    findFilter,
    addPrimitive,
    duplicateFilter,
    removeFilterDef,
    updateFilter,
    updatePrimitive,
    removePrimitive,
    movePrimitive,
    duplicatePrimitive,
    applyAutoRegion,
    autoRegionFor,
    parsePresetCatalog,
    copyPreset,
    parseDocumentFilters,
    annotateScene,
    objectFilterId,
    filterUrl,
    readEngine,
    saveDefs,
    applyFilterToSelection,
    removeFiltersFromSelection,
    createFilterOnSelection,
    localName,
  };

  global.InkFilters = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
