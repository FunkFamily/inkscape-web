/* Build filtered SVG files with the browser engine and filter code. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "../..");

function loadFilters() {
  const src = fs.readFileSync(path.join(ROOT, "web/js/filters.js"), "utf8");
  const sandbox = { console, module: { exports: {} }, globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox.InkFilters || sandbox.module.exports;
}

async function loadEngine() {
  const factory = require(path.join(ROOT, "web/engine/inkscape-engine.js"));
  const Module = await factory({
    locateFile: (p) => path.join(ROOT, "web/engine", p),
    wasmBinary: fs.readFileSync(path.join(ROOT, "web/engine/inkscape-engine.wasm")),
  });
  const c = (name, ret, args) => Module.cwrap(name, ret, args);
  return {
    create: c("ink_engine_create", "number", []),
    neu: c("ink_engine_new_document", "number", ["number", "number", "number"]),
    addRect: c("ink_engine_add_rect", "string", ["number", "number", "number", "number", "number"]),
    save: c("ink_engine_save_svg", "string", ["number"]),
    query: c("ink_engine_query", "string", ["number", "string", "string"]),
    run: c("ink_engine_run", "string", ["number", "string", "string", "string", "number", "number", "number", "number"]),
    state: c("ink_engine_state_json", "string", ["number"]),
    select: c("ink_engine_select", "number", ["number", "string", "number"]),
  };
}

function objectFromState(engine, handle, id) {
  const state = JSON.parse(engine.state(handle));
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n.id === id) return n;
      const hit = walk(n.children);
      if (hit) return hit;
    }
    return null;
  };
  return walk(state.layers);
}

async function main() {
  const outDir = process.argv[2] || "/tmp/filter-parity";
  fs.mkdirSync(outDir, { recursive: true });
  const InkFilters = loadFilters();
  const engine = await loadEngine();
  const h = engine.create();
  engine.neu(h, 200, 200);
  const id = engine.addRect(h, 40, 40, 80, 80);
  engine.select(h, id, 0);
  const obj = objectFromState(engine, h, id);

  // Filter Editor path: new filter + Gaussian Blur, then set blur size to 2
  // to match Inkscape's Filters > Blur default of stdDeviation 2.
  let defs = engine.query(h, "defs", "");
  const created = InkFilters.newFilter(defs, "Blur");
  defs = created.defsXml;
  const added = InkFilters.addPrimitive(defs, created.filter.attrs.id, "feGaussianBlur");
  defs = InkFilters.updatePrimitive(added.defsXml, created.filter.attrs.id, added.primitive.attrs.id, {
    stdDeviation: "2 2",
    result: "blur",
  });
  defs = InkFilters.applyAutoRegion(defs, created.filter.attrs.id, [obj]);
  engine.run(h, "setDefs", defs, "", 0, 0, 0, 0);
  engine.run(h, "setAttr", "filter", "url(#" + created.filter.attrs.id + ")", 0, 0, 0, 0);
  fs.writeFileSync(path.join(outDir, "web-blur.svg"), engine.save(h));

  // Remove Filters
  engine.run(h, "setAttr", "filter", "", 0, 0, 0, 0);
  fs.writeFileSync(path.join(outDir, "web-nofilter.svg"), engine.save(h));

  // Re-apply and also write a gallery preset copy of Inset (f031)
  engine.neu(h, 200, 200);
  const id2 = engine.addRect(h, 40, 40, 80, 80);
  engine.select(h, id2, 0);
  const obj2 = objectFromState(engine, h, id2);
  const catalog = InkFilters.parsePresetCatalog(fs.readFileSync(path.join(ROOT, "web/filters/filters.svg"), "utf8"));
  const inset = catalog.find((p) => p.id === "f031" || p.label === "Inset");
  defs = engine.query(h, "defs", "");
  const copied = InkFilters.copyPreset(defs, inset.node);
  defs = InkFilters.applyAutoRegion(copied.defsXml, copied.id, [obj2]);
  engine.run(h, "setDefs", defs, "", 0, 0, 0, 0);
  engine.run(h, "setAttr", "filter", "url(#" + copied.id + ")", 0, 0, 0, 0);
  fs.writeFileSync(path.join(outDir, "web-inset.svg"), engine.save(h));

  const region = InkFilters.findFilter(defs, copied.id);
  fs.writeFileSync(path.join(outDir, "web-meta.json"), JSON.stringify({
    rectId: id,
    blurFilterId: created.filter.attrs.id,
    insetId: copied.id,
    insetLabel: region && region.label,
    presetCount: catalog.length,
    blurRegion: InkFilters.findFilter(InkFilters.parseDocumentFilters(fs.readFileSync(path.join(outDir, "web-blur.svg"), "utf8")).defsXml, created.filter.attrs.id),
  }, null, 2));
  console.log("wrote", outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
