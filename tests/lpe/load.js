/* Load the browser LPE scripts into Node for parity tests. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function loadLpe(root) {
  const ctx = { console, globalThis: {} };
  ctx.window = ctx.globalThis;
  ctx.global = ctx.globalThis;
  vm.createContext(ctx);
  ["path.js", "catalog.js", "effects.js"].forEach((name) => {
    const file = path.join(root, "web/js/lpe", name);
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  });
  return ctx.globalThis;
}

module.exports = { loadLpe };
