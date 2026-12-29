/* Node tool. Follows Inkscape 1.2 node toolbar actions:
 * insert, delete, cusp/smooth/symmetric, segment line/curve, node drag.
 * Source: src/ui/tools/node-tool.cpp, src/ui/toolbar/node-toolbar.cpp
 */
(function (global) {
  function ready(fn) {
    if (global.InkEditor) fn();
    else global.addEventListener("ink-ready", fn, { once: true });
  }

  ready(() => {
    const ed = global.InkEditor;
    let selectedNodes = new Set();

    function ensureToolbar() {
      let bar = document.getElementById("node-toolbar");
      if (bar) return bar;
      bar = document.createElement("span");
      bar.id = "node-toolbar";
      bar.className = "tool-opt";
      bar.innerHTML = [
        '<button type="button" id="node-insert" title="Insert node">Insert</button>',
        '<button type="button" id="node-delete" title="Delete node">Delete</button>',
        '<button type="button" id="node-cusp" title="Make cusp">Cusp</button>',
        '<button type="button" id="node-smooth" title="Make smooth">Smooth</button>',
        '<button type="button" id="node-symm" title="Make symmetric">Symmetric</button>',
        '<button type="button" id="node-line" title="Segment to line">Line</button>',
        '<button type="button" id="node-curve" title="Segment to curve">Curve</button>',
      ].join(" ");
      document.getElementById("tool-controls").appendChild(bar);
      document.getElementById("node-insert").onclick = insertNode;
      document.getElementById("node-delete").onclick = deleteNodes;
      document.getElementById("node-cusp").onclick = () => setNodeType("cusp");
      document.getElementById("node-smooth").onclick = () => setNodeType("smooth");
      document.getElementById("node-symm").onclick = () => setNodeType("symmetric");
      document.getElementById("node-line").onclick = () => setSegment("line");
      document.getElementById("node-curve").onclick = () => setSegment("curve");
      return bar;
    }

    function refreshToolbar() {
      const bar = ensureToolbar();
      const active = document.querySelector(".tool.active");
      bar.hidden = !active || active.dataset.tool !== "node";
    }

    async function nodes() {
      return InkEngine.nodes();
    }

    async function insertNode() {
      const list = await nodes();
      if (list.length < 2) return;
      const i = selectedNodes.size ? Math.min(...selectedNodes) : 0;
      const a = list[i];
      const b = list[Math.min(i + 1, list.length - 1)];
      await InkEngine.call("beginUndo");
      await InkEngine.run("insertNode", "", "", i, (a.x + b.x) / 2, (a.y + b.y) / 2);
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

    async function setNodeType(kind) {
      const list = await nodes();
      if (!list.length) return;
      await InkEngine.call("convertToPath");
      const obj = ed.selectedObjects()[0];
      if (!obj) return;
      // Keep the path; smooth/symmetric adjust neighbouring handles toward colinearity.
      const targets = selectedNodes.size ? [...selectedNodes] : list.map((n) => n.i);
      await InkEngine.call("beginUndo");
      for (const i of targets) {
        const n = list.find((item) => item.i === i);
        if (!n) continue;
        if (kind === "cusp") continue;
        const prev = list.find((item) => item.i === i - 1);
        const next = list.find((item) => item.i === i + 1);
        if (kind === "smooth" || kind === "symmetric") {
          if (prev && n.x1 != null) {
            const dx = n.x - prev.x, dy = n.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            await InkEngine.call("moveHandle", i, 2, n.x - dx / len * (kind === "symmetric" ? len / 3 : Math.hypot((n.x2 || n.x) - n.x, (n.y2 || n.y) - n.y)), n.y - dy / len * (kind === "symmetric" ? len / 3 : Math.hypot((n.x2 || n.x) - n.x, (n.y2 || n.y) - n.y)));
          }
          if (next && next.x1 != null) {
            const dx = next.x - n.x, dy = next.y - n.y;
            const len = Math.hypot(dx, dy) || 1;
            await InkEngine.call("moveHandle", i, 1, n.x + dx / len * (len / 3), n.y + dy / len * (len / 3));
          }
        }
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function setSegment(kind) {
      const list = await nodes();
      if (list.length < 2) return;
      await InkEngine.call("beginUndo");
      const i = selectedNodes.size ? Math.min(...selectedNodes) : 0;
      const a = list[i];
      const b = list[Math.min(i + 1, list.length - 1)];
      if (kind === "line") {
        if (b.type === "C" || b.type === "Q") {
          await InkEngine.call("moveHandle", i, 1, a.x, a.y);
          await InkEngine.call("moveHandle", b.i, 2, b.x, b.y);
        }
      } else {
        await InkEngine.call("moveHandle", i, 1, a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3);
        await InkEngine.call("moveHandle", b.i, 2, a.x + 2 * (b.x - a.x) / 3, a.y + 2 * (b.y - a.y) / 3);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    function draw(overlay, svgEl, view, nodesCache) {
      (nodesCache || []).forEach((n) => {
        if (n.type === "C" || n.type === "Q") {
          overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x1, y2: n.y1, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-handle": "1",
            cx: n.x1, cy: n.y1, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        }
        if (n.type === "C") {
          overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x2, y2: n.y2, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-handle": "2",
            cx: n.x2, cy: n.y2, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        }
        const on = selectedNodes.has(n.i);
        overlay.appendChild(svgEl("rect", {
          class: "handle", "data-node": n.i,
          x: n.x - 4 / view.scale, y: n.y - 4 / view.scale,
          width: 8 / view.scale, height: 8 / view.scale,
          fill: on ? "#2b6cb0" : "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
        }));
      });
    }

    async function onDown(ctx) {
      const { data, p, snapshot, preciseHit } = ctx;
      if (data.node !== undefined) {
        const i = Number(data.node);
        if (snapshot.shiftKey) {
          if (selectedNodes.has(i)) selectedNodes.delete(i);
          else selectedNodes.add(i);
        } else if (!selectedNodes.has(i)) {
          selectedNodes = new Set([i]);
        }
        ctx.setDrag({ kind: data.handle ? "handle" : "node", node: i, handle: Number(data.handle || 0), last: p });
        await InkEngine.call("beginUndo");
        ed.paint();
        return true;
      }
      const id = preciseHit(p.x, p.y);
      if (id) {
        await InkEngine.call("select", id, snapshot.shiftKey ? 1 : 0);
        await InkEngine.call("convertToPath");
        selectedNodes.clear();
        await ed.syncFromEngine();
      }
      return true;
    }

    async function onMove(ctx) {
      const { drag, p } = ctx;
      if (!drag) return false;
      if (drag.kind === "node") {
        const dx = p.x - (drag.last ? drag.last.x : p.x);
        const dy = p.y - (drag.last ? drag.last.y : p.y);
        const list = await nodes();
        const movers = selectedNodes.size ? [...selectedNodes] : [drag.node];
        for (const i of movers) {
          const n = list.find((item) => item.i === i);
          if (!n) continue;
          await InkEngine.call("moveNode", i, n.x + dx, n.y + dy);
        }
        drag.last = p;
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "handle") {
        await InkEngine.call("moveHandle", drag.node, drag.handle, p.x, p.y);
        await ed.syncFromEngine();
        return true;
      }
      return false;
    }

    global.addEventListener("ink-sync", refreshToolbar);
    document.getElementById("toolbox").addEventListener("click", () => setTimeout(refreshToolbar, 0));
    global.InkNode = { draw, onDown, onMove, refreshToolbar };
    refreshToolbar();
  });
})(window);
