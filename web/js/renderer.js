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
      (stops.length ? stops : [{ o: 0, c: "#4f8cc9" }, { o: 1, c: "#1b1b1b" }]).forEach((s) => {
        try { g.addColorStop(Math.min(1, Math.max(0, s.o > 1 ? s.o / 100 : s.o)), s.c); } catch (err) { /* ignore bad stop */ }
      });
      return g;
    }

    patternPaint(ctx, id, defs) {
      const block = defs.match(new RegExp("<(?:pattern|hatch)[^>]*id=\"" + id + "\"[\\s\\S]*?</(?:pattern|hatch)>"));
      if (!block) return null;
      this.patternCache = this.patternCache || new Map();
      let tile = this.patternCache.get(block[0]);
      if (!tile) {
        const w = Math.max(2, Number((/width="([^"]+)"/.exec(block[0]) || /pitch="([^"]+)"/.exec(block[0]) || [])[1] || 8));
        const h = Math.max(2, Number((/height="([^"]+)"/.exec(block[0]) || [])[1] || w));
        tile = document.createElement("canvas");
        tile.width = Math.ceil(w);
        tile.height = Math.ceil(h);
        const tctx = tile.getContext("2d");
        tctx.fillStyle = "#0000";
        tctx.clearRect(0, 0, tile.width, tile.height);
        const color = (/fill="([^"]+)"/.exec(block[0]) || /stroke="([^"]+)"/.exec(block[0]) || [])[1] || "#000";
        tctx.fillStyle = color;
        tctx.strokeStyle = color;
        if (/<circle\b/.test(block[0])) {
          tctx.beginPath();
          tctx.arc(w / 2, h / 2, Math.min(w, h) / 5, 0, Math.PI * 2);
          tctx.fill();
        } else if (/hatch/.test(block[0]) || /<path\b/.test(block[0])) {
          tctx.lineWidth = Number((/stroke-width="([^"]+)"/.exec(block[0]) || /stroke-width:([^;"]+)/.exec(block[0]) || [])[1] || 1);
          tctx.beginPath();
          tctx.moveTo(0, h);
          tctx.lineTo(w, 0);
          tctx.stroke();
        } else {
          tctx.fillRect(0, 0, w / 2, h / 2);
          tctx.fillRect(w / 2, h / 2, w / 2, h / 2);
        }
        this.patternCache.set(block[0], tile);
      }
      return ctx.createPattern(tile, "repeat");
    }

    meshPaint(ctx, id, defs, item) {
      const block = defs.match(new RegExp("<meshgradient[^>]*id=\"" + id + "\"[\\s\\S]*?</meshgradient>"));
      if (!block) return null;
      const colors = [...block[0].matchAll(/stop-color="([^"]+)"/g)].map((m) => m[1]);
      const box = item.box;
      const g = ctx.createLinearGradient(box.x0, box.y0, box.x1, box.y1);
      (colors.length ? colors : ["#4f8cc9", "#e07a5f"]).forEach((c, i, arr) => {
        try { g.addColorStop(arr.length === 1 ? 0 : i / (arr.length - 1), c); } catch (err) { /* ignore */ }
      });
      return g;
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
