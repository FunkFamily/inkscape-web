/* Text and Font dialog. Follows Inkscape share/ui/dialog-text-edit.glade.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const SAMPLE = "AaBbCcIiPpQq12369$€¢?.;/()";
  D.register("textfont", `
    <div class="dlg-tabs">
      <button type="button" data-tf="font" class="active">Font</button>
      <button type="button" data-tf="feat">Features</button>
      <button type="button" data-tf="text">Text</button>
    </div>
    <div data-tf-pane="font">
      <div class="tf-search">
        <input type="search" id="tf-search" placeholder="Search fonts" title="Search fonts">
        <button type="button" id="tf-collections" title="Font Collections">Collections</button>
      </div>
      <p class="hint" id="tf-count">0 fonts</p>
      <select id="tf-family" size="8"></select>
      <p class="tf-preview" id="tf-preview">${SAMPLE}</p>
      <label>Font size <input type="number" id="tf-size" min="1" value="24"></label>
      <label>Style
        <select id="tf-style">
          <option value="normal">Normal</option>
          <option value="italic">Italic</option>
          <option value="bold">Bold</option>
          <option value="bold italic">Bold Italic</option>
        </select>
      </label>
    </div>
    <div data-tf-pane="feat" hidden>
      <p class="tf-preview" id="tf-preview2">${SAMPLE}</p>
      <label class="check"><input type="checkbox" id="tf-liga" checked> liga (standard ligatures)</label>
      <label class="check"><input type="checkbox" id="tf-kern" checked> kern (kerning)</label>
      <label class="check"><input type="checkbox" id="tf-smcp"> smcp (small capitals)</label>
      <label class="check"><input type="checkbox" id="tf-onum"> onum (oldstyle figures)</label>
    </div>
    <div data-tf-pane="text" hidden>
      <textarea id="tf-text" rows="8"></textarea>
    </div>
    <div class="layer-actions">
      <button type="button" id="tf-default">Set as default</button>
      <button type="button" id="tf-apply">Apply</button>
    </div>
  `);

  D.ready(() => {
    const root = document.querySelector('[data-dialog="textfont"]');
    D.tabs(root, "tf");
    const families = [];

    function availableFonts() {
      const set = new Set(["sans-serif", "serif", "monospace", "cursive", "fantasy"]);
      if (document.fonts && document.fonts.forEach) {
        document.fonts.forEach((f) => set.add(f.family.replace(/["']/g, "")));
      }
      ["Inter", "Noto Sans", "Noto Serif", "DejaVu Sans", "Liberation Sans"].forEach((f) => set.add(f));
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    function renderFonts() {
      const q = (document.getElementById("tf-search").value || "").toLowerCase();
      const sel = document.getElementById("tf-family");
      const current = sel.value;
      sel.replaceChildren();
      families.splice(0, families.length, ...availableFonts());
      families.filter((f) => !q || f.toLowerCase().includes(q)).forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f;
        opt.textContent = f;
        opt.style.fontFamily = f;
        sel.appendChild(opt);
      });
      if (current) sel.value = current;
      document.getElementById("tf-count").textContent = sel.options.length + " fonts";
      document.getElementById("tf-preview").style.fontFamily = sel.value || "sans-serif";
    }

    function fillFromSelection() {
      const obj = D.selectedObjects().find((o) => o.type === "text") || D.selectedObjects()[0];
      if (!obj) return;
      if (obj.fontFamily) document.getElementById("tf-family").value = obj.fontFamily;
      if (obj.fontSize) document.getElementById("tf-size").value = obj.fontSize;
      if (obj.type === "text") document.getElementById("tf-text").value = obj.text || "";
      document.getElementById("tf-preview").style.fontFamily = document.getElementById("tf-family").value;
    }

    async function apply() {
      const family = document.getElementById("tf-family").value || "sans-serif";
      const size = Number(document.getElementById("tf-size").value) || 24;
      const text = document.getElementById("tf-text").value;
      const style = document.getElementById("tf-style").value;
      await InkEngine.run("setFont", family, text, size);
      if (style.includes("italic")) await InkEngine.run("setAttr", "font-style", "italic");
      else await InkEngine.run("setAttr", "font-style", "normal");
      if (style.includes("bold")) await InkEngine.run("setAttr", "font-weight", "bold");
      else await InkEngine.run("setAttr", "font-weight", "normal");
      const feats = [];
      if (!document.getElementById("tf-liga").checked) feats.push("'liga' 0");
      if (!document.getElementById("tf-kern").checked) feats.push("'kern' 0");
      if (document.getElementById("tf-smcp").checked) feats.push("'smcp' 1");
      if (document.getElementById("tf-onum").checked) feats.push("'onum' 1");
      if (feats.length) await InkEngine.run("setAttr", "font-feature-settings", feats.join(", "));
      await D.editor().syncFromEngine();
    }

    document.getElementById("tf-search").oninput = renderFonts;
    document.getElementById("tf-family").onchange = () => {
      document.getElementById("tf-preview").style.fontFamily = document.getElementById("tf-family").value;
    };
    document.getElementById("tf-apply").onclick = apply;
    document.getElementById("tf-default").onclick = async () => {
      localStorage.setItem("inkscape-web-text-default", JSON.stringify({
        family: document.getElementById("tf-family").value,
        size: document.getElementById("tf-size").value,
        style: document.getElementById("tf-style").value,
      }));
      await apply();
    };
    document.getElementById("tf-collections").onclick = () => {
      const btn = document.querySelector('.dialog-strip [data-dialog="fontcollections"]');
      if (btn) btn.click();
    };

    renderFonts();
    window.addEventListener("ink-sync", fillFromSelection);
    fillFromSelection();
  });
})();
