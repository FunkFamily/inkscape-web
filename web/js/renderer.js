/* Tiled canvas renderer: CPU raster of dirty tiles, GPU composite. */
(function (global) {
  const TILE = 256;

  function lodForScale(scale) {
    if (scale < 0.2) return 0.25;
    if (scale < 0.45) return 0.5;
    if (scale < 1.5) return 1;
    if (scale < 3) return 2;
    return 4;
  }

  class TileRenderer {
    constructor(scene) {
      this.scene = scene;
      this.tiles = new Map();
      this.pathCache = new Map();
      this.lod = 1;
      this.interacting = false;
      this.lastFrameMs = 0;
      this.rasterMs = 0;
      this.gpuMs = 0;
    }

    pathFor(obj) {
      const key = obj.id + ":" + (obj.d || "") + ":" + (obj.text || "");
      let path = this.pathCache.get(obj.id);
      if (path && path.key === key) return path.value;
      const value = obj.type === "text" ? null : new Path2D(obj.d || "");
      this.pathCache.set(obj.id, { key, value });
      return value;
    }

    tileId(tx, ty, lod) {
      return lod + ":" + tx + ":" + ty;
    }

    invalidateAll() {
      this.tiles.forEach((tile) => { tile.dirty = true; });
      this.scene.fullDirty = true;
    }

    invalidateBox(box) {
      if (!box) {
        this.invalidateAll();
        return;
      }
      const world = TILE / this.lod;
      const tx0 = Math.floor(box.x0 / world);
      const ty0 = Math.floor(box.y0 / world);
      const tx1 = Math.floor(box.x1 / world);
      const ty1 = Math.floor(box.y1 / world);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const tile = this.tiles.get(this.tileId(tx, ty, this.lod));
          if (tile) tile.dirty = true;
        }
      }
    }

    syncDirty() {
      if (this.scene.fullDirty) {
        this.invalidateAll();
        this.pathCache.clear();
        this.scene.fullDirty = false;
        this.scene.dirtyIds.clear();
        return;
      }
      this.scene.dirtyIds.forEach((id) => {
        const item = this.scene.drawList.find((d) => d.id === id);
        if (item) this.invalidateBox(item.box);
        else this.invalidateAll();
        this.pathCache.delete(id);
      });
      this.scene.dirtyIds.clear();
    }

    paintFor(ctx, value, item) {
      if (!value || value === "none") return "none";
      const icc = /^(#[0-9a-fA-F]{3,8})\s+icc-color\(/.exec(value);
      if (icc) return icc[1];
      const m = /^url\(#([^)]+)\)$/.exec(value);
      if (!m) return value;
      const defs = this.scene.defs || "";
      const id = m[1];
      const pattern = this.patternPaint(ctx, id, defs);
      if (pattern) return pattern;
      const mesh = this.meshPaint(ctx, id, defs, item);
      if (mesh) return mesh;
      const radial = defs.match(new RegExp("<radialGradient[^>]*id=\"" + id + "\"[\\s\\S]*?</radialGradient>"));
      if (radial) return this.gradientPaint(ctx, radial[0], item, true);
      const block = defs.match(new RegExp("<linearGradient[^>]*id=\"" + id + "\"[\\s\\S]*?</linearGradient>"));
      if (!block) return "#4f8cc9";
      return this.gradientPaint(ctx, block[0], item, false);
    }

    gradientPaint(ctx, xml, item, radial) {
      const stops = [];
      const stopRe = /<stop\b[^>]*>/g;
      let sm;
      while ((sm = stopRe.exec(xml))) {
        const tag = sm[0];
        const off = /offset="([^"]+)"/.exec(tag);
        const col = /stop-color="([^"]+)"/.exec(tag) || /stop-color:\s*([^;"]+)/.exec(tag);
        stops.push({ o: Number(off ? off[1] : 0), c: col ? col[1] : "#000" });
      }
      const box = item.box;
      const g = radial
        ? ctx.createRadialGradient((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, 0, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2)
        : ctx.createLinearGradient(box.x0, box.y0, box.x1, box.y1);
      const linear = item && item.obj && item.obj.colorInterpolation === "linearRGB";
      const parsed = (stops.length ? stops : [{ o: 0, c: "#4f8cc9" }, { o: 1, c: "#1b1b1b" }]).map((s) => ({
        o: Math.min(1, Math.max(0, s.o > 1 ? s.o / 100 : s.o)),
        c: s.c,
      }));
      if (linear && parsed.length >= 2) {
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          let a = parsed[0], b = parsed[parsed.length - 1];
          for (let k = 0; k < parsed.length - 1; k++) {
            if (t >= parsed[k].o && t <= parsed[k + 1].o) { a = parsed[k]; b = parsed[k + 1]; break; }
          }
          const span = Math.max(1e-6, b.o - a.o);
          const u = (t - a.o) / span;
          const ca = this.rgbOf(a.c), cb = this.rgbOf(b.c);
          const mix = (x, y) => {
            const lx = window.InkColorSpaces ? window.InkColorSpaces.srgbToLinear(x) : x / 255;
            const ly = window.InkColorSpaces ? window.InkColorSpaces.srgbToLinear(y) : y / 255;
            const v = lx + (ly - lx) * u;
            return window.InkColorSpaces ? window.InkColorSpaces.linearToSrgb(v) : Math.round(v * 255);
          };
          try { g.addColorStop(t, `rgb(${mix(ca.r, cb.r)},${mix(ca.g, cb.g)},${mix(ca.b, cb.b)})`); } catch (err) { /* ignore */ }
        }
      } else {
        parsed.forEach((s) => {
          try { g.addColorStop(s.o, s.c); } catch (err) { /* ignore bad stop */ }
        });
      }
      return g;
    }

    rgbOf(value) {
      const hex = /^#([0-9a-f]{6})$/i.exec(value || "");
      if (!hex) return { r: 0, g: 0, b: 0 };
      const n = parseInt(hex[1], 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    resolvePaint(id, defs) {
      const seen = new Set();
      let current = id;
      let xml = "";
      while (current && !seen.has(current)) {
        seen.add(current);
        const block = defs.match(new RegExp("<(?:pattern|hatch|meshgradient|linearGradient|radialGradient)\\b[^>]*\\bid=\"" + current + "\"[^>]*(?:/>|>[\\s\\S]*?</(?:pattern|hatch|meshgradient|linearGradient|radialGradient)>)"));
        if (!block) return { id: current, xml: "" };
        xml = block[0];
        const href = /(?:xlink:)?href="#([^"]+)"/.exec(xml);
        if (href && !/<path\b|<rect\b|<circle\b|<hatchpath\b|<stop\b|<meshrow\b/.test(xml)) current = href[1];
        else break;
      }
      return { id: current, xml };
    }

    patternPaint(ctx, id, defs) {
      const resolved = this.resolvePaint(id, defs);
      if (!resolved.xml || !/^<(?:pattern|hatch)\b/.test(resolved.xml)) return null;
      if (/\/>$/.test(resolved.xml.trim()) && !/(?:xlink:)?href=/.test(resolved.xml)) return null;
      this.patternCache = this.patternCache || new Map();
      const key = resolved.xml;
      let tile = this.patternCache.get(key);
      if (!tile) {
        tile = this.rasterPattern(resolved.xml, defs);
        this.patternCache.set(key, tile);
      }
      if (!tile) return null;
      const pattern = ctx.createPattern(tile, "repeat");
      const transform = /patternTransform="([^"]+)"/.exec(resolved.xml);
      if (pattern && transform && pattern.setTransform) {
        const m = this.parseTransform(transform[1]);
        if (m) pattern.setTransform(new DOMMatrix(m));
      }
      return pattern;
    }

    parseTransform(text) {
      const m = /matrix\(([^)]+)\)/.exec(text);
      if (m) return m[1].split(/[\s,]+/).map(Number);
      let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0;
      const tr = /translate\(([^)]+)\)/.exec(text);
      if (tr) {
        const p = tr[1].split(/[\s,]+/).map(Number);
        e = p[0] || 0; f = p[1] || 0;
      }
      const sc = /scale\(([^)]+)\)/.exec(text);
      if (sc) {
        const p = sc[1].split(/[\s,]+/).map(Number);
        a = p[0] || 1; d = p[1] == null ? a : p[1];
      }
      const rot = /rotate\(([^)]+)\)/.exec(text);
      if (rot) {
        const ang = Number(rot[1]) * Math.PI / 180;
        const cos = Math.cos(ang), sin = Math.sin(ang);
        return [a * cos, a * sin, -d * sin, d * cos, e, f];
      }
      return [a, b, c, d, e, f];
    }

    rasterPattern(xml, defs) {
      const hatch = /^<hatch\b/.test(xml);
      const w = Math.max(2, Number((/width="([^"]+)"/.exec(xml) || /pitch="([^"]+)"/.exec(xml) || [])[1] || 8));
      const h = Math.max(2, Number((/height="([^"]+)"/.exec(xml) || /pitch="([^"]+)"/.exec(xml) || [])[1] || w));
      const tile = document.createElement("canvas");
      tile.width = Math.ceil(w);
      tile.height = Math.ceil(h);
      const tctx = tile.getContext("2d");
      tctx.clearRect(0, 0, tile.width, tile.height);
      if (hatch) {
        const pitch = Number((/pitch="([^"]+)"/.exec(xml) || [])[1] || w);
        const rot = Number((/rotate="([^"]+)"/.exec(xml) || [])[1] || 0) * Math.PI / 180;
        const stroke = (/stroke="([^"]+)"/.exec(xml) || /stroke:\s*([^;"]+)/.exec(xml) || [])[1] || "#000";
        const sw = Number((/stroke-width="([^"]+)"/.exec(xml) || /stroke-width:\s*([^;"]+)/.exec(xml) || [])[1] || 1);
        tctx.strokeStyle = stroke;
        tctx.lineWidth = sw;
        tctx.save();
        tctx.translate(w / 2, h / 2);
        tctx.rotate(rot);
        tctx.beginPath();
        tctx.moveTo(-w, 0);
        tctx.lineTo(w, 0);
        tctx.stroke();
        tctx.restore();
        return tile;
      }
      const inner = xml.replace(/^<pattern\b[^>]*\/>$/, "").replace(/^<pattern\b[^>]*>/, "").replace(/<\/pattern>$/, "");
      this.drawPatternMarkup(tctx, inner || xml);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`;
      const img = new Image();
      img.onload = () => {
        const probe = document.createElement("canvas");
        probe.width = tile.width;
        probe.height = tile.height;
        const pctx = probe.getContext("2d");
        pctx.drawImage(img, 0, 0, tile.width, tile.height);
        const data = pctx.getImageData(0, 0, probe.width, probe.height).data;
        let ink = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 10) ink++;
        if (!ink) return;
        tctx.clearRect(0, 0, tile.width, tile.height);
        tctx.drawImage(probe, 0, 0);
        this.invalidateAll();
        if (window.InkEditor && window.InkEditor.paint) window.InkEditor.paint();
      };
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      return tile;
    }

    drawPatternMarkup(ctx, markup) {
      const paint = (tag, kind) => {
        const style = (/style="([^"]*)"/.exec(tag) || [])[1] || "";
        const fill = (/fill="([^"]+)"/.exec(tag) || /(?:^|;)\s*fill:\s*([^;]+)/.exec(style) || [])[1] || (kind === "stroke" ? "none" : "#000");
        const stroke = (/stroke="([^"]+)"/.exec(tag) || /(?:^|;)\s*stroke:\s*([^;]+)/.exec(style) || [])[1] || "none";
        const sw = Number((/stroke-width="([^"]+)"/.exec(tag) || /stroke-width:\s*([^;]+)/.exec(style) || [])[1] || 1);
        return { fill, stroke, sw };
      };
      const paths = markup.match(/<path\b[^>]*>/g) || [];
      paths.forEach((tag) => {
        const d = (/d="([^"]+)"/.exec(tag) || [])[1];
        if (!d) return;
        const p = paint(tag);
        const path = new Path2D(d);
        if (p.fill && p.fill !== "none") { ctx.fillStyle = p.fill; ctx.fill(path); }
        if (p.stroke && p.stroke !== "none") { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.sw; ctx.stroke(path); }
      });
      const rects = markup.match(/<rect\b[^>]*>/g) || [];
      rects.forEach((tag) => {
        const x = Number((/\sx="([^"]+)"/.exec(tag) || [])[1] || 0);
        const y = Number((/\sy="([^"]+)"/.exec(tag) || [])[1] || 0);
        const w = Number((/\swidth="([^"]+)"/.exec(tag) || [])[1] || 0);
        const h = Number((/\sheight="([^"]+)"/.exec(tag) || [])[1] || 0);
        const p = paint(tag);
        if (p.fill && p.fill !== "none") { ctx.fillStyle = p.fill; ctx.fillRect(x, y, w, h); }
      });
    }

    meshPaint(ctx, id, defs, item) {
      const resolved = this.resolvePaint(id, defs);
      if (!resolved.xml || !/^<meshgradient\b/.test(resolved.xml)) return null;
      const box = item.box;
      const tile = document.createElement("canvas");
      tile.width = Math.max(2, Math.ceil(box.x1 - box.x0));
      tile.height = Math.max(2, Math.ceil(box.y1 - box.y0));
      const tctx = tile.getContext("2d");
      const rows = [...resolved.xml.matchAll(/<meshrow\b[\s\S]*?<\/meshrow>/g)].map((m) => m[0]);
      const x0 = Number((/\sx="([^"]+)"/.exec(resolved.xml) || [])[1] || box.x0);
      const y0 = Number((/\sy="([^"]+)"/.exec(resolved.xml) || [])[1] || box.y0);
      rows.forEach((row, ri) => {
        const patches = [...row.matchAll(/<meshpatch\b[\s\S]*?<\/meshpatch>/g)].map((m) => m[0]);
        patches.forEach((patch, ci) => {
          const colors = [...patch.matchAll(/stop-color="([^"]+)"/g)].map((m) => m[1]);
          const pw = tile.width / Math.max(1, patches.length);
          const ph = tile.height / Math.max(1, rows.length);
          const x = ci * pw, y = ri * ph;
          const g = tctx.createLinearGradient(x, y, x + pw, y + ph);
          const stops = colors.length ? colors : ["#4f8cc9", "#e07a5f"];
          stops.forEach((c, i) => {
            try { g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), c); } catch (err) { /* ignore */ }
          });
          tctx.fillStyle = g;
          tctx.fillRect(x, y, pw + 0.5, ph + 0.5);
        });
      });
      const pattern = ctx.createPattern(tile, "no-repeat");
      if (pattern && pattern.setTransform) pattern.setTransform(new DOMMatrix([1, 0, 0, 1, box.x0, box.y0]));
      return pattern || "#4f8cc9";
    }

    drawObject(ctx, item, lod) {
      const obj = item.obj;
      const m = obj._world || [1, 0, 0, 1, 0, 0];
      ctx.save();
      ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity;
      if (window.InkLayersFade) ctx.globalAlpha *= window.InkLayersFade(obj);
      if (obj.mixBlendMode && obj.mixBlendMode !== "normal") ctx.globalCompositeOperation = obj.mixBlendMode;
      if (lod <= 0.25) {
        ctx.restore();
        ctx.save();
        ctx.fillStyle = obj.fill && obj.fill !== "none" ? (String(obj.fill).startsWith("url(") ? "#4f8cc9" : obj.fill) : (obj.stroke || "#888");
        ctx.fillRect(item.box.x0, item.box.y0, Math.max(1, item.box.x1 - item.box.x0), Math.max(1, item.box.y1 - item.box.y0));
        ctx.restore();
        return;
      }
      if (obj.type === "text") {
        ctx.font = (obj.fontSize || 24) + "px " + (obj.fontFamily || "sans-serif");
        if (obj.fill && obj.fill !== "none") {
          ctx.fillStyle = this.paintFor(ctx, obj.fill, item);
          ctx.fillText(obj.text || "", obj.x, obj.y);
        }
        ctx.restore();
        return;
      }
      const path = this.pathFor(obj);
      if (obj.fill && obj.fill !== "none") {
        ctx.fillStyle = this.paintFor(ctx, obj.fill, item);
        ctx.globalAlpha = (obj.opacity == null ? 1 : obj.opacity) * (obj.fillOpacity == null ? 1 : obj.fillOpacity);
        ctx.fill(path);
        ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity;
      }
      if (obj.stroke && obj.stroke !== "none" && lod > 0.25) {
        ctx.strokeStyle = this.paintFor(ctx, obj.stroke, item);
        ctx.lineWidth = obj.strokeWidth || 1;
        ctx.lineJoin = obj.strokeLinejoin || "miter";
        ctx.lineCap = obj.strokeLinecap || "butt";
        ctx.miterLimit = obj.strokeMiterlimit || 4;
        if (obj.strokeDasharray && obj.strokeDasharray !== "none") {
          ctx.setLineDash(String(obj.strokeDasharray).split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n)));
          ctx.lineDashOffset = obj.strokeDashoffset || 0;
        } else {
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = (obj.opacity == null ? 1 : obj.opacity) * (obj.strokeOpacity == null ? 1 : obj.strokeOpacity);
        ctx.stroke(path);
        ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity;
      }
      ctx.restore();
    }

    rasterTile(tile) {
      const canvas = tile.canvas;
      const ctx = canvas.getContext("2d");
      const world = TILE / tile.lod;
      const x0 = tile.tx * world;
      const y0 = tile.ty * world;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, TILE, TILE);
      ctx.fillStyle = "#d9dde3";
      ctx.fillRect(0, 0, TILE, TILE);
      ctx.setTransform(tile.lod, 0, 0, tile.lod, -x0 * tile.lod, -y0 * tile.lod);
      const page = this.scene;
      if (x0 < page.width && y0 < page.height && x0 + world > 0 && y0 + world > 0) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, page.width, page.height);
        ctx.strokeStyle = "#c8c8c8";
        ctx.lineWidth = 1 / tile.lod;
        ctx.strokeRect(0, 0, page.width, page.height);
      }
      const items = this.scene.queryBox(x0, y0, x0 + world, y0 + world);
      const skipTiny = tile.lod <= 0.5;
      items.forEach((item) => {
        if (skipTiny) {
          const w = (item.box.x1 - item.box.x0) * tile.lod;
          const h = (item.box.y1 - item.box.y0) * tile.lod;
          if (w < 0.6 && h < 0.6) return;
        }
        this.drawObject(ctx, item, tile.lod);
      });
      tile.dirty = false;
    }

    visibleTiles(view, cssW, cssH) {
      const lod = this.interacting ? this.lod : lodForScale(view.scale);
      if (lod !== this.lod) {
        this.lod = lod;
        this.tiles.forEach((tile, id) => {
          if (tile.lod !== lod) this.tiles.delete(id);
        });
      }
      const world = TILE / lod;
      const docX0 = (-view.x) / view.scale;
      const docY0 = (-view.y) / view.scale;
      const docX1 = (cssW - view.x) / view.scale;
      const docY1 = (cssH - view.y) / view.scale;
      const tx0 = Math.floor(docX0 / world) - 1;
      const ty0 = Math.floor(docY0 / world) - 1;
      const tx1 = Math.floor(docX1 / world) + 1;
      const ty1 = Math.floor(docY1 / world) + 1;
      const out = [];
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const id = this.tileId(tx, ty, lod);
          let tile = this.tiles.get(id);
          if (!tile) {
            const canvas = document.createElement("canvas");
            canvas.width = TILE;
            canvas.height = TILE;
            canvas.getContext("2d", { willReadFrequently: true });
            tile = { id, tx, ty, lod, canvas, dirty: true };
            this.tiles.set(id, tile);
          }
          out.push(tile);
        }
      }
      return out;
    }

    render(gpu, view, cssW, cssH, dpr) {
      const t0 = performance.now();
      this.syncDirty();
      const tiles = this.visibleTiles(view, cssW, cssH);
      const tRaster = performance.now();
      const dirtyIds = new Set();
      tiles.forEach((tile) => {
        if (tile.dirty) {
          this.rasterTile(tile);
          dirtyIds.add(tile.id);
        }
      });
      this.rasterMs = performance.now() - tRaster;
      const drawList = tiles.map((tile) => {
        const world = TILE / tile.lod;
        const dx = view.x + tile.tx * world * view.scale;
        const dy = view.y + tile.ty * world * view.scale;
        const dw = world * view.scale;
        return { id: tile.id, canvas: tile.canvas, dirty: dirtyIds.has(tile.id), dx: dx * dpr, dy: dy * dpr, dw: dw * dpr, dh: dw * dpr };
      });
      const tGpu = performance.now();
      gpu.draw(drawList, cssW * dpr, cssH * dpr);
      this.gpuMs = performance.now() - tGpu;
      this.lastFrameMs = performance.now() - t0;
      if (this.tiles.size > 400) {
        const keep = new Set(tiles.map((t) => t.id));
        [...this.tiles.keys()].forEach((id) => {
          if (!keep.has(id)) {
            this.tiles.delete(id);
            gpu.drop(id);
          }
        });
      }
    }
  }

  global.TileRenderer = TileRenderer;
})(window);
