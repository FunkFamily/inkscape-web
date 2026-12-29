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
    function nodeKey(n) { return (n && n.id ? n.id : "") + ":" + (n && n.i != null ? n.i : n); }
    function selectedExport() {
      const out = new Set(selectedNodes);
      selectedNodes.forEach((key) => {
        const i = Number(String(key).split(":").pop());
        if (Number.isFinite(i)) out.add(i);
      });
      return out;
    }
    function findSelected(list, key) {
      if (typeof key === "number") return list.find((n) => n.i === key);
      const parts = String(key).split(":");
      const i = Number(parts.pop());
      const id = parts.join(":");
      return list.find((n) => n.i === i && (!id || !n.id || n.id === id));
    }
    async function moveNodeOn(n, x, y) {
      if (n && n.id) await InkEngine.run("moveNodeOn", n.id, "", n.i, x, y);
      else if (n) await InkEngine.call("moveNode", n.i, x, y);
    }
    async function moveHandleOn(n, handle, x, y) {
      if (n && n.id) await InkEngine.run("moveHandleOn", n.id, "", n.i, handle, x, y);
      else if (n) await InkEngine.call("moveHandle", n.i, handle, x, y);
    }
    let showHandles = true;
    let showTransform = false;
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
        '<button type="button" id="node-insert-left" title="Add node to Left">Left</button>',
        '<button type="button" id="node-insert-right" title="Add node to Right">Right</button>',
        '<button type="button" id="node-insert-top" title="Add node to Top">Top</button>',
        '<button type="button" id="node-insert-bottom" title="Add node to Bottom">Bottom</button>',
        '<button type="button" id="node-delete" title="Delete selected nodes">Delete</button>',
        '<button type="button" id="node-join" title="Join selected nodes">Join</button>',
        '<button type="button" id="node-simplify" title="Simplify selected paths">Simplify</button>',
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
        '<button type="button" id="node-stroke-path" title="Convert stroke to path">Stroke to path</button>',
        'X <input type="number" id="node-x" step="0.1"> Y <input type="number" id="node-y" step="0.1">',
        'D <input type="number" id="node-d" step="0.1" readonly>',
        '<label class="check" title="Show Bezier handles of selected nodes"><input type="checkbox" id="node-handles" checked> Handles</label>',
        '<label class="check" title="Show transformation handles for selected nodes"><input type="checkbox" id="node-transform"> Transform</label>',
        '<label class="check" title="Edit clipping paths"><input type="checkbox" id="node-clip" checked> Clip</label>',
        '<label class="check" title="Edit masks"><input type="checkbox" id="node-mask" checked> Mask</label>',
        '<button type="button" id="node-edit-clip" title="Edit the clipping path of the selection">Edit clip</button>',
        '<button type="button" id="node-edit-mask" title="Edit the mask of the selection">Edit mask</button>',
        '<button type="button" id="node-edit-object" title="Edit the object path">Edit object</button>',
      ].join(" ");
      document.getElementById("tool-controls").appendChild(bar);
      document.getElementById("node-insert").onclick = insertNode;
      document.getElementById("node-insert-left").onclick = () => insertToward("left");
      document.getElementById("node-insert-right").onclick = () => insertToward("right");
      document.getElementById("node-insert-top").onclick = () => insertToward("top");
      document.getElementById("node-insert-bottom").onclick = () => insertToward("bottom");
      document.getElementById("node-delete").onclick = deleteNodes;
      document.getElementById("node-join").onclick = joinNodes;
      document.getElementById("node-simplify").onclick = simplifyPath;
      document.getElementById("node-break").onclick = breakNodes;
      document.getElementById("node-joinseg").onclick = joinSegment;
      document.getElementById("node-handles").onchange = (evt) => { showHandles = evt.target.checked; ed.paint(); };
      document.getElementById("node-transform").onchange = (evt) => { showTransform = evt.target.checked; ed.paint(); };
      document.getElementById("node-stroke-path").onclick = strokeToPath;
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
      const picked = list.filter((n) => selectedNodes.has(nodeKey(n)) || selectedNodes.has(n.i));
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
      const first = findSelected(list, ids[0]);
      if (!first) return;
      const dx = x - first.x, dy = y - first.y;
      for (const key of ids) {
        const n = findSelected(list, key);
        if (!n) continue;
        await moveNodeOn(n, n.x + dx, n.y + dy);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function insertNode() {
      const list = await nodes();
      if (list.length < 2) return;
      const picked = selectedNodes.size ? [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean) : [list[0]];
      await InkEngine.call("beginUndo");
      const byPath = {};
      picked.forEach((n) => { (byPath[n.id || ""] ||= []).push(n.i); });
      for (const [id, idxs] of Object.entries(byPath)) {
        idxs.sort((a, b) => a - b);
        if (idxs.length >= 2) {
          for (let k = idxs.length - 1; k >= 1; k--) {
            if (idxs[k] === idxs[k - 1] + 1) await InkEngine.run("insertNode", id, "", idxs[k - 1], 0, 0);
          }
        } else {
          await InkEngine.run("insertNode", id, "", idxs[0], 0, 0);
        }
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function insertToward(dir) {
      const list = await nodes();
      const picked = selectedNodes.size ? [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean) : [];
      if (picked.length !== 1) return insertNode();
      const n = picked[0];
      const prev = list.find((item) => item.id === n.id && item.i === n.i - 1);
      const next = list.find((item) => item.id === n.id && item.i === n.i + 1 && item.type !== "M");
      const score = (other) => {
        if (!other) return -Infinity;
        if (dir === "left") return n.x - other.x;
        if (dir === "right") return other.x - n.x;
        if (dir === "top") return n.y - other.y;
        return other.y - n.y;
      };
      const usePrev = score(prev) >= score(next);
      const a = usePrev ? prev : n;
      if (!a) return;
      await InkEngine.call("beginUndo");
      await InkEngine.run("insertNode", n.id || "", "", a.i, 0, 0);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function simplifyPath() {
      const list = await nodes();
      if (list.length < 3) return;
      const keep = list.filter((n, i) => {
        if (i === 0 || i === list.length - 1 || n.type === "M") return true;
        const prev = list[i - 1], next = list[i + 1];
        if (!prev || !next || prev.id !== n.id || next.id !== n.id || next.type === "M") return true;
        const hit = InkSnap.distToSegment(n.x, n.y, prev.x, prev.y, next.x, next.y);
        return hit.d > 0.8;
      });
      if (keep.length === list.length) return;
      await InkEngine.call("beginUndo");
      await writePath(list[0].id, keep.map((n, i) => ({ ...n, type: i === 0 || n.type === "M" ? "M" : (n.type === "C" || n.type === "Q" ? n.type : "L") })));
      await InkEngine.call("endUndo");
      selectedNodes.clear();
      await ed.syncFromEngine();
    }

    async function strokeToPath() {
      const obj = ed.selectedObjects()[0];
      if (!obj) return;
      const list = await nodes();
      if (list.length < 2) return;
      const svg = await InkEngine.saveSvg();
      const sw = /stroke-width[=:]"?([0-9.]+)/.exec(svg);
      const w = (sw ? Number(sw[1]) : (obj.strokeWidth || 1)) / 2;
      const a = list[0], b = list[list.length - 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len * w, ny = dx / len * w;
      const d = "M " + (a.x + nx) + " " + (a.y + ny) + " L " + (b.x + nx) + " " + (b.y + ny) + " L " + (b.x - nx) + " " + (b.y - ny) + " L " + (a.x - nx) + " " + (a.y - ny) + " Z";
      await InkEngine.call("beginUndo");
      await InkEngine.run("setPath", d);
      await InkEngine.call("setFill", obj.stroke || "#000");
      await InkEngine.call("setStroke", "none");
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function deleteNodes() {
      const list = await nodes();
      const picked = [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean)
        .sort((a, b) => b.i - a.i);
      if (!picked.length) return;
      await InkEngine.call("beginUndo");
      for (const n of picked) await InkEngine.run("deleteNode", n.id || "", "", n.i);
      selectedNodes.clear();
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    function isEndNode(list, n) {
      const same = list.filter((item) => item.id === n.id);
      const idx = same.findIndex((item) => item.i === n.i);
      if (idx < 0) return false;
      const next = same[idx + 1];
      return idx === 0 || n.type === "M" || !next || next.type === "M" || n.close;
    }

    function nodesToD(list) {
      let d = "";
      list.forEach((n, i) => {
        if (i === 0 || n.type === "M") d += "M " + n.x + " " + n.y + " ";
        else if (n.type === "C") d += "C " + n.x1 + " " + n.y1 + " " + n.x2 + " " + n.y2 + " " + n.x + " " + n.y + " ";
        else if (n.type === "Q") d += "Q " + n.x1 + " " + n.y1 + " " + n.x + " " + n.y + " ";
        else d += "L " + n.x + " " + n.y + " ";
        if (n.close) d += "Z ";
      });
      return d.trim();
    }

    async function writePath(id, list) {
      const sel = (ed.state() && ed.state().selection) || [];
      await InkEngine.call("select", id, 0);
      await InkEngine.run("setPath", nodesToD(list.filter((n) => n.id === id)));
      if (sel.length) await InkEngine.call("select", sel.join(","), 0);
    }

    async function joinNodes() {
      const list = await nodes();
      const picked = [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean)
        .sort((a, b) => a.i - b.i);
      if (picked.length < 2 || picked[0].id !== picked[picked.length - 1].id) return;
      if (!isEndNode(list, picked[0]) || !isEndNode(list, picked[picked.length - 1])) return;
      const a = picked[0], b = picked[picked.length - 1];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const path = list.filter((n) => n.id === a.id).map((n) => ({ ...n }));
      const ia = path.findIndex((n) => n.i === a.i);
      const ib = path.findIndex((n) => n.i === b.i);
      path[ia].x = mx; path[ia].y = my;
      if ((a.type === "M" && (b.close || ib === path.length - 1)) || (b.type === "M" && (a.close || ia === path.length - 1))) {
        path[ib].x = mx; path[ib].y = my;
        path[Math.max(ia, ib)].close = true;
      } else {
        path.splice(ib, 1);
        if (path[ib] && path[ib].type === "M") path[ib].type = "L";
        if (path[ia] && path[ia].type === "M" && ia > 0) path[ia].type = "L";
      }
      await InkEngine.call("beginUndo");
      await writePath(a.id, path);
      await InkEngine.call("endUndo");
      selectedNodes.clear();
      await ed.syncFromEngine();
    }

    async function joinSegment() {
      const list = await nodes();
      const picked = [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean)
        .sort((a, b) => a.i - b.i);
      if (picked.length < 2 || picked[0].id !== picked[picked.length - 1].id) return;
      if (!isEndNode(list, picked[0]) || !isEndNode(list, picked[picked.length - 1])) return;
      const a = picked[0], b = picked[picked.length - 1];
      const path = list.filter((n) => n.id === a.id).map((n) => ({ ...n }));
      const ia = path.findIndex((n) => n.i === a.i);
      const ib = path.findIndex((n) => n.i === b.i);
      if ((a.type === "M" && ib === path.length - 1) || (b.type === "M" && ia === path.length - 1)) {
        path[path.length - 1].close = true;
      } else if (path[ib] && path[ib].type === "M") {
        path[ib].type = "L";
      } else if (path[ia] && path[ia].type === "M") {
        path[ia].type = "L";
      }
      await InkEngine.call("beginUndo");
      await writePath(a.id, path);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function breakNodes() {
      const list = await nodes();
      const picked = [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean)
        .sort((a, b) => b.i - a.i);
      if (!picked.length) return;
      await InkEngine.call("beginUndo");
      for (const n of picked) await InkEngine.run("breakNode", n.id || "", "", n.i);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function deleteSegment() {
      const list = await nodes();
      const picked = [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean)
        .sort((a, b) => a.i - b.i);
      if (picked.length < 2) return;
      await InkEngine.call("beginUndo");
      await InkEngine.run("deleteSegment", picked[0].id || "", "", picked[0].i);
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
      const targets = selectedNodes.size ? [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean) : list;
      await InkEngine.call("beginUndo");
      for (const n of targets) {
        nodeTypes[nodeKey(n)] = kind;
        if (!n || kind === "cusp") continue;
        const prev = list.find((item) => item.id === n.id && item.i === n.i - 1);
        const next = list.find((item) => item.id === n.id && item.i === n.i + 1);
        if (!prev || !next) continue;
        const dx = next.x - prev.x, dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const inLen = kind === "symmetric" ? Math.hypot(n.x - prev.x, n.y - prev.y) / 3 : Math.hypot((n.x2 != null ? n.x2 : n.x) - n.x, (n.y2 != null ? n.y2 : n.y) - n.y) || len / 3;
        const outHandle = next.x1 != null ? next : n;
        const outLen = kind === "symmetric" ? Math.hypot(next.x - n.x, next.y - n.y) / 3 : Math.hypot((outHandle.x1 != null ? outHandle.x1 : n.x) - n.x, (outHandle.y1 != null ? outHandle.y1 : n.y) - n.y) || len / 3;
        const useIn = kind === "auto" ? len / 3 : inLen;
        const useOut = kind === "auto" ? len / 3 : outLen;
        await moveHandleOn(n, 2, n.x - ux * useIn, n.y - uy * useIn);
        await moveHandleOn(n, 1, n.x + ux * useOut, n.y + uy * useOut);
      }
      await InkEngine.call("endUndo");
      await persistNodeTypes();
      await ed.syncFromEngine();
    }

    async function setSegment(kind) {
      const list = await nodes();
      if (list.length < 2) return;
      await InkEngine.call("beginUndo");
      const picked = selectedNodes.size ? [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean) : [list[0]];
      const starts = picked.length >= 2 ? picked.slice(0, -1) : picked;
      for (const a of starts) {
        const b = list.find((item) => item.id === a.id && item.i === a.i + 1);
        if (!a || !b) continue;
        if (kind === "line") {
          if (b.type === "C" || b.type === "Q") {
            await moveHandleOn(a, 1, a.x, a.y);
            await moveHandleOn(b, 2, b.x, b.y);
          }
        } else {
          await moveHandleOn(a, 1, a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3);
          await moveHandleOn(b, 2, a.x + 2 * (b.x - a.x) / 3, a.y + 2 * (b.y - a.y) / 3);
        }
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function persistNodeTypes() {
      const list = await nodes();
      const ids = [...new Set(list.map((n) => n.id))];
      for (const id of ids) {
        const types = list.filter((n) => n.id === id).map((n) => {
          const kind = nodeTypes[nodeKey(n)] || inferType(n, list);
          return kind === "smooth" ? "s" : kind === "symmetric" ? "y" : kind === "auto" ? "a" : "c";
        }).join("");
        const sel = (ed.state() && ed.state().selection) || [];
        await InkEngine.call("select", id, 0);
        await InkEngine.run("setAttr", "sodipodi:nodetypes", types);
        if (sel.length) await InkEngine.call("select", sel.join(","), 0);
      }
    }

    function inferType(n, list) {
      if (nodeTypes[nodeKey(n)] || nodeTypes[n.i]) return nodeTypes[nodeKey(n)] || nodeTypes[n.i];
      const prev = list.find((item) => item.id === n.id && item.i === n.i - 1);
      const next = list.find((item) => item.id === n.id && item.i === n.i + 1);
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
      if (showTransform && selectedNodes.size) {
        const picked = list.filter((n) => selectedNodes.has(nodeKey(n)) || selectedNodes.has(n.i));
        if (picked.length) {
          const xs = picked.map((n) => n.x), ys = picked.map((n) => n.y);
          const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
          overlay.appendChild(svgEl("rect", {
            x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0),
            fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
          }));
        }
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
        const next = list.find((item) => item.id === n.id && item.i === n.i + 1);
        const show = selectedNodes.has(nodeKey(n)) || selectedNodes.has(n.i) || (next && (selectedNodes.has(nodeKey(next)) || selectedNodes.has(next.i))) || !selectedNodes.size;
        if (showHandles && next && (next.type === "C" || next.type === "Q") && show) {
          overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: next.x1, y2: next.y1, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-id": n.id || "", "data-handle": "1",
            cx: next.x1, cy: next.y1, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        }
        if (showHandles && n.type === "C" && show) {
          overlay.appendChild(svgEl("line", { x1: n.x, y1: n.y, x2: n.x2, y2: n.y2, stroke: "#2b6cb0", "stroke-width": 1 / view.scale }));
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-id": n.id || "", "data-handle": "2",
            cx: n.x2, cy: n.y2, r: 4 / view.scale, fill: "#fff", stroke: "#2b6cb0",
          }));
        }
        const on = selectedNodes.has(nodeKey(n)) || selectedNodes.has(n.i);
        const kind = inferType(n, list);
        const size = 8 / view.scale;
        if (kind === "smooth" || kind === "auto") {
          overlay.appendChild(svgEl("circle", {
            class: "handle", "data-node": n.i, "data-id": n.id || "",
            cx: n.x, cy: n.y, r: size / 2,
            fill: on ? "#2b6cb0" : "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
          }));
        } else if (kind === "symmetric") {
          overlay.appendChild(svgEl("rect", {
            class: "handle", "data-node": n.i, "data-id": n.id || "",
            x: n.x - size / 2, y: n.y - size / 2, width: size, height: size,
            transform: `rotate(45 ${n.x} ${n.y})`,
            fill: on ? "#2b6cb0" : "#f6c453", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
          }));
        } else {
          overlay.appendChild(svgEl("rect", {
            class: "handle", "data-node": n.i, "data-id": n.id || "",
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
        if (!a || !b || a.id !== b.id || b.type === "M") continue;
        const samples = [];
        if (b.type === "C" && b.x1 != null) {
          for (let s = 0; s <= 12; s++) {
            const t = s / 12, u = 1 - t;
            samples.push({
              x: u * u * u * a.x + 3 * u * u * t * b.x1 + 3 * u * t * t * b.x2 + t * t * t * b.x,
              y: u * u * u * a.y + 3 * u * u * t * b.y1 + 3 * u * t * t * b.y2 + t * t * t * b.y,
            });
          }
        } else {
          samples.push({ x: a.x, y: a.y }, { x: b.x, y: b.y });
        }
        for (let s = 1; s < samples.length; s++) {
          const hit = InkSnap.distToSegment(p.x, p.y, samples[s - 1].x, samples[s - 1].y, samples[s].x, samples[s].y);
          if (!best || hit.d < best.d) best = { i: a.i, id: a.id, d: hit.d, x: hit.x, y: hit.y };
        }
      }
      return best;
    }

    function hitNodeOrHandle(list, p) {
      const tol = 8 / ed.view.scale;
      for (const n of list) {
        const next = list.find((item) => item.id === n.id && item.i === n.i + 1);
        if (next && next.x1 != null && Math.hypot(p.x - next.x1, p.y - next.y1) <= tol) return { id: n.id, node: n.i, handle: 1 };
        if (n.x2 != null && Math.hypot(p.x - n.x2, p.y - n.y2) <= tol) return { id: n.id, node: n.i, handle: 2 };
      }
      for (const n of list) {
        if (Math.hypot(p.x - n.x, p.y - n.y) <= tol) return { id: n.id, node: n.i };
      }
      return null;
    }

    async function onDown(ctx) {
      const { snapshot, preciseHit } = ctx;
      const p = ctx.raw || ctx.p;
      const listNow = await nodes();
      const hit = hitNodeOrHandle(listNow, p) || (ctx.data && ctx.data.node !== undefined ? { id: ctx.data.id, node: Number(ctx.data.node), handle: Number(ctx.data.handle || 0) } : null);
      if (hit) {
        const i = hit.node;
        const key = (hit.id || "") + ":" + i;
        const data = { node: i, handle: hit.handle || 0, id: hit.id };
        if (snapshot.shiftKey) {
          if (selectedNodes.has(key) || selectedNodes.has(i)) { selectedNodes.delete(key); selectedNodes.delete(i); }
          else selectedNodes.add(key);
        } else if (!selectedNodes.has(key) && !selectedNodes.has(i)) {
          selectedNodes = new Set([key]);
        }
        sculptOrigin = { x: p.x, y: p.y, node: i, id: hit.id, positions: null };
        ctx.setDrag({ kind: data.handle ? "handle" : "node", node: i, id: hit.id, handle: Number(data.handle || 0), last: p, start: p });
        await InkEngine.call("beginUndo");
        ed.paint();
        refreshNodeXY();
        return true;
      }
      const list = await nodes();
      const seg = list.length ? closestSegment(list, p) : null;
      if (seg && seg.d < 8 / ed.view.scale) {
        ctx.setDrag({ kind: "segment", node: seg.i, id: seg.id, start: p, last: p });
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
        const movers = selectedNodes.size ? [...selectedNodes].map((key) => findSelected(list, key)).filter(Boolean) : [list.find((n) => n.i === drag.node && (!drag.id || n.id === drag.id))].filter(Boolean);
        if (evt.altKey && movers.length > 1) {
          if (!drag.sculptBase) {
            drag.sculptBase = list.map((n) => ({ id: n.id, i: n.i, x: n.x, y: n.y, x1: n.x1, y1: n.y1, x2: n.x2, y2: n.y2 }));
            drag.sculptGrab = drag.sculptBase.find((n) => n.i === drag.node && (!drag.id || n.id === drag.id)) || drag.sculptBase[0];
            drag.sculptFar = Math.max(...movers.map((n) => Math.hypot(n.x - drag.sculptGrab.x, n.y - drag.sculptGrab.y)), 1);
          }
          const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
          for (const n of movers) {
            const base = drag.sculptBase.find((item) => item.i === n.i && item.id === n.id);
            if (!base) continue;
            const dist = Math.hypot(base.x - drag.sculptGrab.x, base.y - drag.sculptGrab.y);
            const frac = 0.5 + 0.5 * Math.cos(Math.PI * dist / drag.sculptFar);
            await moveNodeOn(n, base.x + dx * frac, base.y + dy * frac);
            const sculptPoint = (hx, hy) => {
              if (hx == null || hy == null) return null;
              const eps = 1e-3;
              const fall = (px, py) => {
                const d = Math.hypot(px - drag.sculptGrab.x, py - drag.sculptGrab.y);
                return 0.5 + 0.5 * Math.cos(Math.PI * d / drag.sculptFar);
              };
              const f0 = fall(base.x, base.y);
              const fx = fall(base.x + eps, base.y);
              const fy = fall(base.x, base.y + eps);
              const np = { x: base.x + dx * f0, y: base.y + dy * f0 };
              const npx = { x: base.x + eps + dx * fx, y: base.y + dy * fx };
              const npy = { x: base.x + dx * fy, y: base.y + eps + dy * fy };
              const ddx = { x: (npx.x - np.x) / eps, y: (npx.y - np.y) / eps };
              const ddy = { x: (npy.x - np.x) / eps, y: (npy.y - np.y) / eps };
              return {
                x: np.x + ddx.x * (hx - base.x) + ddy.x * (hy - base.y),
                y: np.y + ddx.y * (hx - base.x) + ddy.y * (hy - base.y),
              };
            };
            const inH = sculptPoint(base.x2, base.y2);
            if (inH) await moveHandleOn(n, 2, inH.x, inH.y);
            const next = drag.sculptBase.find((item) => item.id === n.id && item.i === n.i + 1);
            const outH = next ? sculptPoint(next.x1, next.y1) : null;
            if (outH) await moveHandleOn(n, 1, outH.x, outH.y);
          }
        } else {
          const dx = p.x - (drag.last ? drag.last.x : p.x);
          const dy = p.y - (drag.last ? drag.last.y : p.y);
          for (const n of movers) {
            let x = n.x + dx, y = n.y + dy;
            if (evt.ctrlKey) {
              if (Math.abs(dx) > Math.abs(dy)) y = n.y;
              else x = n.x;
            }
            await moveNodeOn(n, x, y);
          }
        }
        drag.last = p;
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "handle") {
        const list = await nodes();
        const node = list.find((item) => item.i === drag.node && (!drag.id || item.id === drag.id));
        if (!node) return true;
        if (drag.handleLen == null) {
          const next0 = list.find((item) => item.id === node.id && item.i === node.i + 1);
          const hx = drag.handle === 1 ? (next0 && next0.x1 != null ? next0.x1 : node.x) : (node.x2 != null ? node.x2 : node.x);
          const hy = drag.handle === 1 ? (next0 && next0.y1 != null ? next0.y1 : node.y) : (node.y2 != null ? node.y2 : node.y);
          drag.handleLen = Math.hypot(hx - node.x, hy - node.y);
          drag.handleOrigin = { x: hx, y: hy };
        }
        let hx = (evt.altKey ? (ctx.raw || p) : p).x;
        let hy = (evt.altKey ? (ctx.raw || p) : p).y;
        const vx0 = hx - node.x, vy0 = hy - node.y;
        const len0 = Math.hypot(vx0, vy0) || 1;
        if (evt.altKey) {
          hx = node.x + vx0 / len0 * drag.handleLen;
          hy = node.y + vy0 / len0 * drag.handleLen;
        }
        if (evt.ctrlKey) {
          const ang = Math.atan2(hy - node.y, hx - node.x);
          const step = Math.PI / 12;
          const snapped = Math.round(ang / step) * step;
          const L = Math.hypot(hx - node.x, hy - node.y);
          hx = node.x + Math.cos(snapped) * L;
          hy = node.y + Math.sin(snapped) * L;
        }
        await moveHandleOn(node, drag.handle, hx, hy);
        const kind = nodeTypes[nodeKey(node)] || inferType(node, list);
        if (kind === "cusp" && evt.shiftKey && drag.handleOrigin) {
          const ox = drag.handleOrigin.x - node.x, oy = drag.handleOrigin.y - node.y;
          const nx = hx - node.x, ny = hy - node.y;
          const a0 = Math.atan2(oy, ox), a1 = Math.atan2(ny, nx);
          const rot = a1 - a0;
          const other = drag.handle === 1 ? { x: node.x2, y: node.y2 } : (() => {
            const next = list.find((item) => item.id === node.id && item.i === node.i + 1);
            return next ? { x: next.x1, y: next.y1 } : null;
          })();
          if (other && other.x != null) {
            const rx = other.x - node.x, ry = other.y - node.y;
            const c = Math.cos(rot), s = Math.sin(rot);
            await moveHandleOn(node, drag.handle === 1 ? 2 : 1, node.x + rx * c - ry * s, node.y + rx * s + ry * c);
          }
        }
        const hp = { x: hx, y: hy };
        if ((kind === "smooth" || kind === "symmetric" || kind === "auto") && node) {
          const vx = hp.x - node.x, vy = hp.y - node.y;
          const len = Math.hypot(vx, vy) || 1;
          const next = list.find((item) => item.id === node.id && item.i === node.i + 1);
          if (drag.handle === 1) {
            const otherLen = kind === "symmetric" ? len : Math.hypot((node.x2 || node.x) - node.x, (node.y2 || node.y) - node.y);
            await moveHandleOn(node, 2, node.x - vx / len * otherLen, node.y - vy / len * otherLen);
          } else {
            const otherLen = kind === "symmetric" ? len : (next ? Math.hypot((next.x1 || next.x) - node.x, (next.y1 || next.y) - node.y) : len);
            await moveHandleOn(node, 1, node.x - vx / len * otherLen, node.y - vy / len * otherLen);
          }
        }
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "segment") {
        const list = await nodes();
        const a = list.find((item) => item.i === drag.node && (!drag.id || item.id === drag.id));
        const b = a ? list.find((item) => item.id === a.id && item.i === a.i + 1) : null;
        if (!a || !b) return true;
        if (b.type !== "C") {
          await moveHandleOn(a, 1, a.x + (b.x - a.x) / 3, a.y + (b.y - a.y) / 3);
          await moveHandleOn(b, 2, a.x + 2 * (b.x - a.x) / 3, a.y + 2 * (b.y - a.y) / 3);
        }
        const dx = p.x - drag.last.x, dy = p.y - drag.last.y;
        const fresh = await nodes();
        const a2 = fresh.find((item) => item.i === drag.node && (!drag.id || item.id === drag.id));
        const b2 = a2 ? fresh.find((item) => item.id === a2.id && item.i === a2.i + 1) : null;
        if (a2 && b2) {
          await moveHandleOn(a2, 1, (b2.x1 != null ? b2.x1 : a2.x) + dx, (b2.y1 != null ? b2.y1 : a2.y) + dy);
          await moveHandleOn(b2, 2, (b2.x2 != null ? b2.x2 : b2.x) + dx, (b2.y2 != null ? b2.y2 : b2.y) + dy);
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
          if (n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1) selectedNodes.add(nodeKey(n));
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
        await InkEngine.run("insertNode", seg.id || "", "", seg.i, seg.x, seg.y);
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
        selectedNodes = new Set(list.map((n) => nodeKey(n)));
        ed.paint();
      }
      if (evt.key === "Tab") {
        evt.preventDefault();
        const list = await nodes();
        if (!list.length) return;
        const keys = list.map((n) => nodeKey(n));
        const curKey = selectedNodes.size ? [...selectedNodes][0] : "";
        let idx = keys.indexOf(curKey);
        if (idx < 0) idx = list.findIndex((n) => selectedNodes.has(n.i));
        const next = (Math.max(idx, 0) + (evt.shiftKey ? -1 : 1) + keys.length) % keys.length;
        selectedNodes = new Set([keys[next]]);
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
        for (const key of selectedNodes) {
          const n = findSelected(list, key);
          if (n) await moveNodeOn(n, n.x + dx, n.y + dy);
        }
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      };
      if (evt.key === "ArrowLeft") { evt.preventDefault(); await move(-step, 0); }
      if (evt.key === "ArrowRight") { evt.preventDefault(); await move(step, 0); }
      if (evt.key === "ArrowUp") { evt.preventDefault(); await move(0, -step); }
      if (evt.key === "ArrowDown") { evt.preventDefault(); await move(0, step); }
    }, true);

    global.addEventListener("ink-sync", async () => {
      refreshToolbar();
      const obj = ed.selectedObjects()[0];
      const types = obj && (obj.raw || "");
      const svg = await InkEngine.saveSvg();
      const m = obj && new RegExp("id=\"" + obj.id + "\"[^>]*sodipodi:nodetypes=\"([^\"]+)\"").exec(svg)
        || obj && new RegExp("sodipodi:nodetypes=\"([^\"]+)\"[^>]*id=\"" + obj.id + "\"").exec(svg);
      if (m) {
        const list = await nodes();
        [...m[1]].forEach((ch, i) => {
          const n = list[i];
          if (!n) return;
          nodeTypes[nodeKey(n)] = ch === "s" ? "smooth" : ch === "y" ? "symmetric" : ch === "a" ? "auto" : "cusp";
        });
      }
    });
    document.getElementById("toolbox").addEventListener("click", () => setTimeout(refreshToolbar, 0));
    global.InkNode = { draw, onDown, onMove, onUp, onDblClick, refreshToolbar, syncTarget, selectedNodes: selectedExport };
    refreshToolbar();
  });
})(window);
