/* In-memory scene graph with a uniform spatial hash for hit-testing. */
(function (global) {
  const CELL = 64;

  function parseMatrix(transform) {
    if (!transform) return [1, 0, 0, 1, 0, 0];
    const m = /matrix\(([^)]+)\)/.exec(transform);
    if (!m) return [1, 0, 0, 1, 0, 0];
    const p = m[1].split(/[\s,]+/).map(Number);
    return p.length === 6 ? p : [1, 0, 0, 1, 0, 0];
  }

  function apply(m, x, y) {
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
  }

  function multiply(a, b) {
    return [
      a[0] * b[0] + a[2] * b[1],
      a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3],
      a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4],
      a[1] * b[4] + a[3] * b[5] + a[5],
    ];
  }

  function bboxFromPath(d, stroke) {
    if (!d) return null;
    const tokens = String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
    if (!tokens || !tokens.length) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let cx = 0, cy = 0, sx = 0, sy = 0;
    const add = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    };
    let i = 0;
    let cmd = "M";
    const num = () => Number(tokens[i++]);
    while (i < tokens.length) {
      if (/^[MmLlHhVvCcSsQqTtAaZz]$/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const c = cmd.toUpperCase();
      if (c === "Z") { cx = sx; cy = sy; add(cx, cy); continue; }
      if (c === "M" || c === "L" || c === "T") {
        const x = num(), y = num();
        cx = rel ? cx + x : x; cy = rel ? cy + y : y;
        if (c === "M") { sx = cx; sy = cy; cmd = rel ? "l" : "L"; }
        add(cx, cy);
      } else if (c === "H") {
        const x = num(); cx = rel ? cx + x : x; add(cx, cy);
      } else if (c === "V") {
        const y = num(); cy = rel ? cy + y : y; add(cx, cy);
      } else if (c === "C") {
        const x1c = num(), y1c = num(), x2c = num(), y2c = num(), x = num(), y = num();
        add(rel ? cx + x1c : x1c, rel ? cy + y1c : y1c);
        add(rel ? cx + x2c : x2c, rel ? cy + y2c : y2c);
        cx = rel ? cx + x : x; cy = rel ? cy + y : y; add(cx, cy);
      } else if (c === "S" || c === "Q") {
        const x1c = num(), y1c = num(), x = num(), y = num();
        add(rel ? cx + x1c : x1c, rel ? cy + y1c : y1c);
        cx = rel ? cx + x : x; cy = rel ? cy + y : y; add(cx, cy);
      } else if (c === "A") {
        num(); num(); num(); num(); num();
        const x = num(), y = num();
        cx = rel ? cx + x : x; cy = rel ? cy + y : y; add(cx, cy);
      } else {
        i++;
      }
    }
    if (!Number.isFinite(x0)) return null;
    const pad = stroke > 0 ? stroke / 2 : 0;
    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  }

  function transformBox(box, m) {
    const pts = [
      apply(m, box.x0, box.y0),
      apply(m, box.x1, box.y0),
      apply(m, box.x0, box.y1),
      apply(m, box.x1, box.y1),
    ];
    return {
      x0: Math.min(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
      y0: Math.min(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
      x1: Math.max(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
      y1: Math.max(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
    };
  }

  class SceneGraph {
    constructor() {
      this.width = 800;
      this.height = 600;
      this.layers = [];
      this.selection = [];
      this.currentLayer = "";
      this.canUndo = false;
      this.canRedo = false;
      this.revision = 0;
      this.byId = new Map();
      this.drawList = [];
      this.hash = new Map();
      this.dirtyIds = new Set();
      this.fullDirty = true;
    }

    key(cx, cy) {
      return cx + "," + cy;
    }

    clearHash() {
      this.hash.clear();
    }

    insertHash(item) {
      const x0 = Math.floor(item.box.x0 / CELL);
      const y0 = Math.floor(item.box.y0 / CELL);
      const x1 = Math.floor(item.box.x1 / CELL);
      const y1 = Math.floor(item.box.y1 / CELL);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const k = this.key(cx, cy);
          let bucket = this.hash.get(k);
          if (!bucket) {
            bucket = [];
            this.hash.set(k, bucket);
          }
          bucket.push(item);
        }
      }
    }

    indexObject(obj, parentM, visible, z) {
      const local = parseMatrix(obj.transform);
      const world = multiply(parentM, local);
      obj._world = world;
      obj._z = z.n;
      z.n += 1;
      this.byId.set(obj.id, obj);
      const vis = visible && obj.visible !== false;
      if (obj.type === "layer" || obj.type === "group" || obj.type === "box3d") {
        (obj.children || []).forEach((child) => this.indexObject(child, world, vis, z));
        return;
      }
      if (!vis) return;
      let box = null;
      if (obj.type === "text") {
        const w = Math.max(8, (obj.text || "").length * (obj.fontSize || 24) * 0.6);
        const h = obj.fontSize || 24;
        box = transformBox({ x0: obj.x, y0: obj.y - h, x1: obj.x + w, y1: obj.y + h * 0.3 }, world);
      } else {
        const raw = bboxFromPath(obj.d, obj.stroke && obj.stroke !== "none" ? obj.strokeWidth : 0);
        if (raw) box = transformBox(raw, world);
      }
      if (!box) return;
      const item = { id: obj.id, obj, box, z: obj._z };
      this.drawList.push(item);
      this.insertHash(item);
    }

    rebuildIndex() {
      this.byId.clear();
      this.drawList = [];
      this.clearHash();
      const z = { n: 0 };
      (this.layers || []).forEach((layer) => this.indexObject(layer, [1, 0, 0, 1, 0, 0], true, z));
    }

    loadState(state) {
      this.width = state.width;
      this.height = state.height;
      this.layers = state.layers || [];
      this.selection = state.selection || [];
      this.currentLayer = state.currentLayer || "";
      this.canUndo = !!state.canUndo;
      this.canRedo = !!state.canRedo;
      this.namedview = state.namedview || this.namedview || "";
      this.defs = state.defs || this.defs || "";
      this.revision = state.revision || this.revision + 1;
      this.fullDirty = true;
      this.dirtyIds.clear();
      this.rebuildIndex();
    }

    find(id, nodes) {
      if (!nodes) return this.byId.get(id) || null;
      for (const obj of nodes) {
        if (obj.id === id) return obj;
        const child = this.find(id, obj.children || []);
        if (child) return child;
      }
      return null;
    }

    parentOf(id, nodes, parent) {
      const list = nodes || this.layers;
      for (const obj of list) {
        if (obj.id === id) return parent || null;
        const found = this.parentOf(id, obj.children || [], obj);
        if (found) return found;
      }
      return null;
    }

    ancestors(id) {
      const out = [];
      let parent = this.parentOf(id);
      while (parent) {
        out.push(parent);
        parent = this.parentOf(parent.id);
      }
      return out;
    }

    selectableId(id, currentId, inGroups) {
      if (!id || inGroups) return id;
      let current = id;
      let parent = this.parentOf(current);
      while (parent && parent.id !== currentId && parent.type === "group") {
        current = parent.id;
        parent = this.parentOf(current);
      }
      return current;
    }

    replaceInTree(updated, nodes) {
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].id === updated.id) {
          nodes[i] = updated;
          return true;
        }
        if (nodes[i].children && this.replaceInTree(updated, nodes[i].children)) return true;
      }
      return false;
    }

    removeFromTree(id, nodes) {
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].id === id) {
          nodes.splice(i, 1);
          return true;
        }
        if (nodes[i].children && this.removeFromTree(id, nodes[i].children)) return true;
      }
      return false;
    }

    applyChanges(changes) {
      this.width = changes.width;
      this.height = changes.height;
      this.selection = changes.selection || [];
      this.currentLayer = changes.currentLayer || "";
      this.canUndo = !!changes.canUndo;
      this.canRedo = !!changes.canRedo;
      this.revision = changes.revision || this.revision + 1;
      if (changes.namedview != null) this.namedview = changes.namedview;
      if (changes.defs != null) this.defs = changes.defs;
      if (changes.full) {
        this.layers = changes.layers || changes.dirty || [];
        this.fullDirty = true;
        this.dirtyIds.clear();
        this.rebuildIndex();
        return;
      }
      (changes.removed || []).forEach((id) => {
        this.removeFromTree(id, this.layers);
        this.dirtyIds.add(id);
      });
      const nested = new Set();
      const collectNested = (obj) => {
        (obj.children || []).forEach((child) => {
          nested.add(child.id);
          collectNested(child);
        });
      };
      (changes.dirty || []).forEach(collectNested);
      (changes.dirty || []).forEach((obj) => {
        if (nested.has(obj.id)) {
          this.replaceInTree(obj, this.layers);
        } else if (!this.replaceInTree(obj, this.layers)) {
          const layer = this.find(this.currentLayer) || this.layers[0];
          if (layer) {
            layer.children = layer.children || [];
            layer.children.push(obj);
          }
        }
        this.dirtyIds.add(obj.id);
      });
      this.rebuildIndex();
    }

    queryBox(x0, y0, x1, y1) {
      const seen = new Set();
      const out = [];
      const cx0 = Math.floor(x0 / CELL);
      const cy0 = Math.floor(y0 / CELL);
      const cx1 = Math.floor(x1 / CELL);
      const cy1 = Math.floor(y1 / CELL);
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const bucket = this.hash.get(this.key(cx, cy));
          if (!bucket) continue;
          bucket.forEach((item) => {
            if (seen.has(item.id)) return;
            if (item.box.x1 < x0 || item.box.x0 > x1 || item.box.y1 < y0 || item.box.y0 > y1) return;
            seen.add(item.id);
            out.push(item);
          });
        }
      }
      out.sort((a, b) => a.z - b.z);
      return out;
    }

    hit(x, y) {
      const items = this.queryBox(x, y, x, y);
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (x >= item.box.x0 && x <= item.box.x1 && y >= item.box.y0 && y <= item.box.y1) return item.id;
      }
      return null;
    }

    toState() {
      return {
        width: this.width,
        height: this.height,
        layers: this.layers,
        selection: this.selection,
        currentLayer: this.currentLayer,
        canUndo: this.canUndo,
        canRedo: this.canRedo,
        revision: this.revision,
      };
    }
  }

  global.SceneGraph = SceneGraph;
  global.SceneMath = { parseMatrix, apply, multiply };
})(window);
