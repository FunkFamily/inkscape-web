/* Swatches dialog. Follows Inkscape share/ui/dialog-swatches.glade and swatches.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("swatches", `
    <div class="swatch-head">
      <label class="swatch-fill-label" id="swatch-fill-label" hidden>Swatch fill</label>
      <select id="swatch-palette" title="Palette"></select>
      <input type="search" id="swatch-search" placeholder="Search" title="Search colors by their name">
    </div>
    <div class="swatch-grid" id="swatch-grid"></div>
    <div class="layer-actions swatch-foot">
      <label class="file-btn" title="Load palette of colors or swatches">Open <input type="file" id="swatch-open" accept=".gpl,.ase,.acb,text/plain" hidden></label>
      <button type="button" id="swatch-new" title="New swatch">New swatch</button>
      <button type="button" id="swatch-del" title="Delete swatch">Delete swatch</button>
      <button type="button" id="swatch-import" title="Import swatches">Import swatches</button>
      <label class="check"><input type="checkbox" id="swatch-names"> Show colors with names</label>
      <label class="check"><input type="checkbox" id="swatch-grid-mode" checked> Show colors in a grid</label>
    </div>
    <p class="hint">Click a swatch to set fill. Shift-click sets stroke.</p>
  `);

  D.ready(() => {
    const palettes = { "Inkscape default": [] };
    let current = "Inkscape default";
    let selected = null;

    function render() {
      const q = (document.getElementById("swatch-search").value || "").toLowerCase();
      const names = document.getElementById("swatch-names").checked;
      const grid = document.getElementById("swatch-grid");
      grid.classList.toggle("named", names);
      grid.classList.toggle("list", !document.getElementById("swatch-grid-mode").checked);
      grid.replaceChildren();
      (palettes[current] || []).forEach((sw) => {
        if (q && !(sw.name || "").toLowerCase().includes(q) && !(sw.hex || "").toLowerCase().includes(q)) return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "swatch" + (selected === sw ? " selected" : "");
        b.style.background = sw.hex;
        b.title = sw.name || sw.hex;
        if (names) b.textContent = sw.name || sw.hex;
        b.addEventListener("click", async (evt) => {
          selected = sw;
          if (evt.shiftKey) await InkEngine.call("setStroke", sw.hex);
          else await InkEngine.call("setFill", sw.hex);
          await D.editor().syncFromEngine();
          render();
        });
        grid.appendChild(b);
      });
    }

    function fillSelect() {
      const sel = document.getElementById("swatch-palette");
      sel.replaceChildren();
      Object.keys(palettes).forEach((name) => {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        sel.appendChild(opt);
      });
      sel.value = current;
    }

    async function loadDocumentSwatches() {
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const colors = [];
      doc.querySelectorAll("solidColor, inkscape\\\\:swatch, [inkscape\\:swatch]").forEach((node) => {
        const hex = node.getAttribute("solid-color") || node.getAttribute("inkscape:swatch") || "#000000";
        colors.push({ hex, name: node.getAttribute("inkscape:label") || node.getAttribute("id") || hex });
      });
      palettes["Document swatches"] = colors;
    }

    D.loadText("share/palettes/inkscape.gpl").then((text) => {
      palettes["Inkscape default"] = D.parseGpl(text);
      fillSelect();
      render();
    }).catch(() => {
      palettes["Inkscape default"] = [
        { hex: "#000000", name: "Black" },
        { hex: "#ffffff", name: "White" },
        { hex: "#ff0000", name: "Red" },
      ];
      fillSelect();
      render();
    });

    document.getElementById("swatch-palette").onchange = (e) => {
      current = e.target.value;
      render();
    };
    document.getElementById("swatch-search").oninput = render;
    document.getElementById("swatch-names").onchange = render;
    document.getElementById("swatch-grid-mode").onchange = render;

    document.getElementById("swatch-open").onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      palettes[file.name] = D.parseGpl(text);
      current = file.name;
      fillSelect();
      render();
    };

    document.getElementById("swatch-new").onclick = async () => {
      const objs = D.selectedObjects();
      const hex = (objs[0] && objs[0].fill) || "#000000";
      if (!palettes["Document swatches"]) palettes["Document swatches"] = [];
      palettes["Document swatches"].push({ hex, name: hex });
      current = "Document swatches";
      await D.mutateSvg((doc) => {
        let defs = doc.querySelector("defs");
        if (!defs) {
          defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
          doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
        }
        const sw = doc.createElementNS("http://www.w3.org/2000/svg", "solidColor");
        sw.setAttribute("id", "swatch" + Date.now());
        sw.setAttribute("solid-color", hex);
        sw.setAttribute("inkscape:swatch", "solid");
        defs.appendChild(sw);
      });
      fillSelect();
      render();
    };

    document.getElementById("swatch-del").onclick = () => {
      if (!selected) return;
      palettes[current] = (palettes[current] || []).filter((s) => s !== selected);
      selected = null;
      render();
    };

    document.getElementById("swatch-import").onclick = async () => {
      await loadDocumentSwatches();
      current = "Document swatches";
      fillSelect();
      render();
    };

    window.addEventListener("ink-sync", () => { loadDocumentSwatches().then(fillSelect); });
  });
})();
