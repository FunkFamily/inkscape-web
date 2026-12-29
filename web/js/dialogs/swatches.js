/* Swatches dialog. Click sets fill, Shift-click or right-click sets stroke,
 * matching Inkscape src/ui/dialog/color-item.cpp and swatches.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const PALETTE_FILES = [
    ["Inkscape default", "inkscape.gpl"],
    ["Android icon palette", "Android-icon-palette.gpl"],
    ["Blues", "Blues.gpl"],
    ["Bootstrap 5", "Bootstrap5.gpl"],
    ["Echo", "echo-palette.gpl"],
    ["GNOME HIG", "GNOME_HIG.gpl"],
    ["Gold", "Gold.gpl"],
    ["Gray", "Gray.gpl"],
    ["Greens", "Greens.gpl"],
    ["Hilite", "Hilite.gpl"],
    ["Khaki", "Khaki.gpl"],
    ["LaTeX Beamer", "LaTeX-Beamer.gpl"],
    ["MATLAB Jet", "MATLAB-Jet-72.gpl"],
    ["Munsell", "MunsellChart.gpl"],
    ["Reds", "Reds.gpl"],
    ["Royal", "Royal.gpl"],
    ["SVG", "svg.gpl"],
    ["Tango", "Tango-Palette.gpl"],
    ["Topographic", "Topographic.gpl"],
    ["Ubuntu", "Ubuntu.gpl"],
    ["Web hex", "webhex.gpl"],
    ["Web safe", "websafe22.gpl"],
    ["Windows XP", "windowsXP.gpl"],
  ];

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
    <p class="hint">Click to set fill, Shift+click to set stroke</p>
  `);

  D.ready(() => {
    const palettes = { "Document swatches": [] };
    let current = "Inkscape default";
    let selected = null;

    async function applyColor(hex, stroke) {
      if (!D.selectedIds().length) return;
      if (stroke) await InkEngine.call("setStroke", hex);
      else await InkEngine.call("setFill", hex);
      await D.editor().syncFromEngine();
    }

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
        b.title = "Color: " + (sw.name || sw.hex) + "; Click to set fill, Shift+click to set stroke";
        b.dataset.color = sw.hex;
        if (names) b.textContent = sw.name || sw.hex;
        b.addEventListener("click", async (evt) => {
          selected = sw;
          await applyColor(sw.hex, evt.shiftKey);
          render();
        });
        b.addEventListener("contextmenu", async (evt) => {
          evt.preventDefault();
          selected = sw;
          await applyColor(sw.hex, true);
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
      doc.querySelectorAll("solidColor").forEach((node) => {
        const hex = node.getAttribute("solid-color") || "#000000";
        colors.push({ hex, name: node.getAttribute("inkscape:label") || node.getAttribute("id") || hex });
      });
      palettes["Document swatches"] = colors;
    }

    Promise.all(PALETTE_FILES.map(async ([name, file]) => {
      try {
        palettes[name] = D.parseGpl(await D.loadText("share/palettes/" + file));
      } catch (err) {
        palettes[name] = [];
      }
    })).then(() => {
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
      palettes[file.name] = D.parseGpl(await file.text());
      current = file.name;
      fillSelect();
      render();
    };

    document.getElementById("swatch-new").onclick = async () => {
      const objs = D.selectedObjects();
      const hex = (objs[0] && objs[0].fill && objs[0].fill !== "none") ? objs[0].fill : "#000000";
      await D.mutateSvg((doc) => {
        let defs = doc.querySelector("defs");
        if (!defs) {
          defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
          doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
        }
        const sw = doc.createElementNS("http://www.w3.org/2000/svg", "solidColor");
        sw.setAttribute("id", "swatch" + Date.now());
        sw.setAttribute("solid-color", hex);
        sw.setAttribute("inkscape:label", hex);
        sw.setAttribute("inkscape:swatch", "solid");
        defs.appendChild(sw);
      });
      await loadDocumentSwatches();
      current = "Document swatches";
      fillSelect();
      render();
    };

    document.getElementById("swatch-del").onclick = async () => {
      if (!selected || current !== "Document swatches") return;
      const hex = selected.hex;
      await D.mutateSvg((doc) => {
        doc.querySelectorAll("solidColor").forEach((node) => {
          if ((node.getAttribute("solid-color") || "") === hex) node.remove();
        });
      });
      selected = null;
      await loadDocumentSwatches();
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
