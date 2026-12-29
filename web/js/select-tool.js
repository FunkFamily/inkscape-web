/* Select tool. Behaviour follows Inkscape 1.2 SelectTool / SelTrans:
 * click to select, Shift+click toggles, rubberband, click selection again
 * to toggle scale vs rotate/skew handles, drag to move, arrow-key nudge.
 * Source: src/ui/tools/select-tool.cpp, src/seltrans.cpp
 */
(function (global) {
  const NUDGE = 2; // Inkscape default /options/nudgedistance = 2px

  function ready(fn) {
    if (global.InkEditor) fn();
    else global.addEventListener("ink-ready", fn, { once: true });
  }

  ready(() => {
    const ed = global.InkEditor;
    const state = {
      mode: "scale", // STATE_SCALE then STATE_ROTATE
      lastClicked: null,
    };

    function ensureToolbar() {
      let bar = document.getElementById("select-toolbar");
      if (bar) return bar;
      bar = document.createElement("span");
      bar.id = "select-toolbar";
      bar.className = "tool-opt";
      bar.innerHTML = 'X <input type="number" id="sel-x" step="0.1"> Y <input type="number" id="sel-y" step="0.1"> W <input type="number" id="sel-w" step="0.1"> H <input type="number" id="sel-h" step="0.1"> <label class="check"><input type="checkbox" id="sel-lock"> Lock</label>';
      document.getElementById("tool-controls").appendChild(bar);
      const applyBox = async () => {
        const box = geomBox();
        if (!box) return;
        const x = Number(document.getElementById("sel-x").value);
        const y = Number(document.getElementById("sel-y").value);
        let w = Number(document.getElementById("sel-w").value);
        let h = Number(document.getElementById("sel-h").value);
        if (document.getElementById("sel-lock").checked && box.w && box.h) {
          const sx = w / box.w;
          h = box.h * sx;
        }
        await InkEngine.call("beginUndo");
        await InkEngine.call("translate", x - box.x, y - box.y);
        const next = ed.bboxOfSelection();
        if (next && next.w && next.h && w > 0 && h > 0) {
          await InkEngine.call("scale", w / next.w, h / next.h, next.x, next.y);
        }
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      };
      ["sel-x", "sel-y", "sel-w", "sel-h"].forEach((id) => {
        document.getElementById(id).addEventListener("change", applyBox);
      });
      return bar;
    }

    function geomBox() {
      const objs = ed.selectedObjects();
      if (objs.length === 1 && objs[0].type === "rect") {
        const o = objs[0];
        const m = o._world || [1, 0, 0, 1, 0, 0];
        const pts = [[o.x, o.y], [o.x + o.w, o.y], [o.x, o.y + o.h], [o.x + o.w, o.y + o.h]]
          .map(([x, y]) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }));
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      }
      return ed.bboxOfSelection();
    }

    function refreshToolbar() {
      const bar = ensureToolbar();
      const active = document.querySelector(".tool.active");
      bar.hidden = !active || active.dataset.tool !== "select";
      const box = geomBox();
      if (!box) return;
      document.getElementById("sel-x").value = box.x.toFixed(2);
      document.getElementById("sel-y").value = box.y.toFixed(2);
      document.getElementById("sel-w").value = box.w.toFixed(2);
      document.getElementById("sel-h").value = box.h.toFixed(2);
    }

    function draw(overlay, svgEl, view) {
      const box = ed.bboxOfSelection();
      if (!box) return;
      overlay.appendChild(svgEl("rect", {
        x: box.x, y: box.y, width: box.w, height: box.h,
        fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
        "stroke-dasharray": `${4 / view.scale} ${3 / view.scale}`,
      }));
      const hs = 7 / view.scale;
      const handles = state.mode === "scale"
        ? [["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
          ["n", box.x + box.w / 2, box.y], ["s", box.x + box.w / 2, box.y + box.h],
          ["w", box.x, box.y + box.h / 2], ["e", box.x + box.w, box.y + box.h / 2]]
        : [["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
          ["n", box.x + box.w / 2, box.y], ["s", box.x + box.w / 2, box.y + box.h],
          ["w", box.x, box.y + box.h / 2], ["e", box.x + box.w, box.y + box.h / 2]];
      handles.forEach(([name, x, y]) => {
        overlay.appendChild(svgEl("rect", {
          class: "handle", "data-handle": name, "data-mode": state.mode,
          x: x - hs / 2, y: y - hs / 2, width: hs, height: hs,
          fill: state.mode === "rotate" ? "#f6c453" : "#fff",
          stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
        }));
      });
      overlay.appendChild(svgEl("circle", {
        class: "handle", "data-handle": "center",
        cx: box.x + box.w / 2, cy: box.y + box.h / 2, r: 3.5 / view.scale,
        fill: "#fff", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
      }));
    }

    async function onDown(ctx) {
      const { p, snapshot, data, preciseHit } = ctx;
      if (data.handle && data.handle !== "center") {
        const box = ed.bboxOfSelection();
        if (!box) return true;
        if (state.mode === "rotate") {
          if (data.handle.length === 2) {
            ctx.setDrag({ kind: "rotate", cx: box.x + box.w / 2, cy: box.y + box.h / 2, last: p });
          } else {
            ctx.setDrag({ kind: "skew", handle: data.handle, box, start: p });
          }
        } else {
          ctx.setDrag({ kind: "scale", handle: data.handle, box, start: p });
        }
        await InkEngine.call("beginUndo");
        return true;
      }
      const id = preciseHit(p.x, p.y);
      const selected = (ed.state() && ed.state().selection) || [];
      if (id) {
        if (!snapshot.shiftKey && selected.includes(id) && selected.length === 1 && state.lastClicked === id) {
          state.mode = state.mode === "scale" ? "rotate" : "scale";
          state.lastClicked = id;
          ed.paint();
          return true;
        }
        if (snapshot.shiftKey) {
          if (selected.includes(id)) {
            const next = selected.filter((item) => item !== id);
            await InkEngine.call("clearSelection");
            if (next.length) await InkEngine.call("select", next.join(","), 0);
          } else {
            await InkEngine.call("select", id, 1);
          }
        } else if (!selected.includes(id)) {
          await InkEngine.call("select", id, 0);
        }
        state.lastClicked = id;
        ctx.setDrag({ kind: "move", last: p });
        await InkEngine.call("beginUndo");
        await ed.syncFromEngine();
        return true;
      }
      ctx.setDrag({ kind: "rubber", start: p, current: p });
      if (!snapshot.shiftKey) await InkEngine.call("clearSelection");
      state.mode = "scale";
      await ed.syncFromEngine();
      return true;
    }

    async function onMove(ctx) {
      const { drag, p, evt } = ctx;
      if (!drag) return false;
      if (drag.kind === "move") {
        await InkEngine.call("translate", p.x - drag.last.x, p.y - drag.last.y);
        drag.last = p;
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "scale") {
        if (!drag.base) {
          drag.base = await InkEngine.saveSvg();
          drag.selection = (InkEngine.state().selection || []).join(",");
        }
        await InkEngine.call("loadSvg", drag.base);
        await InkEngine.call("select", drag.selection, 0);
        const box = drag.box;
        let sx = 1, sy = 1, ox = box.x, oy = box.y;
        if (drag.handle.includes("e")) sx = (p.x - box.x) / Math.max(box.w, 0.001);
        if (drag.handle.includes("s")) sy = (p.y - box.y) / Math.max(box.h, 0.001);
        if (drag.handle.includes("w")) {
          sx = (box.x + box.w - p.x) / Math.max(box.w, 0.001);
          ox = box.x + box.w;
        }
        if (drag.handle.includes("n")) {
          sy = (box.y + box.h - p.y) / Math.max(box.h, 0.001);
          oy = box.y + box.h;
        }
        if (evt.shiftKey) {
          const s = Math.max(Math.abs(sx), Math.abs(sy));
          sx = Math.sign(sx || 1) * s;
          sy = Math.sign(sy || 1) * s;
        }
        if (evt.ctrlKey) {
          ox = box.x + box.w / 2;
          oy = box.y + box.h / 2;
        }
        await InkEngine.call("scale", sx, sy, ox, oy);
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "rotate") {
        const a0 = Math.atan2(drag.last.y - drag.cy, drag.last.x - drag.cx);
        const a1 = Math.atan2(p.y - drag.cy, p.x - drag.cx);
        let deg = ((a1 - a0) * 180) / Math.PI;
        if (evt.ctrlKey) deg = Math.round(deg / 15) * 15;
        await InkEngine.call("rotate", deg, drag.cx, drag.cy);
        drag.last = p;
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "skew") {
        const box = drag.box;
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        let skx = 0, sky = 0;
        if (drag.handle === "n" || drag.handle === "s") skx = (p.x - drag.start.x) / Math.max(box.h, 0.001);
        if (drag.handle === "e" || drag.handle === "w") sky = (p.y - drag.start.y) / Math.max(box.w, 0.001);
        if (!drag.base) {
          drag.base = await InkEngine.saveSvg();
          drag.selection = (InkEngine.state().selection || []).join(",");
        }
        await InkEngine.call("loadSvg", drag.base);
        await InkEngine.call("select", drag.selection, 0);
        await InkEngine.run("skew", "", "", skx, sky, cx, cy);
        await ed.syncFromEngine();
        return true;
      }
      return false;
    }

    async function nudge(dx, dy) {
      if (!(ed.state() && ed.state().selection && ed.state().selection.length)) return;
      await InkEngine.call("beginUndo");
      await InkEngine.call("translate", dx, dy);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    global.addEventListener("keydown", async (evt) => {
      if (evt.target.matches("input, textarea, select")) return;
      const active = document.querySelector(".tool.active");
      if (!active || active.dataset.tool !== "select") return;
      const step = evt.shiftKey ? NUDGE * 10 : (evt.altKey ? NUDGE / 10 : NUDGE);
      if (evt.key === "ArrowLeft") { evt.preventDefault(); await nudge(-step, 0); }
      if (evt.key === "ArrowRight") { evt.preventDefault(); await nudge(step, 0); }
      if (evt.key === "ArrowUp") { evt.preventDefault(); await nudge(0, -step); }
      if (evt.key === "ArrowDown") { evt.preventDefault(); await nudge(0, step); }
    });

    global.addEventListener("ink-sync", refreshToolbar);
    document.getElementById("toolbox").addEventListener("click", () => setTimeout(refreshToolbar, 0));

    global.InkSelect = { draw, onDown, onMove, refreshToolbar, state };
    refreshToolbar();
  });
})(window);
