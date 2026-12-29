/* Legacy Text and Font dialog. Same work as Text and Font, matching Inkscape's legacy dialog.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("legacytext", `
    <label>Font family <input type="text" id="legacy-family" value="sans-serif"></label>
    <label>Font size <input type="number" id="legacy-size" value="24" min="1"></label>
    <label>Style
      <select id="legacy-style">
        <option>Normal</option>
        <option>Italic</option>
        <option>Bold</option>
        <option>Bold Italic</option>
      </select>
    </label>
    <label>Layout
      <select id="legacy-align">
        <option value="start">Left</option>
        <option value="middle">Centre</option>
        <option value="end">Right</option>
      </select>
    </label>
    <label>Line spacing <input type="number" id="legacy-line" value="1.25" step="0.05"></label>
    <label>Text <textarea id="legacy-text" rows="6"></textarea></label>
    <button type="button" id="legacy-apply">Apply</button>
  `);

  D.ready(() => {
    function fill() {
      const obj = D.selectedObjects().find((o) => o.type === "text");
      if (!obj) return;
      document.getElementById("legacy-family").value = obj.fontFamily || "sans-serif";
      document.getElementById("legacy-size").value = obj.fontSize || 24;
      document.getElementById("legacy-text").value = obj.text || "";
    }
    document.getElementById("legacy-apply").onclick = async () => {
      const texts = D.selectedObjects().filter((o) => o.type === "text");
      if (!texts.length) return;
      const family = document.getElementById("legacy-family").value;
      const size = Number(document.getElementById("legacy-size").value) || 24;
      const text = document.getElementById("legacy-text").value;
      const style = document.getElementById("legacy-style").value;
      const align = document.getElementById("legacy-align").value;
      const line = document.getElementById("legacy-line").value;
      await D.mutateSvg((doc) => {
        texts.forEach((obj, i) => {
          const node = doc.getElementById(obj.id);
          if (!node) return;
          node.setAttribute("font-family", family);
          node.setAttribute("font-size", String(size));
          node.setAttribute("font-style", style.includes("Italic") ? "italic" : "normal");
          node.setAttribute("font-weight", style.includes("Bold") ? "bold" : "normal");
          node.setAttribute("text-anchor", align);
          node.setAttribute("line-height", line);
          if (texts.length === 1) node.textContent = text;
        });
      });
    };
    window.addEventListener("ink-sync", fill);
    fill();
  });
})();
