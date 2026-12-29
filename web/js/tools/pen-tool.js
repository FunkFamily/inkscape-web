/* SPDX-License-Identifier: GPL-2.0-or-later
 * Pen tool modeled on Inkscape src/ui/tools/pen-tool.cpp
 * (commit 4c39eccb3adaa568a8b535c4a522058c57405a65).
 */
(function (global) {
  const CLOSE_DIST = 8;

  function fmt(n) {
    return String(Math.round(n * 1e6) / 1e6);
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function snapAngle(p, origin, steps) {
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    const r = Math.hypot(dx, dy);
    if (r < 1e-9) return { x: p.x, y: p.y };
    const step = Math.PI / (steps || 12);
    const a = Math.round(Math.atan2(dy, dx) / step) * step;
    return { x: origin.x + r * Math.cos(a), y: origin.y + r * Math.sin(a) };
  }

  function nearestParaxial(p, origin) {
    if (Math.abs(p.x - origin.x) < Math.abs(p.y - origin.y)) return { x: origin.x, y: p.y };
    return { x: p.x, y: origin.y };
  }

  function create() {
    const state = {
      mode: 0, // 0 bezier, 1 spiro, 2 bspline, 3 polyline, 4 paraxial
      nodes: [],
      cursor: null,
      drawing: false,
      dragging: false,
      dragStart: null,
      handle: null,
      closed: false,
    };

    function polyline() {
      return state.mode === 3 || state.mode === 4;
    }

    function pathD(close) {
      const nodes = state.nodes;
      if (!nodes.length) return "";
      let d = "M " + fmt(nodes[0].x) + " " + fmt(nodes[0].y);
      for (let i = 1; i < nodes.length; i++) {
        const prev = nodes[i - 1];
        const cur = nodes[i];
        const c1 = prev.hout || prev;
        const c2 = cur.hin || cur;
        const curved = (prev.hout && (prev.hout.x !== prev.x || prev.hout.y !== prev.y))
          || (cur.hin && (cur.hin.x !== cur.x || cur.hin.y !== cur.y));
        if (!polyline() && curved) {
          d += " C " + fmt(c1.x) + " " + fmt(c1.y) + " " + fmt(c2.x) + " " + fmt(c2.y) + " " + fmt(cur.x) + " " + fmt(cur.y);
        } else if (Math.abs(cur.y - prev.y) < 1e-9) {
          d += " H " + fmt(cur.x);
        } else if (Math.abs(cur.x - prev.x) < 1e-9) {
          d += " V " + fmt(cur.y);
        } else {
          d += " L " + fmt(cur.x) + " " + fmt(cur.y);
        }
      }
      if (close && nodes.length > 1) {
        const prev = nodes[nodes.length - 1];
        const cur = nodes[0];
        const curved = !polyline() && ((prev.hout && dist(prev.hout, prev) > 1e-6) || (cur.hin && dist(cur.hin, cur) > 1e-6));
        if (curved) {
          const c1 = prev.hout || prev;
          const c2 = cur.hin || cur;
          d += " C " + fmt(c1.x) + " " + fmt(c1.y) + " " + fmt(c2.x) + " " + fmt(c2.y) + " " + fmt(cur.x) + " " + fmt(cur.y);
        }
        d += " Z";
      }
      return d;
    }

    function previewD() {
      let d = pathD(false);
      if (state.cursor && state.nodes.length) {
        const last = state.nodes[state.nodes.length - 1];
        const p = state.cursor;
        if (state.handle && !polyline()) {
          const c1 = last.hout || last;
          d += " C " + fmt(c1.x) + " " + fmt(c1.y) + " " + fmt(state.handle.x) + " " + fmt(state.handle.y) + " " + fmt(last.x) + " " + fmt(last.y);
          // rubber band from last node toward cursor using the live handle
          d = pathD(false);
          const hin = { x: last.x - (state.handle.x - last.x), y: last.y - (state.handle.y - last.y) };
          d += " C " + fmt((last.hout || last).x) + " " + fmt((last.hout || last).y) + " " + fmt(hin.x) + " " + fmt(hin.y) + " " + fmt(p.x) + " " + fmt(p.y);
        } else if (last.hout && !polyline()) {
          d += " C " + fmt(last.hout.x) + " " + fmt(last.hout.y) + " " + fmt(p.x) + " " + fmt(p.y) + " " + fmt(p.x) + " " + fmt(p.y);
        } else if (state.mode === 4 && state.nodes.length) {
          const mid = nearestParaxial(p, last);
          if (mid.x !== p.x && mid.y !== p.y) d += " L " + fmt(mid.x) + " " + fmt(mid.y);
          d += " L " + fmt(p.x) + " " + fmt(p.y);
        } else {
          d += " L " + fmt(p.x) + " " + fmt(p.y);
        }
      }
      return d;
    }

    function addNode(p, handle) {
      const node = { x: p.x, y: p.y, hin: null, hout: null };
      if (handle && !polyline()) {
        node.hout = { x: handle.x, y: handle.y };
        node.hin = { x: p.x - (handle.x - p.x), y: p.y - (handle.y - p.y) };
      }
      if (state.mode === 1 || state.mode === 2) {
        // Spiro/BSpline store the skeleton; BSpline uses 1/3 handles like Inkscape's LPE preview.
        if (state.nodes.length) {
          const prev = state.nodes[state.nodes.length - 1];
          prev.hout = { x: prev.x + (p.x - prev.x) / 3, y: prev.y + (p.y - prev.y) / 3 };
          node.hin = { x: p.x + (prev.x - p.x) / 3, y: p.y + (prev.y - p.y) / 3 };
        }
      }
      state.nodes.push(node);
    }

    return {
      state,
      setMode(mode) { state.mode = Number(mode) || 0; },
      reset() {
        state.nodes = [];
        state.cursor = null;
        state.drawing = false;
        state.dragging = false;
        state.handle = null;
        state.closed = false;
      },
      isDrawing() { return state.nodes.length > 0; },
      pointerDown(p, mods, scale) {
        let pt = { x: p.x, y: p.y };
        if (mods.ctrl && state.nodes.length) pt = snapAngle(pt, state.nodes[state.nodes.length - 1], 12);
        else if (state.mode === 4 && state.nodes.length) pt = nearestParaxial(pt, state.nodes[state.nodes.length - 1]);
        if (state.nodes.length > 1 && dist(pt, state.nodes[0]) < CLOSE_DIST / (scale || 1)) {
          state.closed = true;
          return { close: true };
        }
        state.drawing = true;
        state.dragging = true;
        state.dragStart = pt;
        state.handle = null;
        if (!state.nodes.length) addNode(pt, null);
        else addNode(pt, null);
        return { close: false };
      },
      pointerMove(p, mods) {
        let pt = { x: p.x, y: p.y };
        state.cursor = pt;
        if (state.dragging && state.nodes.length) {
          const node = state.nodes[state.nodes.length - 1];
          if (mods.ctrl) pt = snapAngle(pt, node, 12);
          if (dist(pt, node) > 2) {
            state.handle = pt;
            node.hout = { x: pt.x, y: pt.y };
            node.hin = { x: node.x - (pt.x - node.x), y: node.y - (pt.y - node.y) };
          }
        }
      },
      pointerUp() {
        state.dragging = false;
        state.handle = null;
      },
      undoPoint() {
        if (!state.nodes.length) return false;
        state.nodes.pop();
        if (!state.nodes.length) this.reset();
        return true;
      },
      finish(close) {
        const d = pathD(!!close || state.closed);
        const n = state.nodes.length;
        this.reset();
        if (n < 2) return "";
        return d;
      },
      cancel() { this.reset(); },
      previewD,
      pathD,
    };
  }

  global.InkPenTool = { create, snapAngle, nearestParaxial };
})(window);
