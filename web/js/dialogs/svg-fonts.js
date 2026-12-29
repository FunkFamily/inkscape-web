/* SVG Font Editor. Follows Inkscape src/ui/dialog/svg-fonts-dialog.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("svgfonts", `
    <div class="dlg-tabs">
      <button type="button" data-sf="global" class="active">Global settings</button>
      <button type="button" data-sf="glyphs">Glyphs</button>
      <button type="button" data-sf="kern">Kerning</button>
    </div>
    <label>Fonts <select id="sf-fonts"></select></label>
    <div data-sf-pane="global">
      <p class="dlg-section">Font Attributes</p>
      <label>Horizontal advance X: <input type="number" id="sf-adv" value="1024" title="Default glyph width for horizontal text"></label>
      <label>Horizontal origin X: <input type="number" id="sf-ox" value="0"></label>
      <label>Horizontal origin Y: <input type="number" id="sf-oy" value="0"></label>
      <p class="dlg-section">Font face attributes</p>
      <label>Family name: <input type="text" id="sf-family" value="SVGFont"></label>
      <label>ascender <input type="number" id="sf-asc" value="800"></label>
      <label>caps <input type="number" id="sf-caps" value="700"></label>
      <label>x-height <input type="number" id="sf-xh" value="500"></label>
      <label>baseline <input type="number" id="sf-base" value="0"></label>
      <label>descender <input type="number" id="sf-desc" value="-200"></label>
      <button type="button" id="sf-setup">Set up canvas</button>
    </div>
    <div data-sf-pane="glyphs" hidden>
      <div class="layer-actions">
        <button type="button" id="sf-add-glyph" title="Add new glyph">Add glyph</button>
        <button type="button" id="sf-del-glyph" title="Delete current glyph">Delete glyph</button>
        <button type="button" id="sf-sort" title="Sort glyphs in Unicode order">Sort glyphs</button>
      </div>
      <table class="sf-table" id="sf-glyph-table">
        <thead><tr><th>Glyph</th><th>Name</th><th>Characters</th><th>Unicode</th><th>Advance</th></tr></thead>
        <tbody></tbody>
      </table>
      <p>Missing glyph</p>
      <button type="button" id="sf-missing">From selection</button>
      <button type="button" id="sf-missing-reset">Reset</button>
      <p>Get curves</p>
      <button type="button" id="sf-from-path" title="Get curves from selection to replace current glyph">Get curves</button>
      <p class="hint" id="sf-glyph-hint">Select a path to define the curves of a glyph</p>
    </div>
    <div data-sf-pane="kern" hidden>
      <label>Select glyphs: <input type="text" id="sf-kern-pair" placeholder="A V"></label>
      <label>Kerning value: <input type="number" id="sf-kern-val" value="0"></label>
      <button type="button" id="sf-add-pair">Add pair</button>
      <button type="button" id="sf-del-pair">Remove pair</button>
      <ul id="sf-kern-list"></ul>
    </div>
    <label>Preview text: <input type="text" id="sf-preview" value="Sample text"></label>
    <p class="tf-preview" id="sf-preview-out">Sample text</p>
  `);

  D.ready(() => {
    const root = document.querySelector('[data-dialog="svgfonts"]');
    D.tabs(root, "sf");
    let currentFont = "";
    let currentGlyph = "";

    async function fontsDoc() {
      const svg = await D.readSvg();
      return D.parseSvg(svg);
    }

    async function refresh() {
      const doc = await fontsDoc();
      const sel = document.getElementById("sf-fonts");
      sel.replaceChildren();
      doc.querySelectorAll("font").forEach((font, i) => {
        const opt = document.createElement("option");
        opt.value = font.getAttribute("id") || ("font" + i);
        const face = font.querySelector("font-face");
        opt.textContent = (face && face.getAttribute("font-family")) || opt.value;
        sel.appendChild(opt);
      });
      if (!sel.options.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "font 0";
        sel.appendChild(opt);
      }
      currentFont = sel.value;
      const font = currentFont && doc.getElementById(currentFont);
      if (font) {
        document.getElementById("sf-adv").value = font.getAttribute("horiz-adv-x") || 1024;
        const face = font.querySelector("font-face");
        if (face) {
          document.getElementById("sf-family").value = face.getAttribute("font-family") || "SVGFont";
          document.getElementById("sf-asc").value = face.getAttribute("ascent") || 800;
          document.getElementById("sf-desc").value = face.getAttribute("descent") || -200;
        }
      }
      const body = document.querySelector("#sf-glyph-table tbody");
      body.replaceChildren();
      if (font) {
        font.querySelectorAll("glyph").forEach((g) => {
          const tr = document.createElement("tr");
          tr.innerHTML = `<td>${g.getAttribute("glyph-name") || ""}</td><td>${g.getAttribute("glyph-name") || ""}</td><td>${g.getAttribute("unicode") || ""}</td><td>${g.getAttribute("unicode") ? "U+" + g.getAttribute("unicode").charCodeAt(0).toString(16).toUpperCase() : ""}</td><td>${g.getAttribute("horiz-adv-x") || ""}</td>`;
          tr.onclick = () => { currentGlyph = g.getAttribute("unicode") || g.getAttribute("glyph-name") || ""; };
          body.appendChild(tr);
        });
      }
      const kern = document.getElementById("sf-kern-list");
      kern.replaceChildren();
      if (font) {
        font.querySelectorAll("hkern").forEach((k) => {
          const li = document.createElement("li");
          li.textContent = (k.getAttribute("u1") || "") + " " + (k.getAttribute("u2") || "") + " → " + (k.getAttribute("k") || "0");
          kern.appendChild(li);
        });
      }
      document.getElementById("sf-preview-out").textContent = document.getElementById("sf-preview").value;
    }

    async function ensureFont() {
      await D.mutateSvg((doc) => {
        let defs = doc.querySelector("defs");
        if (!defs) {
          defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
          doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
        }
        if (!defs.querySelector("font")) {
          const font = doc.createElementNS("http://www.w3.org/2000/svg", "font");
          font.setAttribute("id", "SVGFont1");
          font.setAttribute("horiz-adv-x", document.getElementById("sf-adv").value || "1024");
          const face = doc.createElementNS("http://www.w3.org/2000/svg", "font-face");
          face.setAttribute("font-family", document.getElementById("sf-family").value || "SVGFont");
          face.setAttribute("units-per-em", "1024");
          face.setAttribute("ascent", document.getElementById("sf-asc").value || "800");
          face.setAttribute("descent", document.getElementById("sf-desc").value || "-200");
          font.appendChild(face);
          const missing = doc.createElementNS("http://www.w3.org/2000/svg", "missing-glyph");
          missing.setAttribute("d", "M0,0h800v800h-800z");
          font.appendChild(missing);
          defs.appendChild(font);
        }
      });
      await refresh();
    }

    document.getElementById("sf-setup").onclick = ensureFont;
    document.getElementById("sf-fonts").onchange = () => { currentFont = document.getElementById("sf-fonts").value; refresh(); };
    ["sf-adv", "sf-family", "sf-asc", "sf-desc"].forEach((id) => {
      document.getElementById(id).addEventListener("change", async () => {
        await ensureFont();
        await D.mutateSvg((doc) => {
          const font = doc.querySelector("font");
          if (!font) return;
          font.setAttribute("horiz-adv-x", document.getElementById("sf-adv").value);
          const face = font.querySelector("font-face");
          if (face) {
            face.setAttribute("font-family", document.getElementById("sf-family").value);
            face.setAttribute("ascent", document.getElementById("sf-asc").value);
            face.setAttribute("descent", document.getElementById("sf-desc").value);
          }
        });
      });
    });

    document.getElementById("sf-add-glyph").onclick = async () => {
      await ensureFont();
      await D.mutateSvg((doc) => {
        const font = doc.querySelector("font");
        const g = doc.createElementNS("http://www.w3.org/2000/svg", "glyph");
        g.setAttribute("unicode", "A");
        g.setAttribute("glyph-name", "A");
        g.setAttribute("d", "");
        font.appendChild(g);
      });
      await refresh();
    };
    document.getElementById("sf-from-path").onclick = async () => {
      const obj = D.selectedObjects()[0];
      if (!obj || !obj.d) {
        document.getElementById("sf-glyph-hint").textContent = "The selected object does not have a path description.";
        return;
      }
      await ensureFont();
      await D.mutateSvg((doc) => {
        const font = doc.querySelector("font");
        let g = currentGlyph ? Array.from(font.querySelectorAll("glyph")).find((n) => (n.getAttribute("unicode") || n.getAttribute("glyph-name")) === currentGlyph) : font.querySelector("glyph");
        if (!g) {
          g = doc.createElementNS("http://www.w3.org/2000/svg", "glyph");
          g.setAttribute("unicode", "A");
          font.appendChild(g);
        }
        g.setAttribute("d", obj.d);
      });
      document.getElementById("sf-glyph-hint").textContent = "Curves copied from the selection.";
      await refresh();
    };
    document.getElementById("sf-missing").onclick = document.getElementById("sf-from-path").onclick;
    document.getElementById("sf-del-glyph").onclick = async () => {
      await D.mutateSvg((doc) => {
        const font = doc.querySelector("font");
        if (!font) return;
        const g = currentGlyph ? Array.from(font.querySelectorAll("glyph")).find((n) => (n.getAttribute("unicode") || "") === currentGlyph) : font.querySelector("glyph");
        if (g) g.remove();
      });
      await refresh();
    };
    document.getElementById("sf-sort").onclick = async () => {
      await D.mutateSvg((doc) => {
        const font = doc.querySelector("font");
        if (!font) return;
        const glyphs = Array.from(font.querySelectorAll("glyph"));
        glyphs.sort((a, b) => (a.getAttribute("unicode") || "").localeCompare(b.getAttribute("unicode") || ""));
        glyphs.forEach((g) => font.appendChild(g));
      });
      await refresh();
    };
    document.getElementById("sf-add-pair").onclick = async () => {
      const parts = document.getElementById("sf-kern-pair").value.trim().split(/\s+/);
      if (parts.length < 2) return;
      await ensureFont();
      await D.mutateSvg((doc) => {
        const font = doc.querySelector("font");
        const k = doc.createElementNS("http://www.w3.org/2000/svg", "hkern");
        k.setAttribute("u1", parts[0]);
        k.setAttribute("u2", parts[1]);
        k.setAttribute("k", document.getElementById("sf-kern-val").value || "0");
        font.appendChild(k);
      });
      await refresh();
    };
    document.getElementById("sf-del-pair").onclick = async () => {
      await D.mutateSvg((doc) => {
        const k = doc.querySelector("hkern");
        if (k) k.remove();
      });
      await refresh();
    };
    document.getElementById("sf-preview").oninput = () => {
      document.getElementById("sf-preview-out").textContent = document.getElementById("sf-preview").value;
    };
    window.addEventListener("ink-sync", refresh);
    refresh();
  });
})();
