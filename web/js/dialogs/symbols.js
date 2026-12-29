/* Symbols dialog. Follows Inkscape share/ui/dialog-symbols.glade and symbols.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const SETS = [
    { id: "current", name: "Current document", url: "" },
    { id: "aiga", name: "Aiga Symbol Signs", url: "share/symbols/AigaSymbols.svg" },
    { id: "balloon", name: "Balloon Symbols", url: "share/symbols/BalloonSymbols.svg" },
    { id: "flow", name: "Flow symbols", url: "share/symbols/FlowSymbols.svg" },
    { id: "logic", name: "Logic Symbols", url: "share/symbols/LogicSymbols.svg" },
    { id: "map", name: "Map Symbols (NPS)", url: "share/symbols/MapSymbolsNPS.svg" },
  ];
  D.register("symbols", `
    <label>Symbol set
      <input type="search" id="sym-set-search" title="Search for symbol set" placeholder="Search for symbol set">
      <select id="sym-set" title="name of the current symbol set"></select>
    </label>
    <input type="search" id="sym-search" title="Search for symbol" placeholder="Search for symbol">
    <div class="layer-actions">
      <button type="button" id="sym-copy" title="Copy selected symbol onto clipboard">Copy</button>
      <button type="button" id="sym-add" title="Convert selected object(s) to symbol">Add symbol</button>
      <button type="button" id="sym-unlink" title="Convert selected symbol to object, and all symbols of this type to clones of this object">Unlink</button>
      <button type="button" id="sym-settings" title="Symbols display settings">Settings</button>
    </div>
    <div id="sym-settings-box" hidden>
      <label>Tile size <input type="range" id="sym-tile" min="16" max="50" value="32"></label>
      <label class="check"><input type="checkbox" id="sym-names"> Show names</label>
      <label class="check"><input type="checkbox" id="sym-fit"> Zoom to fit</label>
      <label>Zoom <input type="range" id="sym-zoom" min="-20" max="20" value="0"></label>
    </div>
    <div id="sym-grid" class="sym-grid"></div>
    <p class="hint" id="sym-status">Symbols: none</p>
  `);

  D.ready(() => {
    let setId = "current";
    let cache = {};
    let selected = null;

    function fillSets() {
      const q = (document.getElementById("sym-set-search").value || "").toLowerCase();
      const sel = document.getElementById("sym-set");
      sel.replaceChildren();
      SETS.filter((s) => !q || s.name.toLowerCase().includes(q)).forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.name;
        sel.appendChild(opt);
      });
      sel.value = setId;
    }

    async function symbolsFor(id) {
      if (id === "current") {
        const svg = await D.readSvg();
        const doc = D.parseSvg(svg);
        return Array.from(doc.querySelectorAll("symbol")).map((s) => ({
          id: s.getAttribute("id"),
          title: (s.querySelector("title") && s.querySelector("title").textContent) || s.getAttribute("id"),
          xml: s.outerHTML,
        }));
      }
      if (cache[id]) return cache[id];
      const meta = SETS.find((s) => s.id === id);
      const text = await D.loadText(meta.url);
      const doc = D.parseSvg(text);
      cache[id] = Array.from(doc.querySelectorAll("symbol")).map((s) => ({
        id: s.getAttribute("id"),
        title: (s.querySelector("title") && s.querySelector("title").textContent) || s.getAttribute("inkscape:label") || s.getAttribute("id"),
        xml: s.outerHTML,
      }));
      return cache[id];
    }

    async function render() {
      const q = (document.getElementById("sym-search").value || "").toLowerCase();
      const tile = Number(document.getElementById("sym-tile").value) || 32;
      const names = document.getElementById("sym-names").checked;
      const list = await symbolsFor(setId);
      const grid = document.getElementById("sym-grid");
      grid.replaceChildren();
      const shown = list.filter((s) => !q || (s.title || "").toLowerCase().includes(q) || (s.id || "").toLowerCase().includes(q));
      shown.forEach((sym) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "sym-tile" + (selected === sym ? " current" : "");
        b.style.width = tile + "px";
        b.style.height = tile + "px";
        b.title = sym.title;
        b.innerHTML = '<svg viewBox="0 0 100 100">' + (sym.xml || "") + "</svg>" + (names ? "<span>" + sym.title + "</span>" : "");
        b.onclick = () => { selected = sym; render(); };
        b.ondblclick = () => stamp(sym);
        grid.appendChild(b);
      });
      document.getElementById("sym-status").textContent = shown.length
        ? "Symbols: " + shown.length + " / " + list.length
        : (list.length ? "No symbols found." : "No symbols in current document. Choose a different symbol set or add a new symbol.");
    }

    async function stamp(sym) {
      if (!sym) return;
      await D.mutateSvg((doc) => {
        let defs = doc.querySelector("defs");
        if (!defs) {
          defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
          doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
        }
        if (!defs.querySelector("#" + CSS.escape(sym.id))) {
          const wrap = D.parseSvg('<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">' + sym.xml + "</svg>");
          defs.appendChild(doc.importNode(wrap.documentElement.firstElementChild, true));
        }
        const use = doc.createElementNS("http://www.w3.org/2000/svg", "use");
        use.setAttribute("id", "use" + Date.now());
        use.setAttribute("href", "#" + sym.id);
        use.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", "#" + sym.id);
        use.setAttribute("x", "40");
        use.setAttribute("y", "40");
        use.setAttribute("width", "64");
        use.setAttribute("height", "64");
        const layer = doc.querySelector("[inkscape\\:groupmode='layer']") || doc.documentElement;
        layer.appendChild(use);
      });
    }

    document.getElementById("sym-set").onchange = (e) => { setId = e.target.value; selected = null; render(); };
    document.getElementById("sym-set-search").oninput = fillSets;
    document.getElementById("sym-search").oninput = render;
    document.getElementById("sym-tile").oninput = render;
    document.getElementById("sym-names").onchange = render;
    document.getElementById("sym-settings").onclick = () => {
      const box = document.getElementById("sym-settings-box");
      box.hidden = !box.hidden;
    };
    document.getElementById("sym-add").onclick = async () => {
      const ids = D.selectedIds();
      if (!ids.length) return;
      await D.mutateSvg((doc) => {
        let defs = doc.querySelector("defs");
        if (!defs) {
          defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
          doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
        }
        ids.forEach((id) => {
          const node = doc.getElementById(id);
          if (!node) return;
          const symbol = doc.createElementNS("http://www.w3.org/2000/svg", "symbol");
          const sid = "symbol-" + id;
          symbol.setAttribute("id", sid);
          const title = doc.createElementNS("http://www.w3.org/2000/svg", "title");
          title.textContent = node.getAttribute("inkscape:label") || id;
          symbol.appendChild(title);
          symbol.appendChild(node.cloneNode(true));
          defs.appendChild(symbol);
        });
      });
      setId = "current";
      fillSets();
      render();
    };
    document.getElementById("sym-copy").onclick = async () => {
      if (!selected) return;
      try { await navigator.clipboard.writeText(selected.xml); } catch (e) { /* clipboard may be blocked */ }
    };
    document.getElementById("sym-unlink").onclick = async () => {
      await InkEngine.run("clone-unlink");
    };

    fillSets();
    window.addEventListener("ink-sync", () => { if (setId === "current") render(); });
    render();
  });
})();
