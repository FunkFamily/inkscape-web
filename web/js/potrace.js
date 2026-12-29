/* SPDX-License-Identifier: GPL-2.0-or-later
 * Load the Potrace WebAssembly build used by the paint bucket.
 */
(function (global) {
  let ready = null;

  function load() {
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "potrace/potrace.js";
      script.onload = () => {
        if (typeof createPotrace !== "function") {
          reject(new Error("Potrace module missing"));
          return;
        }
        createPotrace({ locateFile: (file) => "potrace/" + file }).then(resolve, reject);
      };
      script.onerror = () => reject(new Error("Potrace script failed"));
      document.head.appendChild(script);
    });
    return ready;
  }

  async function traceMask(mask, w, h, box) {
    const mod = await load();
    const ptr = mod._malloc(mask.length);
    mod.HEAPU8.set(mask, ptr);
    const out = mod._potrace_mask(ptr, w, h, box.minx, box.miny, box.maxx, box.maxy);
    mod._free(ptr);
    if (!out) return "";
    const d = mod.UTF8ToString(out);
    mod._potrace_free(out);
    return d;
  }

  global.InkPotrace = { traceMask };
})(window);
