/* SPDX-License-Identifier: GPL-3.0-or-later
 * Draw filtered objects with the browser SVG filter renderer, then cache the bitmap.
 */
(function (global) {
  const cache = new Map();
  let pending = 0;

  function keyFor(obj, defs) {
    return [obj.id, obj.filter || "", obj.d || "", obj.text || "", obj.fill || "", obj.stroke || "", obj.strokeWidth || "", defs || ""].join("|");
  }

  function objectSvg(obj) {
    const fill = obj.fill || "none";
    const stroke = obj.stroke || "none";
    const sw = obj.strokeWidth || 1;
    const opacity = obj.opacity == null ? 1 : obj.opacity;
    const filter = obj.filter ? ' filter="' + obj.filter.replace(/"/g, "") + '"' : "";
    if (obj.type === "text") {
      return '<text x="' + obj.x + '" y="' + obj.y + '" font-size="' + (obj.fontSize || 24) +
        '" font-family="' + String(obj.fontFamily || "sans-serif").replace(/"/g, "") +
        '" fill="' + fill + '" opacity="' + opacity + '"' + filter + ">" +
        String(obj.text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</text>";
    }
    return '<path d="' + String(obj.d || "").replace(/"/g, "") + '" fill="' + fill +
      '" stroke="' + stroke + '" stroke-width="' + sw + '" opacity="' + opacity + '"' + filter + "/>";
  }

  function request(scene, item, onReady) {
    const obj = item.obj;
    if (!obj || !obj.filter) return null;
    const key = keyFor(obj, scene.defs);
    const hit = cache.get(obj.id);
    if (hit && hit.key === key && hit.canvas) return hit;
    if (hit && hit.loading === key) return hit.canvas ? hit : null;
    const pad = 32;
    let x = 0, y = 0, w = 1, h = 1;
    if (obj.type === "text") {
      const tw = Math.max(8, (obj.text || "").length * (obj.fontSize || 24) * 0.6);
      const th = obj.fontSize || 24;
      x = obj.x - pad;
      y = obj.y - th - pad;
      w = tw + pad * 2;
      h = th * 1.4 + pad * 2;
    } else {
      const nums = String(obj.d || "").match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i + 1 < nums.length; i += 2) {
        x0 = Math.min(x0, Number(nums[i]));
        y0 = Math.min(y0, Number(nums[i + 1]));
        x1 = Math.max(x1, Number(nums[i]));
        y1 = Math.max(y1, Number(nums[i + 1]));
      }
      if (!Number.isFinite(x0)) {
        x0 = item.box.x0; y0 = item.box.y0; x1 = item.box.x1; y1 = item.box.y1;
      }
      x = x0 - pad;
      y = y0 - pad;
      w = Math.max(1, x1 - x0 + pad * 2);
      h = Math.max(1, y1 - y0 + pad * 2);
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="' +
      w + '" height="' + h + '" viewBox="' + x + " " + y + " " + w + " " + h + '">' +
      (scene.defs || "") + objectSvg(obj) + "</svg>";
    const entry = { key, loading: key, canvas: hit && hit.canvas, box: { x, y, w, h } };
    cache.set(obj.id, entry);
    pending += 1;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(w));
      canvas.height = Math.max(1, Math.ceil(h));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      cache.set(obj.id, { key, canvas, box: { x, y, w, h } });
      pending -= 1;
      if (onReady) onReady();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      pending -= 1;
    };
    img.src = url;
    return entry.canvas ? entry : null;
  }

  function draw(ctx, item, scene, onReady) {
    const ready = request(scene, item, onReady);
    if (!ready || !ready.canvas) return false;
    ctx.save();
    const m = item.obj._world || [1, 0, 0, 1, 0, 0];
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    ctx.drawImage(ready.canvas, ready.box.x, ready.box.y, ready.box.w, ready.box.h);
    ctx.restore();
    return true;
  }

  global.InkFilterRender = {
    draw,
    clear() { cache.clear(); },
    pending() { return pending; },
  };
})(window);
