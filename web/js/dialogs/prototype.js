/* Prototype dialog. Follows Inkscape src/ui/dialog/prototype.cpp (debug-only).
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("prototype", `
    <button type="button" id="proto-btn" class="proto-btn">
      <span id="proto-label">Document's SVG id: svg</span>
    </button>
  `);

  D.ready(() => {
    async function refresh(extra) {
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const rootId = doc.documentElement.getAttribute("id") || "null";
      let label = "Document's SVG id: " + rootId;
      if (extra) label += extra;
      document.getElementById("proto-label").textContent = label;
    }
    window.addEventListener("ink-sync", () => {
      const ids = D.selectedIds();
      const extra = ids.length ? "\nSelection changed to " + (ids.length === 1 ? ids[0] : "unknown") : "";
      refresh(extra);
    });
    document.getElementById("proto-btn").onclick = () => {
      document.getElementById("proto-label").textContent += "\nDialog is part of: Inkscape Web";
    };
    refresh();
  });
})();
