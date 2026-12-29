/* SPDX-License-Identifier: GPL-3.0-or-later
 * Browser rasterizer for Inkscape Web export. All export work stays in this page.
 */
(function (global) {
  "use strict";

  function parseBackground(color, opacity) {
    if (!color) return null;
    const a = opacity == null || opacity === "" ? 1 : Number(opacity);
    return { color: String(color), opacity: Number.isFinite(a) ? a : 1 };
  }

  async function rasterize(request) {
    const svg = String(request.svg || "");
    const width = Math.max(1, Math.round(request.width || 1));
    const height = Math.max(1, Math.round(request.height || 1));
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error("Could not draw the SVG for export."));
        img.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      const bg = parseBackground(request.background, request.backgroundOpacity);
      if (bg) {
        ctx.save();
        ctx.globalAlpha = bg.opacity;
        ctx.fillStyle = bg.color;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      } else if (request.mimeType === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);
      const image = ctx.getImageData(0, 0, width, height);
      const mime = request.mimeType || "image/png";
      const quality = request.quality == null ? undefined : Math.max(0, Math.min(1, Number(request.quality) > 1 ? Number(request.quality) / 100 : Number(request.quality)));
      const outBlob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
      if (!outBlob && (mime === "image/png" || mime === "image/jpeg" || mime === "image/webp")) {
        throw new Error("This browser could not write " + mime + ".");
      }
      const bytes = outBlob ? new Uint8Array(await outBlob.arrayBuffer()) : new Uint8Array();
      return {
        bytes,
        mimeType: mime,
        width,
        height,
        rgba: image.data,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function readEngine(engine) {
    const svg = await Promise.resolve(typeof engine.saveSvg === "function" ? engine.saveSvg() : "");
    let state = null;
    if (typeof engine.refreshState === "function") state = await engine.refreshState();
    else if (typeof engine.state === "function") state = await Promise.resolve(engine.state());
    return { svg, state };
  }

  global.InkExportBrowser = {
    rasterize,
    async exportCurrent(engine, format, options) {
      const formats = global.InkExportFormats;
      if (!formats) throw new Error("Export formats failed to load.");
      const current = await readEngine(engine);
      return formats.exportDocument({
        format,
        options: options || {},
        svg: current.svg,
        state: current.state,
        rasterize,
        rasterRenderer: "browser-canvas",
      });
    },
  };
})(window);
