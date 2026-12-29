/* Stock pattern and hatch library from Inkscape share/paint.
 * SPDX-License-Identifier: GPL-2.0-or-later
 * Pattern files are copied from Inkscape and stay under Inkscape's GPL.
 */
(function (global) {
  const SETS = [
    "Patterns.svg", "Hatches.svg", "Geometrical.svg", "Grids.svg", "Asian patterns.svg",
    "Decoratives.svg", "Halftones.svg", "Nature patterns.svg", "Shading.svg", "Textures.svg",
  ];
  let cache = null;

  function labelOf(el) {
    return el.getAttribute("inkscape:label") || el.getAttributeNS("http://www.inkscape.org/namespaces/inkscape", "label") || el.id;
  }

  async function load() {
    if (cache) return cache;
    const items = [];
    for (const file of SETS) {
      try {
        const text = await (await fetch("paint/" + encodeURIComponent(file).replace(/%2F/g, "/"))).text();
        const doc = new DOMParser().parseFromString(text, "image/svg+xml");
        doc.querySelectorAll("pattern, hatch").forEach((el) => {
          if (!el.id) return;
          items.push({
            id: el.id,
            label: labelOf(el),
            kind: el.tagName.toLowerCase(),
            set: file.replace(/\.svg$/, ""),
            xml: el.outerHTML,
            width: Number(el.getAttribute("width") || el.getAttribute("pitch") || 8),
            height: Number(el.getAttribute("height") || el.getAttribute("pitch") || 8),
          });
        });
      } catch (err) {
        console.warn("pattern library", file, err);
      }
    }
    cache = items;
    return items;
  }

  global.InkPatternLibrary = { load, SETS };
})(window);
