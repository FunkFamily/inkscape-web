/* Extension Gallery. Follows Inkscape share/ui/dialog-extensions.glade.
 * Python extensions are out of scope for this worker; the dialog itself is matched.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("extensions", `
    <label>Thumbnail size <input type="range" id="eg-thumb" min="16" max="64" value="32"></label>
    <input type="search" id="eg-search" placeholder="Search..." title="Search...">
    <p class="hint">Select extension to run:</p>
    <ul id="eg-list" class="gallery-list"></ul>
    <p class="hint" id="eg-info">Python extensions are out of scope. This dialog lists the same gallery controls as desktop Inkscape.</p>
    <button type="button" id="eg-run">Run...</button>
  `);

  D.ready(() => {
    const items = [
      { name: "Voronoi Pattern", info: "Generate a Voronoi pattern. Python extension, out of scope." },
      { name: "Lorem ipsum", info: "Insert placeholder text. Python extension, out of scope." },
      { name: "Frame", info: "Draw a frame around the selection. Python extension, out of scope." },
      { name: "Triangle", info: "Draw a triangle. Python extension, out of scope." },
      { name: "Deep Ungroup", info: "Ungroup nested groups. Python extension, out of scope." },
    ];
    let selected = null;

    function render() {
      const q = (document.getElementById("eg-search").value || "").toLowerCase();
      const size = Number(document.getElementById("eg-thumb").value) || 32;
      const list = document.getElementById("eg-list");
      list.replaceChildren();
      items.filter((it) => !q || it.name.toLowerCase().includes(q)).forEach((it) => {
        const li = document.createElement("li");
        li.style.minHeight = size + "px";
        li.textContent = it.name;
        li.classList.toggle("current", selected === it);
        li.onclick = () => {
          selected = it;
          document.getElementById("eg-info").textContent = it.info;
          render();
        };
        list.appendChild(li);
      });
    }

    document.getElementById("eg-search").oninput = render;
    document.getElementById("eg-thumb").oninput = render;
    document.getElementById("eg-run").onclick = () => {
      document.getElementById("eg-info").textContent = selected
        ? selected.name + ": Python extensions are out of scope and do not run in this browser editor."
        : "Select an extension first. Python extensions are out of scope.";
    };
    render();
  });
})();
