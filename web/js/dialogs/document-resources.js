/* Document Resources dialog. Follows Inkscape share/ui/dialog-document-resources.glade.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const KINDS = [
    ["fonts", "Fonts"],
    ["swatches", "Swatches"],
    ["gradients", "Gradients"],
    ["patterns", "Patterns"],
    ["symbols", "Symbols"],
    ["markers", "Markers"],
    ["filters", "Filters"],
    ["clippaths", "Clip paths"],
    ["masks", "Masks"],
    ["images", "Images"],
  ];
  D.register("resources", `
    <div class="layer-actions">
      <button type="button" id="res-label" title="Edit label">Edit label</button>
      <button type="button" id="res-select" title="Select this on canvas (if applicable) or in the XML dialog (e.g. a pattern in the 'defs' section)">Select</button>
      <button type="button" id="res-del" title="Delete selected item from the document">Delete</button>
      <button type="button" id="res-export" title="Export">Export</button>
      <button type="button" id="res-vacuum" title="Remove unused definitions">Remove unused definitions</button>
    </div>
    <div class="res-split">
      <ul id="res-kinds"></ul>
      <div>
        <table id="res-table">
          <thead><tr><th>Property</th><th>Count</th><th>Value</th></tr></thead>
          <tbody></tbody>
        </table>
        <ul id="res-items"></ul>
      </div>
    </div>
  `);

  D.ready(() => {
    let kind = "gradients";
    let selectedId = "";

    function itemsOf(doc, key) {
      if (key === "fonts") return Array.from(doc.querySelectorAll("font, font-face"));
      if (key === "swatches") return Array.from(doc.querySelectorAll("solidColor"));
      if (key === "gradients") return Array.from(doc.querySelectorAll("linearGradient, radialGradient"));
      if (key === "patterns") return Array.from(doc.querySelectorAll("pattern"));
      if (key === "symbols") return Array.from(doc.querySelectorAll("symbol"));
      if (key === "markers") return Array.from(doc.querySelectorAll("marker"));
      if (key === "filters") return Array.from(doc.querySelectorAll("filter"));
      if (key === "clippaths") return Array.from(doc.querySelectorAll("clipPath"));
      if (key === "masks") return Array.from(doc.querySelectorAll("mask"));
      if (key === "images") return Array.from(doc.querySelectorAll("image"));
      return [];
    }

    async function refresh() {
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const kinds = document.getElementById("res-kinds");
      kinds.replaceChildren();
      KINDS.forEach(([key, label]) => {
        const li = document.createElement("li");
        const count = itemsOf(doc, key).length;
        li.textContent = label + " (" + count + ")";
        li.classList.toggle("current", kind === key);
        li.onclick = () => { kind = key; refresh(); };
        kinds.appendChild(li);
      });
      const items = itemsOf(doc, kind);
      const body = document.querySelector("#res-table tbody");
      body.replaceChildren();
      const row = document.createElement("tr");
      row.innerHTML = "<td>" + kind + "</td><td>" + items.length + "</td><td>" + items.map((n) => n.getAttribute("id") || "").join(", ") + "</td>";
      body.appendChild(row);
      const list = document.getElementById("res-items");
      list.replaceChildren();
      items.forEach((node) => {
        const li = document.createElement("li");
        const id = node.getAttribute("id") || "";
        li.textContent = (node.getAttribute("inkscape:label") || id || node.localName);
        li.classList.toggle("current", selectedId === id);
        li.onclick = () => { selectedId = id; refresh(); };
        list.appendChild(li);
      });
    }

    document.getElementById("res-label").onclick = async () => {
      if (!selectedId) return;
      const name = prompt("Edit label", selectedId);
      if (name == null) return;
      await D.mutateSvg((doc) => {
        const node = doc.getElementById(selectedId);
        if (node) node.setAttribute("inkscape:label", name);
      });
      refresh();
    };
    document.getElementById("res-select").onclick = async () => {
      if (!selectedId) return;
      await InkEngine.call("select", selectedId, 0);
      await D.editor().syncFromEngine();
    };
    document.getElementById("res-del").onclick = async () => {
      if (!selectedId) return;
      await D.mutateSvg((doc) => {
        const node = doc.getElementById(selectedId);
        if (node) node.remove();
      });
      selectedId = "";
      refresh();
    };
    document.getElementById("res-export").onclick = async () => {
      const svg = await D.readSvg();
      const blob = new Blob([svg], { type: "image/svg+xml" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "document-resources.svg";
      a.click();
    };
    document.getElementById("res-vacuum").onclick = async () => {
      await D.mutateSvg((doc) => {
        const ids = Array.from(doc.querySelectorAll("defs [id]")).map((node) => node.getAttribute("id")).filter(Boolean);
        ids.forEach((id) => {
          const node = doc.getElementById(id);
          if (!node || !node.closest("defs")) return;
          const clone = doc.documentElement.cloneNode(true);
          const self = clone.querySelector("#" + CSS.escape(id));
          if (self) self.remove();
          const hay = clone.outerHTML;
          if (!hay.includes("#" + id) && !hay.includes("url(#" + id + ")")) node.remove();
        });
      });
      refresh();
    };
    window.addEventListener("ink-sync", refresh);
    refresh();
  });
})();
