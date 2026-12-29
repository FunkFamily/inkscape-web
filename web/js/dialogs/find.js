/* Find/Replace dialog. Behaviour follows Inkscape src/ui/dialog/find.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("find", `
    <label>Find: <input type="text" id="find-text" title="Find objects by their content or properties (exact or partial match)"></label>
    <label>Replace: <input type="text" id="find-replace" title="Replace match with this value"></label>
    <fieldset>
      <legend>Search in</legend>
      <label class="check"><input type="radio" name="find-in" id="find-in-text" value="text" checked> Text</label>
      <label class="check"><input type="radio" name="find-in" id="find-in-props" value="props"> Properties</label>
    </fieldset>
    <fieldset>
      <legend>Scope</legend>
      <label class="check"><input type="radio" name="find-scope" value="all" checked> All</label>
      <label class="check"><input type="radio" name="find-scope" value="layer"> Current layer</label>
      <label class="check"><input type="radio" name="find-scope" value="selection"> Selection</label>
    </fieldset>
    <details open>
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
      <label class="check"><input type="checkbox" data-find-type="spiral" checked> Spirals</label>
      <label class="check"><input type="checkbox" data-find-type="path" checked> Paths</label>
      <label class="check"><input type="checkbox" data-find-type="text" checked> Texts</label>
      <label class="check"><input type="checkbox" data-find-type="group" checked> Groups</label>
      <label class="check"><input type="checkbox" data-find-type="clone" checked> Clones</label>
      <label class="check"><input type="checkbox" data-find-type="image" checked> Images</label>
      <label class="check"><input type="checkbox" data-find-type="offset" checked> Offsets</label>
    </details>
    <p class="hint" id="find-status"></p>
    <div class="layer-actions">
      <button type="button" id="find-go" title="Select all objects matching the selection criteria">Find</button>
      <button type="button" id="find-replace-go" title="Replace all matches">Replace All</button>
    </div>
  `);

  D.ready(() => {
    function opts() {
      return {
        find: document.getElementById("find-text").value,
        replace: document.getElementById("find-replace").value,
        text: document.getElementById("find-in-text").checked,
        props: document.getElementById("find-in-props").checked,
        scope: document.querySelector('input[name="find-scope"]:checked').value,
        exact: document.getElementById("find-exact").checked,
        casematch: document.getElementById("find-case").checked,
        hidden: document.getElementById("find-hidden").checked,
        locked: document.getElementById("find-locked").checked,
        ids: document.getElementById("find-id").checked,
        attrname: document.getElementById("find-attr-name").checked,
        attrvalue: document.getElementById("find-attr-value").checked,
        style: document.getElementById("find-style").checked,
        font: document.getElementById("find-font").checked,
        desc: document.getElementById("find-desc").checked,
        title: document.getElementById("find-title").checked,
        alltypes: document.getElementById("find-all-types").checked,
      };
    }

    function strcmpPos(str, find, exact, casematch, start) {
      let ustr = String(str || "");
      let ufind = String(find || "");
      if (!casematch) {
        ustr = ustr.toLowerCase();
        ufind = ufind.toLowerCase();
      }
      if (exact) return ustr === ufind ? 0 : -1;
      return ustr.indexOf(ufind, start || 0);
    }

    function findReplace(str, find, replace, exact, casematch) {
      let ustr = String(str || "");
      let ufind = String(find || "");
      if (!casematch) ufind = ufind.toLowerCase();
      let n = strcmpPos(ustr, ufind, exact, casematch, 0);
      while (n !== -1) {
        ustr = ustr.slice(0, n) + replace + ustr.slice(n + find.length);
        n = strcmpPos(ustr, ufind, exact, casematch, n + replace.length);
        if (exact) break;
      }
      return ustr;
    }

    function typeOf(node) {
      const name = node.localName;
      if (name === "rect") return "rect";
      if (name === "ellipse" || name === "circle") return "ellipse";
      if (name === "text") return "text";
      if (name === "image") return "image";
      if (name === "use") return "clone";
      if (node.getAttribute("sodipodi:type") === "star") {
        return node.getAttribute("inkscape:flatsided") === "true" ? "star" : "star";
      }
      if (node.getAttribute("sodipodi:type") === "spiral") return "spiral";
      if (node.getAttribute("sodipodi:type") === "inkscape:offset") return "offset";
      if (name === "g") return node.getAttribute("inkscape:groupmode") === "layer" ? "layer" : "group";
      return "path";
    }

    function typeOk(node, o) {
      if (o.alltypes) return true;
      const t = typeOf(node);
      const box = document.querySelector(`[data-find-type="${t}"]`);
      return !box || box.checked;
    }

    function childText(node, name) {
      const el = Array.from(node.children || []).find((c) => c.localName === name);
      return el ? el.textContent || "" : "";
    }

    function setChildText(doc, node, name, value) {
      let el = Array.from(node.children || []).find((c) => c.localName === name);
      if (!el) {
        el = doc.createElementNS("http://www.w3.org/2000/svg", name);
        node.insertBefore(el, node.firstChild);
      }
      el.textContent = value;
    }

    function matchesNode(node, o, replace, doc) {
      if (!o.find) return false;
      let found = false;
      if (o.text) {
        if (typeOf(node) === "text" && strcmpPos(node.textContent, o.find, o.exact, o.casematch) !== -1) {
          found = true;
          if (replace) node.textContent = findReplace(node.textContent, o.find, o.replace, o.exact, o.casematch);
        }
        return found;
      }
      if (o.ids && strcmpPos(node.getAttribute("id"), o.find, o.exact, o.casematch) !== -1) {
        found = true;
        if (replace) node.setAttribute("id", findReplace(node.getAttribute("id"), o.find, o.replace, o.exact, o.casematch));
      }
      if (o.style && node.getAttribute("style") && strcmpPos(node.getAttribute("style"), o.find, o.exact, o.casematch) !== -1) {
        found = true;
        if (replace) node.setAttribute("style", findReplace(node.getAttribute("style"), o.find, o.replace, o.exact, o.casematch));
      }
      if (o.attrname) {
        Array.from(node.attributes).forEach((a) => {
          const hit = o.exact ? true : a.name.includes(o.find);
          if (o.exact ? a.name === o.find || node.hasAttribute(o.find) : hit) found = true;
        });
      }
      if (o.attrvalue) {
        Array.from(node.attributes).forEach((a) => {
          if (strcmpPos(a.value, o.find, o.exact, o.casematch) !== -1) {
            found = true;
            if (replace) node.setAttribute(a.name, findReplace(a.value, o.find, o.replace, o.exact, o.casematch));
          }
        });
      }
      if (o.font) {
        const style = node.getAttribute("style") || "";
        const family = node.getAttribute("font-family") || "";
        if (strcmpPos(style, o.find, o.exact, o.casematch) !== -1 || strcmpPos(family, o.find, o.exact, o.casematch) !== -1) {
          found = true;
          if (replace && style) node.setAttribute("style", findReplace(style, o.find, o.replace, false, o.casematch));
        }
      }
      if (o.title && strcmpPos(childText(node, "title"), o.find, o.exact, o.casematch) !== -1) {
        found = true;
        if (replace) setChildText(doc, node, "title", findReplace(childText(node, "title"), o.find, o.replace, o.exact, o.casematch));
      }
      if (o.desc && strcmpPos(childText(node, "desc"), o.find, o.exact, o.casematch) !== -1) {
        found = true;
        if (replace) setChildText(doc, node, "desc", findReplace(childText(node, "desc"), o.find, o.replace, o.exact, o.casematch));
      }
      return found;
    }

    async function run(replace) {
      const o = opts();
      if (replace && !o.find) {
        document.getElementById("find-status").textContent = "Nothing to replace";
        return;
      }
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const selection = new Set(D.selectedIds());
      const layerId = D.editor().state().currentLayer;
      const candidates = [];
      const hits = [];

      function inScope(node) {
        if (o.scope === "all") return true;
        if (o.scope === "selection") return selection.has(node.getAttribute("id"));
        const layer = node.closest("[inkscape\\:groupmode='layer']");
        return layer && layer.getAttribute("id") === layerId;
      }

      doc.querySelectorAll("[id]").forEach((node) => {
        if (node.closest("defs") || node.localName === "svg") return;
        if (node.getAttribute("inkscape:groupmode") === "layer") return;
        if (!inScope(node)) return;
        const hidden = node.getAttribute("display") === "none" || node.getAttribute("visibility") === "hidden";
        const locked = node.getAttribute("sodipodi:insensitive") === "true";
        if (hidden && !o.hidden) return;
        if (locked && !o.locked) return;
        if (!typeOk(node, o)) return;
        candidates.push(node);
        if (matchesNode(node, o, replace, doc)) hits.push(node.getAttribute("id"));
      });

      if (replace) await D.writeSvg(D.serializeSvg(doc));

      if (!hits.length) {
        document.getElementById("find-status").textContent = "Nothing found";
        if (o.scope !== "selection") {
          await InkEngine.call("clearSelection");
          await D.editor().syncFromEngine();
        }
        return;
      }
      await InkEngine.call("select", hits.join(","), 0);
      await D.editor().syncFromEngine();
      document.getElementById("find-status").textContent = replace
        ? hits.length + (hits.length === 1 ? " match replaced" : " matches replaced")
        : hits.length + (hits.length === 1 ? " object found" : " objects found");
      document.getElementById("find-replace-go").disabled = o.attrname && o.props;
    }

    document.getElementById("find-go").onclick = () => run(false);
    document.getElementById("find-replace-go").onclick = () => run(true);
  });
})();
