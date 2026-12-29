/* XML Editor. Follows Inkscape share/ui/dialog-xml.glade, xml-tree.cpp, and attrdialog.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("xml", `
    <div class="xml-toolbar">
      <button type="button" id="xml-new-elem" title="New element node">New element</button>
      <button type="button" id="xml-new-text" title="New text node">New text</button>
      <button type="button" id="xml-dup" title="Duplicate node">Duplicate</button>
      <button type="button" id="xml-del" title="Delete node">Delete</button>
      <button type="button" id="xml-unindent" title="Unindent node">Unindent</button>
      <button type="button" id="xml-indent" title="Indent node">Indent</button>
      <button type="button" id="xml-raise" title="Raise node">Raise</button>
      <button type="button" id="xml-lower" title="Lower node">Lower</button>
      <select id="xml-layout" title="Automatic Layout">
        <option value="auto">Automatic Layout</option>
        <option value="h">Horizontal Layout</option>
        <option value="v">Vertical Layout</option>
      </select>
    </div>
    <div class="xml-split" id="xml-split">
      <ul id="xml-tree" title="Drag to reorder nodes"></ul>
      <div>
        <table id="xml-attrs">
          <thead><tr><th>Name</th><th>Value</th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="layer-actions">
          <input type="text" id="xml-attr-name" placeholder="Attribute Name">
          <input type="text" id="xml-attr-value" placeholder="Attribute Value">
          <button type="button" id="xml-attr-set">Set</button>
        </div>
      </div>
    </div>
  `);

  D.ready(() => {
    let selectedPath = [];

    function nodeAt(doc, path) {
      let node = doc.documentElement;
      path.forEach((i) => { node = node && node.children[i]; });
      return node;
    }

    function walk(node, path, list) {
      const li = document.createElement("li");
      const id = node.getAttribute && node.getAttribute("id");
      li.textContent = "<" + node.localName + (id ? ' id="' + id + '"' : "") + ">";
      li.dataset.path = path.join(".");
      li.classList.toggle("current", selectedPath.join(".") === path.join("."));
      li.onclick = (evt) => {
        evt.stopPropagation();
        selectedPath = path.slice();
        refresh();
      };
      list.appendChild(li);
      Array.from(node.children || []).forEach((child, i) => walk(child, path.concat(i), list));
    }

    async function refresh() {
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const tree = document.getElementById("xml-tree");
      tree.replaceChildren();
      walk(doc.documentElement, [], tree);
      const node = nodeAt(doc, selectedPath) || doc.documentElement;
      const body = document.querySelector("#xml-attrs tbody");
      body.replaceChildren();
      Array.from(node.attributes || []).forEach((attr) => {
        const tr = document.createElement("tr");
        tr.innerHTML = "<td>" + attr.name + "</td><td>" + attr.value + "</td>";
        tr.onclick = () => {
          document.getElementById("xml-attr-name").value = attr.name;
          document.getElementById("xml-attr-value").value = attr.value;
        };
        body.appendChild(tr);
      });
      const layout = document.getElementById("xml-layout").value;
      document.getElementById("xml-split").classList.toggle("horizontal", layout === "h");
    }

    async function edit(fn) {
      await D.mutateSvg((doc) => {
        const node = nodeAt(doc, selectedPath) || doc.documentElement;
        fn(doc, node);
      });
      refresh();
    }

    document.getElementById("xml-new-elem").onclick = () => edit((doc, node) => {
      const name = prompt("Element name", "g") || "g";
      node.appendChild(doc.createElementNS("http://www.w3.org/2000/svg", name));
    });
    document.getElementById("xml-new-text").onclick = () => edit((doc, node) => {
      node.appendChild(doc.createTextNode(prompt("Text", "") || ""));
    });
    document.getElementById("xml-dup").onclick = () => edit((doc, node) => {
      if (node.parentNode) node.parentNode.insertBefore(node.cloneNode(true), node.nextSibling);
    });
    document.getElementById("xml-del").onclick = () => edit((doc, node) => {
      if (node.parentNode && node !== doc.documentElement) node.remove();
    });
    document.getElementById("xml-indent").onclick = () => edit((doc, node) => {
      const prev = node.previousElementSibling;
      if (prev) prev.appendChild(node);
    });
    document.getElementById("xml-unindent").onclick = () => edit((doc, node) => {
      if (node.parentNode && node.parentNode.parentNode) node.parentNode.parentNode.insertBefore(node, node.parentNode.nextSibling);
    });
    document.getElementById("xml-raise").onclick = () => edit((doc, node) => {
      if (node.previousElementSibling) node.parentNode.insertBefore(node, node.previousElementSibling);
    });
    document.getElementById("xml-lower").onclick = () => edit((doc, node) => {
      if (node.nextElementSibling) node.parentNode.insertBefore(node.nextElementSibling, node);
    });
    document.getElementById("xml-attr-set").onclick = () => edit((doc, node) => {
      const name = document.getElementById("xml-attr-name").value.trim();
      const value = document.getElementById("xml-attr-value").value;
      if (!name) return;
      if (value === "") node.removeAttribute(name);
      else node.setAttribute(name, value);
    });
    document.getElementById("xml-layout").onchange = refresh;
    window.addEventListener("ink-sync", refresh);
    refresh();
  });
})();
