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
      const m = /^url\(#([^)]+)\)$/.exec(value);
      if (!m) return value;
      const defs = this.scene.defs || "";
      const id = m[1];
      const lin = defs.match(new RegExp("<linearGradient[^>]*id=\"" + id + "\"(?:[\\s\\S]*?</linearGradient>|[^>]*/>)"));
      const rad = defs.match(new RegExp("<radialGradient[^>]*id=\"" + id + "\"(?:[\\s\\S]*?</radialGradient>|[^>]*/>)"));
      const mesh = defs.match(new RegExp("<meshgradient[^>]*id=\"" + id + "\"[\\s\\S]*?</meshgradient>"));
      let block = lin || rad || mesh;
      if (!block) return "#4f8cc9";
      let stopSrc = block[0];
      const href = /(?:xlink:)?href="#([^"]+)"/.exec(stopSrc);
      if (href && !/<stop\b/.test(stopSrc)) {
        const linked = defs.match(new RegExp("<(?:linear|radial)Gradient[^>]*id=\"" + href[1] + "\"[\\s\\S]*?</(?:linear|radial)Gradient>"));
        if (linked) {
          stopSrc = linked[0];
          if (!/x1=|cx=/.test(block[0])) {
            let parentTag = linked[0].replace(/gradientTransform="[^"]*"/, "");
            const gtClone = /gradientTransform="([^"]+)"/.exec(block[0]);
            if (gtClone) parentTag = parentTag.replace(/<(linear|radial)Gradient\b/, "<$1Gradient gradientTransform=\"" + gtClone[1] + "\"");
            block = [parentTag];
          }
        }
      }
      const stops = [];
      const stopRe = /<stop\b[^>]*>/g;
      let sm;
      while ((sm = stopRe.exec(stopSrc))) {
        const tag = sm[0];
        const off = /offset="([^"]+)"/.exec(tag);
        const col = /stop-color="([^"]+)"/.exec(tag) || /stop-color:\s*([^;"]+)/.exec(tag);
        stops.push({ o: off ? Number(off[1]) : null, c: col ? col[1] : "#000" });
      }
      if (stops.some((s) => s.o == null)) {
        stops.forEach((s, i) => { if (s.o == null) s.o = stops.length === 1 ? 0 : i / (stops.length - 1); });
      }
      const attr = (name, fallback) => {
        const m2 = new RegExp(name + "=\"([^\"]+)\"").exec(block[0]);
        return m2 ? Number(m2[1]) : fallback;
      };
      const box = item.box;
      const applyTransform = (x1, y1, x2, y2) => {
        const gt = /gradientTransform="([^"]+)"/.exec(block[0]);
        if (!gt) return [x1, y1, x2, y2];
        let m = [1, 0, 0, 1, 0, 0];
        const re = /translate\(\s*([-\d.]+)(?:[ ,]+([-\d.]+))?\s*\)|matrix\(\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)\s*\)/g;
        const ops = [];
        let hit;
        while ((hit = re.exec(gt[1]))) {
          if (hit[1] != null) ops.push([1, 0, 0, 1, Number(hit[1]), Number(hit[2] || 0)]);
          else ops.push([Number(hit[3]), Number(hit[4]), Number(hit[5]), Number(hit[6]), Number(hit[7]), Number(hit[8])]);
        }
        const mul = (a, b) => [
          a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
          a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
          a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
        ];
        for (let i = ops.length - 1; i >= 0; i--) m = mul(m, ops[i]);
        const apply = (x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
        const p1 = apply(x1, y1), p2 = apply(x2, y2);
        return [p1.x, p1.y, p2.x, p2.y];
      };
      let g;
      if (rad) {
        const cx = attr("cx", (box.x0 + box.x1) / 2);
        const cy = attr("cy", (box.y0 + box.y1) / 2);
        const r = attr("r", Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2);
        const fx = attr("fx", cx);
        const fy = attr("fy", cy);
        g = ctx.createRadialGradient(fx, fy, 0, cx, cy, Math.max(r, 0.001));
      } else if (mesh) {
        g = ctx.createLinearGradient(box.x0, box.y0, box.x1, box.y1);
        if (!stops.length) {
          stops.push({ o: 0, c: "#4f8cc9" }, { o: 1, c: "#ffffff" });
        }
      } else {
        const ends = applyTransform(
          attr("x1", box.x0), attr("y1", box.y0),
          attr("x2", box.x1), attr("y2", box.y1)
        );
        g = ctx.createLinearGradient(ends[0], ends[1], ends[2], ends[3]);
      }
      (stops.length ? stops : [{ o: 0, c: "#4f8cc9" }, { o: 1, c: "#1b1b1b" }]).forEach((s) => {
        try { g.addColorStop(Math.min(1, Math.max(0, s.o > 1 ? s.o / 100 : s.o)), s.c); } catch (err) { /* ignore bad stop */ }
      });
      return g;
    }

    drawObject(ctx, item, lod) {
      const obj = item.obj;
      const m = obj._world || [1, 0, 0, 1, 0, 0];
      ctx.save();
      ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
      ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity;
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
      const applyXf = (value) => {
        const m = /^url\(#([^)]+)\)$/.exec(value || "");
        if (!m) return;
        const block = (this.scene.defs || "").match(new RegExp("<(?:linear|radial)Gradient[^>]*id=\"" + m[1] + "\"[\\s\\S]*?</(?:linear|radial)Gradient>"));
        const xf = block && /gradientTransform="matrix\(([^)]+)\)"/.exec(block[0]);
        if (!xf) return;
        const n = xf[1].trim().split(/[\s,]+/).map(Number);
        if (n.length === 6) ctx.transform(n[0], n[1], n[2], n[3], n[4], n[5]);
      };
      if (obj.fill && obj.fill !== "none") {
        ctx.save();
        applyXf(obj.fill);
        ctx.fillStyle = this.paintFor(ctx, obj.fill, item);
        ctx.fill(path);
        ctx.restore();
      }
      if (obj.stroke && obj.stroke !== "none" && lod > 0.25) {
        ctx.save();
        applyXf(obj.stroke);
        ctx.strokeStyle = this.paintFor(ctx, obj.stroke, item);
        ctx.lineWidth = obj.strokeWidth || 1;
        ctx.stroke(path);
        ctx.restore();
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
