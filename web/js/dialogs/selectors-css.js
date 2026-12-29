/* Selectors and CSS dialog. Follows Inkscape share/ui/dialog-css.glade and styledialog.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("selectors", `
    <div class="css-head">
      <button type="button" id="css-add" title="Add">+</button>
      <span>Selector</span>
      <span> {</span>
    </div>
    <ul id="css-tree"></ul>
    <p>}</p>
    <div id="css-style-pane">
      <p class="hint">property / value</p>
      <div id="css-props"></div>
      <div class="layer-actions">
        <input type="text" id="css-prop" placeholder="property">
        <input type="text" id="css-val" placeholder="value">
        <button type="button" id="css-apply">Add</button>
      </div>
    </div>
  `);

  D.ready(() => {
    let selected = "";

    function parseRules(css) {
      const rules = [];
      String(css || "").replace(/([^{}]+)\{([^}]*)\}/g, (_, sel, body) => {
        rules.push({ selector: sel.trim(), body: body.trim() });
        return "";
      });
      return rules;
    }

    function rulesToCss(rules) {
      return rules.map((r) => r.selector + " { " + r.body + " }").join("\n");
    }

    async function stylesheet() {
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const style = doc.querySelector("style");
      return { doc, css: style ? style.textContent : "" };
    }

    async function writeCss(css) {
      await D.mutateSvg((doc) => {
        let style = doc.querySelector("style");
        if (!style) {
          style = doc.createElementNS("http://www.w3.org/2000/svg", "style");
          let defs = doc.querySelector("defs");
          if (!defs) {
            defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
            doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
          }
          defs.appendChild(style);
        }
        style.textContent = css;
      });
    }

    async function refresh() {
      const { css } = await stylesheet();
      const rules = parseRules(css);
      const tree = document.getElementById("css-tree");
      tree.replaceChildren();
      rules.forEach((rule) => {
        const li = document.createElement("li");
        li.textContent = rule.selector;
        li.classList.toggle("current", selected === rule.selector);
        li.onclick = () => { selected = rule.selector; refresh(); };
        tree.appendChild(li);
      });
      const pane = document.getElementById("css-props");
      pane.replaceChildren();
      const rule = rules.find((r) => r.selector === selected);
      if (!rule) return;
      rule.body.split(";").map((p) => p.trim()).filter(Boolean).forEach((pair) => {
        const [name, value] = pair.split(":").map((s) => (s || "").trim());
        const row = document.createElement("div");
        row.textContent = name + ": " + value + "  (Stylesheet value)";
        pane.appendChild(row);
      });
    }

    document.getElementById("css-add").onclick = async () => {
      const name = prompt("CSS selector", ".cls");
      if (!name) return;
      const { css } = await stylesheet();
      const rules = parseRules(css);
      rules.push({ selector: name, body: "" });
      selected = name;
      await writeCss(rulesToCss(rules));
      refresh();
    };

    document.getElementById("css-apply").onclick = async () => {
      if (!selected) return;
      const prop = document.getElementById("css-prop").value.trim();
      const val = document.getElementById("css-val").value.trim();
      if (!prop) return;
      const { css } = await stylesheet();
      const rules = parseRules(css);
      const rule = rules.find((r) => r.selector === selected);
      if (!rule) return;
      rule.body = (rule.body ? rule.body.replace(/;?\s*$/, "; ") : "") + prop + ": " + val;
      await writeCss(rulesToCss(rules));
      if (selected.startsWith(".")) {
        const cls = selected.slice(1).split(/[.\s:#\[]/)[0];
        const ids = D.selectedIds();
        if (cls && ids.length) {
          await D.mutateSvg((doc) => {
            ids.forEach((id) => {
              const node = doc.getElementById(id);
              if (!node) return;
              const current = (node.getAttribute("class") || "").split(/\s+/).filter(Boolean);
              if (!current.includes(cls)) current.push(cls);
              node.setAttribute("class", current.join(" "));
            });
          });
        }
      }
      refresh();
    };

    window.addEventListener("ink-sync", refresh);
    refresh();
  });
})();
