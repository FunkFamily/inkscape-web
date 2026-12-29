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

  function crc32(bytes) {
    let c = ~0;
    for (let i = 0; i < bytes.length; i++) {
      c ^= bytes[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  }

  function pngChunk(type, data) {
    const name = new TextEncoder().encode(type);
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    out.set(name, 4);
    out.set(data, 8);
    const crcSrc = new Uint8Array(4 + data.length);
    crcSrc.set(name, 0);
    crcSrc.set(data, 4);
    view.setUint32(8 + data.length, crc32(crcSrc));
    return out;
  }

  async function encodePng(width, height, rgba) {
    const raw = new Uint8Array((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
      const row = y * (width * 4 + 1);
      raw[row] = 0;
      raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), row + 1);
    }
    const compressed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    const ihdr = new Uint8Array(13);
    const view = new DataView(ihdr.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    ihdr[8] = 8;
    ihdr[9] = 6;
    const signature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const parts = [signature, pngChunk("IHDR", ihdr), pngChunk("IDAT", compressed), pngChunk("IEND", new Uint8Array())];
    let size = 0;
    for (const part of parts) size += part.length;
    const out = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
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
      if (!bg && request.mimeType !== "image/jpeg") {
        const pixels = image.data;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] === 0) {
            pixels[i] = 255;
            pixels[i + 1] = 255;
            pixels[i + 2] = 255;
          }
        }
        ctx.putImageData(image, 0, 0);
      }
      const mime = request.mimeType || "image/png";
      const quality = request.quality == null ? undefined : Math.max(0, Math.min(1, Number(request.quality) > 1 ? Number(request.quality) / 100 : Number(request.quality)));
      let bytes;
      if (mime === "image/png") {
        bytes = await encodePng(width, height, image.data);
      } else {
        const outBlob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
        if (!outBlob && (mime === "image/jpeg" || mime === "image/webp")) {
          throw new Error("This browser could not write " + mime + ".");
        }
        bytes = outBlob ? new Uint8Array(await outBlob.arrayBuffer()) : new Uint8Array();
      }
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
      const exportOptions = Object.assign({}, options || {});
      if (!exportOptions.docName && global.InkEditor && InkEditor.documentName) exportOptions.docName = InkEditor.documentName();
      return formats.exportDocument({
        format,
        options: exportOptions,
        svg: current.svg,
        state: current.state,
        rasterize,
        rasterRenderer: "browser-canvas",
      });
    },
  };
})(window);
