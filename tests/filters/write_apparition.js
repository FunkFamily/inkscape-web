/* Save the Apparition gallery filter on the same rectangle used by the other filter checks. */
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

async function main() {
  const dest = process.argv[2] || "/tmp/filter-parity/web-apparition.svg";
  const factory = require(path.join(ROOT, "web/engine/inkscape-engine.js"));
  const Module = await factory({
    locateFile: (p) => path.join(ROOT, "web/engine", p),
    wasmBinary: fs.readFileSync(path.join(ROOT, "web/engine/inkscape-engine.wasm")),
  });
  const c = (name, ret, args) => Module.cwrap(name, ret, args);
  const engine = {
    create: c("ink_engine_create", "number", []),
    neu: c("ink_engine_new_document", "number", ["number", "number", "number"]),
    addRect: c("ink_engine_add_rect", "string", ["number", "number", "number", "number", "number"]),
    save: c("ink_engine_save_svg", "string", ["number"]),
    query: c("ink_engine_query", "string", ["number", "string", "string"]),
    run: c("ink_engine_run", "string", ["number", "string", "string", "string", "number", "number", "number", "number"]),
    state: c("ink_engine_state_json", "string", ["number"]),
    select: c("ink_engine_select", "number", ["number", "string", "number"]),
  };
  const InkFilters = loadFilters();
  const h = engine.create();
  engine.neu(h, 200, 200);
  const id = engine.addRect(h, 40, 40, 80, 80);
  engine.select(h, id, 0);
  const state = JSON.parse(engine.state(h));
  const walk = (nodes) => {
    for (const n of nodes || []) {
      if (n.id === id) return n;
      const hit = walk(n.children);
      if (hit) return hit;
    }
    return null;
  };
  const obj = walk(state.layers);
  const catalog = InkFilters.parsePresetCatalog(fs.readFileSync(path.join(ROOT, "web/filters/filters.svg"), "utf8"));
  const preset = catalog.find((p) => p.label === "Apparition");
  let defs = engine.query(h, "defs", "");
  const copied = InkFilters.copyPreset(defs, preset.node);
  defs = InkFilters.applyAutoRegion(copied.defsXml, copied.id, [obj]);
  engine.run(h, "setDefs", defs, "", 0, 0, 0, 0);
  engine.run(h, "setAttr", "filter", "url(#" + copied.id + ")", 0, 0, 0, 0);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, engine.save(h));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
