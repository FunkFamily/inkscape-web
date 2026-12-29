/* Find/Replace dialog. Follows Inkscape src/ui/dialog/find.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("find", `
    <label>Find: <input type="text" id="find-text" title="Find objects by their content or properties (exact or partial match)"></label>
    <label>Replace: <input type="text" id="find-replace" title="Replace match with this value"></label>
    <fieldset>
      <legend>Search in</legend>
      <label class="check"><input type="checkbox" id="find-in-text" checked> Text</label>
      <label class="check"><input type="checkbox" id="find-in-props" checked> Properties</label>
    </fieldset>
    <fieldset>
      <legend>Scope</legend>
      <label class="check"><input type="radio" name="find-scope" value="all" checked> All</label>
      <label class="check"><input type="radio" name="find-scope" value="layer"> Current layer</label>
      <label class="check"><input type="radio" name="find-scope" value="selection"> Selection</label>
    </fieldset>
    <details>
      <summary>Options</summary>
      <p class="hint">General</p>
      <label class="check"><input type="checkbox" id="find-case"> Case sensitive</label>
      <label class="check"><input type="checkbox" id="find-exact"> Exact match</label>
      <label class="check"><input type="checkbox" id="find-hidden"> Include hidden</label>
      <label class="check"><input type="checkbox" id="find-locked"> Include locked</label>
      <p class="hint">Properties</p>
      <label class="check"><input type="checkbox" id="find-id" checked> ID</label>
      <label class="check"><input type="checkbox" id="find-attr-name"> Attribute name</label>
      <label class="check"><input type="checkbox" id="find-attr-value" checked> Attribute value</label>
      <label class="check"><input type="checkbox" id="find-style" checked> Style</label>
      <label class="check"><input type="checkbox" id="find-font"> Font</label>
      <label class="check"><input type="checkbox" id="find-desc"> Desc</label>
      <label class="check"><input type="checkbox" id="find-title"> Title</label>
      <p class="hint">Object types</p>
      <label class="check"><input type="checkbox" id="find-all-types" checked> All types</label>
      <label class="check"><input type="checkbox" data-find-type="rect" checked> Rectangles</label>
      <label class="check"><input type="checkbox" data-find-type="ellipse" checked> Ellipses</label>
      <label class="check"><input type="checkbox" data-find-type="star" checked> Stars</label>
      <label class="check"><input type="checkbox" data-find-type="path" checked> Paths</label>
      <label class="check"><input type="checkbox" data-find-type="text" checked> Texts</label>
      <label class="check"><input type="checkbox" data-find-type="group" checked> Groups</label>
      <label class="check"><input type="checkbox" data-find-type="raw" checked> Clones</label>
      <label class="check"><input type="checkbox" data-find-type="image" checked> Images</label>
      <label class="check"><input type="checkbox" checked> Spirals</label>
      <label class="check"><input type="checkbox" checked> Offsets</label>
    </details>
    <p class="hint" id="find-status"></p>
    <div class="layer-actions">
      <button type="button" id="find-go">Find</button>
      <button type="button" id="find-replace-go">Replace All</button>
    </div>
  `);

  D.ready(() => {
    let lastHits = [];
    let cursor = 0;

    function norm(value) {
      const s = String(value || "");
      return document.getElementById("find-case").checked ? s : s.toLowerCase();
    }

    function matches(hay, needle) {
      if (!needle) return false;
      const a = norm(hay);
      const b = norm(needle);
      return document.getElementById("find-exact").checked ? a === b : a.includes(b);
    }

    function typeOk(obj) {
      if (document.getElementById("find-all-types").checked) return true;
      const box = document.querySelector(`[data-find-type="${obj.type}"]`);
      return !box || box.checked;
    }

    async function collect() {
      const q = document.getElementById("find-text").value;
      const scope = document.querySelector('input[name="find-scope"]:checked').value;
      const includeHidden = document.getElementById("find-hidden").checked;
      const includeLocked = document.getElementById("find-locked").checked;
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const hits = [];
      const selection = new Set(D.selectedIds());
      const layerId = D.editor().state().currentLayer;

      function inScope(node) {
        if (scope === "all") return true;
        if (scope === "selection") return selection.has(node.getAttribute("id"));
        const layer = node.closest("[inkscape\\:groupmode='layer']");
        return layer && layer.getAttribute("id") === layerId;
      }

      doc.querySelectorAll("[id]").forEach((node) => {
        if (node.closest("defs") || node.localName === "svg") return;
        if (!inScope(node)) return;
        const hidden = node.getAttribute("display") === "none" || node.getAttribute("visibility") === "hidden";
        const locked = node.getAttribute("sodipodi:insensitive") === "true";
        if (hidden && !includeHidden) return;
        if (locked && !includeLocked) return;
        const type = node.localName === "rect" ? "rect"
          : node.localName === "ellipse" || node.localName === "circle" ? "ellipse"
          : node.localName === "text" ? "text"
          : node.localName === "g" ? "group"
          : node.getAttribute("sodipodi:type") === "star" ? "star"
          : "path";
        if (!typeOk({ type })) return;
        let hit = false;
        if (document.getElementById("find-in-text").checked && node.localName === "text") {
          hit = matches(node.textContent, q);
        }
        if (!hit && document.getElementById("find-in-props").checked) {
          if (document.getElementById("find-id").checked && matches(node.getAttribute("id"), q)) hit = true;
          if (document.getElementById("find-style").checked && matches(node.getAttribute("style"), q)) hit = true;
          if (document.getElementById("find-font").checked && matches(node.getAttribute("font-family"), q)) hit = true;
          if (document.getElementById("find-attr-value").checked) {
            Array.from(node.attributes).forEach((a) => { if (matches(a.value, q)) hit = true; });
          }
          if (document.getElementById("find-attr-name").checked) {
            Array.from(node.attributes).forEach((a) => { if (matches(a.name, q)) hit = true; });
          }
          const title = node.querySelector(":scope > title");
          const desc = node.querySelector(":scope > desc");
          if (document.getElementById("find-title").checked && title && matches(title.textContent, q)) hit = true;
          if (document.getElementById("find-desc").checked && desc && matches(desc.textContent, q)) hit = true;
        }
        if (hit) hits.push(node.getAttribute("id"));
      });
      return hits;
    }

    document.getElementById("find-go").onclick = async () => {
      lastHits = await collect();
      document.getElementById("find-status").textContent = lastHits.length + " match" + (lastHits.length === 1 ? "" : "es");
      if (!lastHits.length) return;
      const id = lastHits[cursor % lastHits.length];
      cursor += 1;
      await InkEngine.call("select", id, 0);
      await D.editor().syncFromEngine();
    };

    document.getElementById("find-replace-go").onclick = async () => {
      const q = document.getElementById("find-text").value;
      const r = document.getElementById("find-replace").value;
      const hits = await collect();
      await D.mutateSvg((doc) => {
        hits.forEach((id) => {
          const node = doc.getElementById(id);
          if (!node) return;
          if (node.localName === "text" && document.getElementById("find-in-text").checked) {
            const flags = document.getElementById("find-case").checked ? "g" : "gi";
            const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);
            node.textContent = node.textContent.replace(re, r);
          }
          if (document.getElementById("find-id").checked && node.getAttribute("id") === q) {
            node.setAttribute("id", r);
          }
        });
      });
      document.getElementById("find-status").textContent = "Replaced in " + hits.length + " object" + (hits.length === 1 ? "" : "s");
    };
  });
})();
