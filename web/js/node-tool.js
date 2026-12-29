/* Node tool. Follows current Inkscape NodeTool / node toolbar:
 * multi-node select, rubberband, insert/delete, join/break, reverse,
 * cusp/smooth/symmetric/auto, line/curve, segment drag, node X/Y.
 * Source: src/ui/tools/node-tool.cpp, share/ui/toolbar-node.ui
 */
(function (global) {
  function ready(fn) {
    if (global.InkEditor) fn();
    else global.addEventListener("ink-ready", fn, { once: true });
  }

  ready(() => {
    const ed = global.InkEditor;
    let selectedNodes = new Set();
    let nodeTypes = {};
    let showHandles = true;
    let editClip = true;
    let editMask = true;
    let sculptOrigin = null;

    function ensureToolbar() {
      let bar = document.getElementById("node-toolbar");
      if (bar) return bar;
      bar = document.createElement("span");
      bar.id = "node-toolbar";
      bar.className = "tool-opt";
      bar.innerHTML = [
        '<button type="button" id="node-insert" title="Insert new nodes into selected segments">Insert</button>',
        '<button type="button" id="node-delete" title="Delete selected nodes">Delete</button>',
        '<button type="button" id="node-join" title="Join selected nodes">Join</button>',
        '<button type="button" id="node-break" title="Break path at selected nodes">Break</button>',
        '<button type="button" id="node-joinseg" title="Join selected endnodes with a new segment">Join seg</button>',
        '<button type="button" id="node-delsegs" title="Delete segment between two nodes">Del seg</button>',
        '<button type="button" id="node-cusp" title="Make selected nodes corner">Cusp</button>',
        '<button type="button" id="node-smooth" title="Make selected nodes smooth">Smooth</button>',
        '<button type="button" id="node-symm" title="Make selected nodes symmetric">Symmetric</button>',
        '<button type="button" id="node-auto" title="Make selected nodes auto-smooth">Auto</button>',
        '<button type="button" id="node-line" title="Make selected segments lines">Line</button>',
        '<button type="button" id="node-curve" title="Make selected segments curves">Curve</button>',
        '<button type="button" id="node-reverse" title="Reverse path direction">Reverse</button>',
        '<button type="button" id="node-topath" title="Convert selected object to path">To path</button>',
        'X <input type="number" id="node-x" step="0.1"> Y <input type="number" id="node-y" step="0.1">',
        'D <input type="number" id="node-d" step="0.1" readonly>',
        '<label class="check" title="Edit clipping paths"><input type="checkbox" id="node-clip" checked> Clip</label>',
        '<label class="check" title="Edit masks"><input type="checkbox" id="node-mask" checked> Mask</label>',
        '<button type="button" id="node-edit-clip" title="Edit the clipping path of the selection">Edit clip</button>',
        '<button type="button" id="node-edit-mask" title="Edit the mask of the selection">Edit mask</button>',
        '<button type="button" id="node-edit-object" title="Edit the object path">Edit object</button>',
      ].join(" ");
      document.getElementById("tool-controls").appendChild(bar);
      document.getElementById("node-insert").onclick = insertNode;
      document.getElementById("node-delete").onclick = deleteNodes;
      document.getElementById("node-join").onclick = joinNodes;
      document.getElementById("node-break").onclick = breakNodes;
      document.getElementById("node-joinseg").onclick = joinNodes;
      document.getElementById("node-delsegs").onclick = deleteSegment;
      document.getElementById("node-cusp").onclick = () => setNodeType("cusp");
      document.getElementById("node-smooth").onclick = () => setNodeType("smooth");
      document.getElementById("node-symm").onclick = () => setNodeType("symmetric");
      document.getElementById("node-auto").onclick = () => setNodeType("auto");
      document.getElementById("node-line").onclick = () => setSegment("line");
      document.getElementById("node-curve").onclick = () => setSegment("curve");
      document.getElementById("node-reverse").onclick = reversePath;
      document.getElementById("node-topath").onclick = async () => { await InkEngine.call("convertToPath"); await ed.syncFromEngine(); };
      document.getElementById("node-x").addEventListener("change", applyNodeXY);
      document.getElementById("node-y").addEventListener("change", applyNodeXY);
      document.getElementById("node-clip").onchange = (evt) => { editClip = evt.target.checked; };
      document.getElementById("node-mask").onchange = (evt) => { editMask = evt.target.checked; };
      document.getElementById("node-edit-clip").onclick = () => setTarget("clip");
      document.getElementById("node-edit-mask").onclick = () => setTarget("mask");
      document.getElementById("node-edit-object").onclick = () => setTarget("object");
      return bar;
    }

    function refreshToolbar() {
      const bar = ensureToolbar();
      const active = document.querySelector(".tool.active");
      bar.hidden = !active || active.dataset.tool !== "node";
      refreshNodeXY();
    }

    async function nodes() {
      return InkEngine.nodes();
    }

    async function setTarget(kind) {
      await InkEngine.run("setNodeTarget", kind);
      selectedNodes.clear();
      await ed.syncFromEngine();
    }

    async function syncTarget() {
      const obj = ed.selectedObjects()[0];
      if (editClip && obj && obj.clipPath) await InkEngine.run("setNodeTarget", "clip");
      else if (editMask && obj && obj.mask) await InkEngine.run("setNodeTarget", "mask");
      else await InkEngine.run("setNodeTarget", "object");
    }

    async function refreshNodeXY() {
      const list = await nodes();
      const ids = [...selectedNodes];
      if (!ids.length) return;
      const picked = list.filter((n) => selectedNodes.has(n.i));
      if (!picked.length) return;
      document.getElementById("node-x").value = picked[0].x.toFixed(2);
      document.getElementById("node-y").value = picked[0].y.toFixed(2);
      if (picked.length === 2) {
        document.getElementById("node-d").value = Math.hypot(picked[0].x - picked[1].x, picked[0].y - picked[1].y).toFixed(2);
      } else {
        document.getElementById("node-d").value = "";
      }
    }

    async function applyNodeXY() {
      const x = Number(document.getElementById("node-x").value);
      const y = Number(document.getElementById("node-y").value);
      const list = await nodes();
      const ids = selectedNodes.size ? [...selectedNodes] : [];
      if (!ids.length) return;
      await InkEngine.call("beginUndo");
      const first = list.find((n) => n.i === ids[0]);
      const dx = x - first.x, dy = y - first.y;
      for (const i of ids) {
        const n = list.find((item) => item.i === i);
        if (!n) continue;
        await InkEngine.call("moveNode", i, n.x + dx, n.y + dy);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function insertNode() {
      const list = await nodes();
      if (list.length < 2) return;
      const ids = selectedNodes.size ? [...selectedNodes].sort((a, b) => a - b) : [0];
      await InkEngine.call("beginUndo");
      if (ids.length >= 2) {
        for (let k = ids.length - 1; k >= 1; k--) {
          if (ids[k] === ids[k - 1] + 1) await InkEngine.run("insertNode", "", "", ids[k - 1], 0, 0);
        }
      } else {
        await InkEngine.run("insertNode", "", "", ids[0], 0, 0);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function deleteNodes() {
      const ids = [...selectedNodes].sort((a, b) => b - a);
      if (!ids.length) return;
      await InkEngine.call("beginUndo");
      for (const i of ids) await InkEngine.run("deleteNode", "", "", i);
      selectedNodes.clear();
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function joinNodes() {
      const ids = [...selectedNodes].sort((a, b) => a - b);
      if (ids.length < 2) return;
      await InkEngine.call("beginUndo");
      await InkEngine.run("joinNodes", "", "", ids[0], ids[ids.length - 1]);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function breakNodes() {
      const ids = [...selectedNodes];
      if (!ids.length) return;
      await InkEngine.call("beginUndo");
      for (const i of ids.sort((a, b) => b - a)) await InkEngine.run("breakNode", "", "", i);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function deleteSegment() {
      const ids = [...selectedNodes].sort((a, b) => a - b);
      if (ids.length < 2) return;
      await InkEngine.call("beginUndo");
      await InkEngine.run("deleteSegment", "", "", ids[0]);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function reversePath() {
      await InkEngine.call("beginUndo");
      await InkEngine.run("reversePath");
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    function colinear(ax, ay, bx, by, cx, cy) {
      const dx1 = bx - ax, dy1 = by - ay, dx2 = cx - bx, dy2 = cy - by;
      const n1 = Math.hypot(dx1, dy1) || 1, n2 = Math.hypot(dx2, dy2) || 1;
      return Math.abs(dx1 / n1 * dy2 / n2 - dy1 / n1 * dx2 / n2) < 0.08;
    }

    async function setNodeType(kind) {
      const list = await nodes();
      if (!list.length) return;
      await InkEngine.call("convertToPath");
      const targets = selectedNodes.size ? [...selectedNodes] : list.map((n) => n.i);
      await InkEngine.call("beginUndo");
      for (const i of targets) {
        nodeTypes[i] = kind;
        const n = list.find((item) => item.i === i);
        if (!n || kind === "cusp") continue;
        const prev = list.find((item) => item.i === i - 1);
        const next = list.find((item) => item.i === i + 1);
        if (!prev || !next) continue;
        const dx = next.x - prev.x, dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const inLen = kind === "symmetric" ? Math.hypot(n.x - prev.x, n.y - prev.y) / 3 : Math.hypot((n.x2 != null ? n.x2 : n.x) - n.x, (n.y2 != null ? n.y2 : n.y) - n.y) || len / 3;
        const outLen = kind === "symmetric" ? Math.hypot(next.x - n.x, next.y - n.y) / 3 : Math.hypot((n.x1 != null ? n.x1 : n.x) - n.x, (n.y1 != null ? n.y1 : n.y) - n.y) || len / 3;
        const useIn = kind === "auto" ? len / 3 : inLen;
        const useOut = kind === "auto" ? len / 3 : outLen;
        await InkEngine.call("moveHandle", i, 2, n.x - ux * useIn, n.y - uy * useIn);
        await InkEngine.call("moveHandle", i, 1, n.x + ux * useOut, n.y + uy * useOut);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function setSegment(kind) {
      const list = await nodes();
      if (list.length < 2) return;
      await InkEngine.call("beginUndo");
      const ids = selectedNodes.size ? [...selectedNodes].sort((a, b) => a - b) : [0];
      const starts = ids.length >= 2 ? ids.slice(0, -1) : ids;
      for (const i of starts) {
        const a = list[i];
        const b = list[Math.min(i + 1, list.length - 1)];
        if (!a || !b) continue;
        if (kind === "line") {
          if (b.type === "C" || b.type === "Q") {
            await InkEngine.call("moveHandle", i, 1, a.x, a.y);
            await InkEngine.call("moveHandle", b.i, 2, b.x, b.y);
          }
        } else {
          await InkEngine.call("moveHandle", i, 1, a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3);
          await InkEngine.call("moveHandle", b.i, 2, a.x + 2 * (b.x - a.x) / 3, a.y + 2 * (b.y - a.y) / 3);
        }
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    function inferType(n, list) {
      if (nodeTypes[n.i]) return nodeTypes[n.i];
      const prev = list.find((item) => item.i === n.i - 1);
      const next = list.find((item) => item.i === n.i + 1);
      if (n.x2 == null || !next || next.x1 == null) return "cusp";
      if (colinear(n.x2, n.y2, n.x, n.y, next.x1, next.y1)) {
        const lin = Math.hypot(n.x - n.x2, n.y - n.y2);
        const lout = Math.hypot(next.x1 - n.x, next.y1 - n.y);
        return Math.abs(lin - lout) < 0.6 ? "symmetric" : "smooth";
      }
      return "cusp";
    }

    function draw(overlay, svgEl, view, nodesCache) {
      const list = nodesCache || [];
      const selected = ed.selectedObjects()[0];
      if (selected && selected.pathEffect) {
        overlay.appendChild(svgEl("path", {
          d: selected.originalD || selected.d || "",
          fill: "none", stroke: "#0000ff", "stroke-opacity": 0.6, "stroke-width": 1 / view.scale,
        }));
      }
      if (list.length && selected && (selected.clipPath || selected.mask)) {
        const d = list.map((n, i) => {
          if (n.type === "C") return (i ? "C " : "M ") + (i ? n.x1 + " " + n.y1 + " " + n.x2 + " " + n.y2 + " " : "") + n.x + " " + n.y;
          return (i ? "L " : "M ") + n.x + " " + n.y;
        }).join(" ") + (list[list.length - 1] && list[list.length - 1].close ? " Z" : "");
        overlay.appendChild(svgEl("path", {
          d, fill: "none", stroke: "#00aa66", "stroke-width": 1.2 / view.scale,
        }));
      }
      list.forEach((n) => {
        if (showHandles && (n.type === "C" || n.type === "Q") && (selectedNodes.has(n.i) || selectedNodes.has(n.i - 1) || !selectedNodes.size)) {
          overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x1, y2: n.y1, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-handle": "1",
            cx: n.x1, cy: n.y1, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        }
        if (showHandles && n.type === "C" && (selectedNodes.has(n.i) || selectedNodes.has(n.i - 1) || !selectedNodes.size)) {
          overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x2, y2: n.y2, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-handle": "2",
            cx: n.x2, cy: n.y2, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        }
        const on = selectedNodes.has(n.i);
        const kind = inferType(n, list);
        const size = 8 / view.scale;
        if (kind === "smooth" || kind === "auto") {
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i,
            cx: n.x, cy: n.y, r: size / 2,
            fill: on ? "#2b6cb0" : "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
          }));
        } else if (kind === "symmetric") {
          overlay.appendChild(svgEl("rect", {
            class: "handle", "data-node": n.i,
            x: n.x - size / 2, y: n.y - size / 2, width: size, height: size,
            transform: `rotate(45 ${n.x} ${n.y})`,
            fill: on ? "#2b6cb0" : "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
          }));
        } else {
          overlay.appendChild(svgEl("rect", {
            class: "handle", "data-node": n.i,
            x: n.x - size / 2, y: n.y - size / 2, width: size, height: size,
            fill: on ? "#2b6cb0" : "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
          }));
        }
      });
    }

    function closestSegment(list, p) {
      let best = null;
      for (let i = 0; i < list.length - 1; i++) {
        const a = list[i], b = list[i + 1];
        if (b.type === "M") continue;
        const hit = InkSnap.distToSegment(p.x, p.y, a.x, a.y, b.x, b.y);
        if (!best || hit.d < best.d) best = { i, d: hit.d, x: hit.x, y: hit.y };
      }
      return best;
    }

    function hitNodeOrHandle(list, p) {
      const tol = 8 / ed.view.scale;
      for (const n of list) {
        if (n.x1 != null && Math.hypot(p.x - n.x1, p.y - n.y1) <= tol) return { node: n.i, handle: 1 };
        if (n.x2 != null && Math.hypot(p.x - n.x2, p.y - n.y2) <= tol) return { node: n.i, handle: 2 };
      }
      for (const n of list) {
        if (Math.hypot(p.x - n.x, p.y - n.y) <= tol) return { node: n.i };
      }
      return null;
    }

    async function onDown(ctx) {
      const { snapshot, preciseHit } = ctx;
      const p = ctx.raw || ctx.p;
      const listNow = await nodes();
      const hit = hitNodeOrHandle(listNow, p) || (ctx.data && ctx.data.node !== undefined ? { node: Number(ctx.data.node), handle: Number(ctx.data.handle || 0) } : null);
      if (hit) {
        const i = hit.node;
        const data = { node: i, handle: hit.handle || 0 };
        if (snapshot.shiftKey) {
          if (selectedNodes.has(i)) selectedNodes.delete(i);
          else selectedNodes.add(i);
        } else if (!selectedNodes.has(i)) {
          selectedNodes = new Set([i]);
        }
        sculptOrigin = { x: p.x, y: p.y, node: i, positions: null };
        ctx.setDrag({ kind: data.handle ? "handle" : "node", node: i, handle: Number(data.handle || 0), last: p, start: p });
        await InkEngine.call("beginUndo");
        ed.paint();
        refreshNodeXY();
        return true;
      }
      const list = await nodes();
      const seg = list.length ? closestSegment(list, p) : null;
      if (seg && seg.d < 8 / ed.view.scale) {
        ctx.setDrag({ kind: "segment", node: seg.i, start: p, last: p });
        await InkEngine.call("beginUndo");
        return true;
      }
      const id = preciseHit(p.x, p.y);
      if (id) {
        await InkEngine.call("select", id, snapshot.shiftKey ? 1 : 0);
        await InkEngine.call("convertToPath");
        const obj = ed.scene.find(id);
        if (editClip && obj && obj.clipPath) await InkEngine.run("setNodeTarget", "clip");
        else if (editMask && obj && obj.mask) await InkEngine.run("setNodeTarget", "mask");
        else await InkEngine.run("setNodeTarget", "object");
        selectedNodes.clear();
        await ed.syncFromEngine();
        return true;
      }
      ctx.setDrag({ kind: "node-rubber", start: p, current: p, add: snapshot.shiftKey });
      if (!snapshot.shiftKey) selectedNodes.clear();
      ed.paint();
      return true;
    }

    async function onMove(ctx) {
      const { drag, evt } = ctx;
      const p = ctx.p;
      if (!drag) return false;
      if (drag.kind === "node") {
        const list = await nodes();
        const movers = selectedNodes.size ? [...selectedNodes] : [drag.node];
        if (evt.altKey && movers.length > 1) {
          if (!drag.sculptBase) {
            drag.sculptBase = list.map((n) => ({ i: n.i, x: n.x, y: n.y }));
            drag.sculptGrab = drag.sculptBase.find((n) => n.i === drag.node) || drag.sculptBase[0];
            drag.sculptFar = Math.max(...movers.map((i) => {
              const n = drag.sculptBase.find((item) => item.i === i);
              return n ? Math.hypot(n.x - drag.sculptGrab.x, n.y - drag.sculptGrab.y) : 0;
            }), 1);
          }
          const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
          for (const i of movers) {
            const base = drag.sculptBase.find((n) => n.i === i);
            if (!base) continue;
            const dist = Math.hypot(base.x - drag.sculptGrab.x, base.y - drag.sculptGrab.y);
            const frac = 0.5 + 0.5 * Math.cos(Math.PI * dist / drag.sculptFar);
            await InkEngine.call("moveNode", i, base.x + dx * frac, base.y + dy * frac);
          }
        } else {
          const dx = p.x - (drag.last ? drag.last.x : p.x);
          const dy = p.y - (drag.last ? drag.last.y : p.y);
          for (const i of movers) {
            const n = list.find((item) => item.i === i);
            if (!n) continue;
            let x = n.x + dx, y = n.y + dy;
            if (evt.ctrlKey) {
              if (Math.abs(dx) > Math.abs(dy)) y = n.y;
              else x = n.x;
            }
            await InkEngine.call("moveNode", i, x, y);
          }
        }
        drag.last = p;
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "handle") {
        const list = await nodes();
        const n = list.find((item) => item.i === drag.node) || list.find((item) => item.i === drag.node);
        await InkEngine.call("moveHandle", drag.node, drag.handle, p.x, p.y);
        const host = drag.handle === 1 ? list.find((item) => item.i === drag.node) : list.find((item) => item.i === drag.node);
        const node = list.find((item) => item.i === (drag.handle === 1 ? drag.node : drag.node));
        const kind = nodeTypes[drag.handle === 1 ? drag.node : drag.node] || (node && inferType(node, list));
        if ((kind === "smooth" || kind === "symmetric" || kind === "auto") && node) {
          const vx = p.x - node.x, vy = p.y - node.y;
          const len = Math.hypot(vx, vy) || 1;
          if (drag.handle === 1) {
            const otherLen = kind === "symmetric" ? len : Math.hypot((node.x2 || node.x) - node.x, (node.y2 || node.y) - node.y);
            await InkEngine.call("moveHandle", drag.node, 2, node.x - vx / len * otherLen, node.y - vy / len * otherLen);
          } else {
            const next = list.find((item) => item.i === drag.node + 1);
            const otherLen = kind === "symmetric" ? len : (next ? Math.hypot((next.x1 || next.x) - next.x, (next.y1 || next.y) - next.y) : len);
            if (next) await InkEngine.call("moveHandle", drag.node, 1, node.x - vx / len * otherLen, node.y - vy / len * otherLen);
          }
        }
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "segment") {
        const list = await nodes();
        const a = list[drag.node];
        const b = list[drag.node + 1];
        if (!a || !b) return true;
        if (b.type !== "C") {
          await InkEngine.call("moveHandle", a.i, 1, a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3);
          await InkEngine.call("moveHandle", b.i, 2, a.x + 2 * (b.x - a.x) / 3, a.y + 2 * (b.y - a.y) / 3);
        }
        const dx = p.x - drag.last.x, dy = p.y - drag.last.y;
        const fresh = await nodes();
        const a2 = fresh[drag.node], b2 = fresh[drag.node + 1];
        if (a2 && b2) {
          await InkEngine.call("moveHandle", a2.i, 1, (a2.x1 != null ? a2.x1 : a2.x) + dx, (a2.y1 != null ? a2.y1 : a2.y) + dy);
          await InkEngine.call("moveHandle", b2.i, 2, (b2.x2 != null ? b2.x2 : b2.x) + dx, (b2.y2 != null ? b2.y2 : b2.y) + dy);
        }
        drag.last = p;
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "node-rubber") {
        drag.current = p;
        ed.paint();
        return true;
      }
      return false;
    }

    async function onUp(ctx) {
      const { drag } = ctx;
      if (!drag) return false;
      if (drag.kind === "node-rubber") {
        const list = await nodes();
        const x0 = Math.min(drag.start.x, drag.current.x), y0 = Math.min(drag.start.y, drag.current.y);
        const x1 = Math.max(drag.start.x, drag.current.x), y1 = Math.max(drag.start.y, drag.current.y);
        list.forEach((n) => {
          if (n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1) selectedNodes.add(n.i);
        });
        ed.paint();
        refreshNodeXY();
        return true;
      }
      return drag.kind === "node" || drag.kind === "handle" || drag.kind === "segment";
    }

    async function onDblClick(p) {
      const list = await nodes();
      if (!list.length) {
        const id = ed.preciseHit(p.x, p.y);
        if (id) {
          await InkEngine.call("select", id, 0);
          await InkEngine.call("convertToPath");
          await ed.syncFromEngine();
        }
        return true;
      }
      const seg = closestSegment(list, p);
      if (seg && seg.d < 10 / ed.view.scale) {
        await InkEngine.call("beginUndo");
        await InkEngine.run("insertNode", "", "", seg.i, seg.x, seg.y);
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
        return true;
      }
      return false;
    }

    global.addEventListener("keydown", async (evt) => {
      if (evt.target && evt.target.matches && evt.target.matches("input, textarea, select")) return;
      const active = document.querySelector(".tool.active");
      if (!active || active.dataset.tool !== "node") return;
      if (evt.key === "Escape") {
        if (selectedNodes.size) selectedNodes.clear();
        else await InkEngine.call("clearSelection");
        await ed.syncFromEngine();
      }
      if ((evt.ctrlKey || evt.metaKey) && evt.altKey && evt.key.toLowerCase() === "a") {
        evt.preventDefault();
        const list = await nodes();
        selectedNodes = new Set(list.map((n) => n.i));
        ed.paint();
      }
      if (evt.key === "Tab") {
        evt.preventDefault();
        const list = await nodes();
        if (!list.length) return;
        const cur = selectedNodes.size ? Math.max(...selectedNodes) : -1;
        const next = (cur + (evt.shiftKey ? -1 : 1) + list.length) % list.length;
        selectedNodes = new Set([next]);
        ed.paint();
        refreshNodeXY();
      }
      if (evt.key === "Delete" || evt.key === "Backspace") {
        if (selectedNodes.size) {
          evt.preventDefault();
          evt.stopPropagation();
          await deleteNodes();
        }
      }
      const step = evt.shiftKey ? 20 : (evt.altKey ? 0.2 : 2);
      const move = async (dx, dy) => {
        if (!selectedNodes.size) return;
        const list = await nodes();
        await InkEngine.call("beginUndo");
        for (const i of selectedNodes) {
          const n = list.find((item) => item.i === i);
          if (n) await InkEngine.call("moveNode", i, n.x + dx, n.y + dy);
        }
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      };
      if (evt.key === "ArrowLeft") { evt.preventDefault(); await move(-step, 0); }
      if (evt.key === "ArrowRight") { evt.preventDefault(); await move(step, 0); }
      if (evt.key === "ArrowUp") { evt.preventDefault(); await move(0, -step); }
      if (evt.key === "ArrowDown") { evt.preventDefault(); await move(0, step); }
    }, true);

    global.addEventListener("ink-sync", refreshToolbar);
    document.getElementById("toolbox").addEventListener("click", () => setTimeout(refreshToolbar, 0));
    global.InkNode = { draw, onDown, onMove, onUp, onDblClick, refreshToolbar, syncTarget, selectedNodes: () => selectedNodes };
    refreshToolbar();
  });
})(window);
