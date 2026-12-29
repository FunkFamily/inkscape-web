/* Font Collections dialog. Follows Inkscape share/ui/dialog-font-collections.glade.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const KEY = "inkscape-web-font-collections";
  D.register("fontcollections", `
    <div class="fc-split">
      <div>
        <p class="dlg-section">Font Collections</p>
        <ul id="fc-collections"></ul>
        <div class="layer-actions">
          <button type="button" id="fc-new" title="Create new collection">New</button>
          <button type="button" id="fc-edit" title="Edit selected collection">Edit</button>
          <button type="button" id="fc-del" title="Delete selected item">Delete</button>
        </div>
      </div>
      <div>
        <input type="search" id="fc-search" title="Search fonts present in the font list" placeholder="Search fonts">
        <button type="button" id="fc-reset" title="Reset the font list">Reset</button>
        <ul id="fc-fonts"></ul>
      </div>
    </div>
  `);

  D.ready(() => {
    function load() {
      try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
    }
    function save(data) { localStorage.setItem(KEY, JSON.stringify(data)); }
    let selected = "";

    function fonts() {
      const set = new Set(["sans-serif", "serif", "monospace"]);
      if (document.fonts && document.fonts.forEach) {
        document.fonts.forEach((f) => set.add(f.family.replace(/["']/g, "")));
      }
      return Array.from(set).sort();
    }

    function render() {
      const data = load();
      const list = document.getElementById("fc-collections");
      list.replaceChildren();
      Object.keys(data).forEach((name) => {
        const li = document.createElement("li");
        li.textContent = name + " (" + data[name].length + ")";
        li.classList.toggle("current", name === selected);
        li.onclick = () => { selected = name; render(); };
        list.appendChild(li);
      });
      const q = (document.getElementById("fc-search").value || "").toLowerCase();
      const fontList = document.getElementById("fc-fonts");
      fontList.replaceChildren();
      const shown = selected && data[selected] ? data[selected] : fonts();
      shown.filter((f) => !q || f.toLowerCase().includes(q)).forEach((f) => {
        const li = document.createElement("li");
        li.textContent = f;
        li.onclick = async () => {
          if (!selected) return;
          const next = load();
          if (!next[selected].includes(f)) next[selected].push(f);
          save(next);
          render();
        };
        fontList.appendChild(li);
      });
    }

    document.getElementById("fc-new").onclick = () => {
      const name = prompt("Collection name", "Collection");
      if (!name) return;
      const data = load();
      data[name] = data[name] || [];
      save(data);
      selected = name;
      render();
    };
    document.getElementById("fc-edit").onclick = () => {
      if (!selected) return;
      const name = prompt("Collection name", selected);
      if (!name || name === selected) return;
      const data = load();
      data[name] = data[selected];
      delete data[selected];
      save(data);
      selected = name;
      render();
    };
    document.getElementById("fc-del").onclick = () => {
      if (!selected) return;
      const data = load();
      delete data[selected];
      save(data);
      selected = "";
      render();
    };
    document.getElementById("fc-search").oninput = render;
    document.getElementById("fc-reset").onclick = () => {
      document.getElementById("fc-search").value = "";
      render();
    };
    render();
  });
})();
