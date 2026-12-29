/* Icon Preview dialog. Follows Inkscape src/ui/dialog/icon-preview.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const SIZES = [16, 22, 24, 32, 48, 64, 128];
  D.register("iconpreview", `
    <div class="icon-preview-wrap">
      <fieldset>
        <legend>Magnified:</legend>
        <canvas id="icon-mag" width="128" height="128"></canvas>
        <p id="icon-mag-label">128 x 128</p>
        <label class="check"><input type="checkbox" id="icon-sel" checked title="Selection only or whole document"> Selection</label>
      </fieldset>
      <fieldset>
        <legend>Actual Size:</legend>
        <div id="icon-sizes" class="icon-sizes"></div>
      </fieldset>
    </div>
  `);

  D.ready(() => {
    let hot = 128;

    async function svgForPreview() {
      const svg = await D.readSvg();
      if (!document.getElementById("icon-sel").checked) return svg;
      const ids = D.selectedIds();
      if (!ids.length) return svg;
      const doc = D.parseSvg(svg);
      const keep = new Set(ids);
      doc.querySelectorAll("[id]").forEach((node) => {
        if (node.closest("defs") || node.localName === "svg") return;
        if (node.getAttribute("inkscape:groupmode") === "layer") return;
        if (!keep.has(node.getAttribute("id")) && !node.querySelector(ids.map((id) => "#" + CSS.escape(id)).join(","))) {
          if (!keep.has(node.getAttribute("id"))) node.setAttribute("display", "none");
        }
      });
      return D.serializeSvg(doc);
    }

    async function paint() {
      const svg = await svgForPreview();
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      img.onload = () => {
        const mag = document.getElementById("icon-mag");
        const ctx = mag.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 128, 128);
        ctx.drawImage(img, 0, 0, 128, 128);
        document.getElementById("icon-mag-label").textContent = hot + " x " + hot;
        const box = document.getElementById("icon-sizes");
        box.replaceChildren();
        SIZES.forEach((size) => {
          const c = document.createElement("canvas");
          c.width = size;
          c.height = size;
          c.title = size + " x " + size;
          c.className = "icon-actual" + (hot === size ? " current" : "");
          const cctx = c.getContext("2d");
          cctx.fillStyle = "#fff";
          cctx.fillRect(0, 0, size, size);
          cctx.drawImage(img, 0, 0, size, size);
          c.onclick = () => { hot = size; paint(); };
          box.appendChild(c);
        });
        URL.revokeObjectURL(url);
      };
      img.src = url;
    }

    document.getElementById("icon-sel").onchange = paint;
    window.addEventListener("ink-sync", paint);
    paint();
  });
})();
