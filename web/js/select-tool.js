/* Select tool. Behaviour follows current Inkscape SelectTool / SelTrans:
 * click to select, Shift toggle, Ctrl into groups, rubberband, click again to
 * toggle scale vs rotate/skew, Ctrl confine, Shift off-center, Alt increments,
 * Tab cycle, Space stamp, arrow nudge, and the Select toolbar.
 * Source: src/ui/tools/select-tool.cpp, src/seltrans.cpp, share/ui/toolbar-select.ui
 */
(function (global) {
  const NUDGE = 2;
  const CLICK_TOL_PX = 4;

  function ready(fn) {
    if (global.InkEditor) fn();
    else global.addEventListener("ink-ready", fn, { once: true });
  }

  ready(() => {
    const ed = global.InkEditor;
    const state = {
      mode: "scale",
      lastClicked: null,
      touchBox: false,
      scaleStroke: true,
      scaleCorners: true,
      scaleGradient: true,
      scalePattern: true,
      unit: "px",
      cycle: 0,
      center: null,
    };

    function ensureToolbar() {
      let bar = document.getElementById("select-toolbar");
      if (bar) return bar;
      bar = document.createElement("span");
      bar.id = "select-toolbar";
      bar.className = "tool-opt";
      bar.innerHTML = [
        '<button type="button" id="sel-all" title="Select all objects">All</button>',
        '<button type="button" id="sel-all-layers" title="Select all in all layers">All layers</button>',
        '<button type="button" id="sel-none" title="Deselect">None</button>',
        '<label class="check" title="Select all touched objects"><input type="checkbox" id="sel-touch"> Touch</label>',
        '<button type="button" id="sel-rot-ccw" title="Rotate 90° CCW">⟲</button>',
        '<button type="button" id="sel-rot-cw" title="Rotate 90° CW">⟳</button>',
        '<button type="button" id="sel-flip-h" title="Flip horizontal">Flip H</button>',
        '<button type="button" id="sel-flip-v" title="Flip vertical">Flip V</button>',
        '<button type="button" id="sel-front" title="Raise selection to top">Top</button>',
        '<button type="button" id="sel-raise" title="Bring selection up one step">Raise</button>',
        '<button type="button" id="sel-lower" title="Bring selection down one step">Lower</button>',
        '<button type="button" id="sel-back" title="Lower selection to bottom">Bottom</button>',
        '<label class="check" title="When scaling objects, scale the stroke width by the same proportion"><input type="checkbox" id="sel-stroke" checked> Stroke</label>',
        '<label class="check" title="When scaling rectangles, scale the radii of rounded corners"><input type="checkbox" id="sel-corners" checked> Corners</label>',
        '<label class="check" title="Move gradients (in fill or stroke) along with the objects"><input type="checkbox" id="sel-gradient" checked> Gradient</label>',
        '<label class="check" title="Move patterns (in fill or stroke) along with the objects"><input type="checkbox" id="sel-pattern" checked> Pattern</label>',
        'X <input type="number" id="sel-x" step="0.1"> Y <input type="number" id="sel-y" step="0.1">',
        'W <input type="number" id="sel-w" step="0.1"> H <input type="number" id="sel-h" step="0.1">',
        '<label class="check" title="When locked, change width and height by the same proportion"><input type="checkbox" id="sel-lock"> Lock</label>',
        '<select id="sel-unit" title="Units"><option value="px">px</option><option value="mm">mm</option><option value="in">in</option></select>',
      ].join(" ");
      document.getElementById("tool-controls").appendChild(bar);
      const applyBox = async () => {
        const box = ed.bboxOfSelection();
        if (!box) return;
        const x = fromUnit(Number(document.getElementById("sel-x").value));
        const y = fromUnit(Number(document.getElementById("sel-y").value));
        let w = fromUnit(Number(document.getElementById("sel-w").value));
        let h = fromUnit(Number(document.getElementById("sel-h").value));
        if (document.getElementById("sel-lock").checked && box.w && box.h) {
          if (document.activeElement && document.activeElement.id === "sel-h") w = box.w * (h / box.h);
          else h = box.h * (w / box.w);
        }
        await InkEngine.call("beginUndo");
        await InkEngine.call("translate", x - box.x, y - box.y);
        await transformPaints([1, 0, 0, 1, x - box.x, y - box.y]);
        const next = ed.bboxOfSelection();
        if (next && next.w && next.h && w > 0 && h > 0) {
          await scaleSelection(w / next.w, h / next.h, next.x, next.y);
        }
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      };
      ["sel-x", "sel-y", "sel-w", "sel-h"].forEach((id) => {
        document.getElementById(id).addEventListener("change", applyBox);
      });
      document.getElementById("sel-all").onclick = async () => { await InkEngine.run("selectAll"); await ed.syncFromEngine(); };
      document.getElementById("sel-all-layers").onclick = async () => { await InkEngine.run("selectAllLayers"); await ed.syncFromEngine(); };
      document.getElementById("sel-none").onclick = async () => { await InkEngine.call("clearSelection"); await ed.syncFromEngine(); };
      document.getElementById("sel-touch").onchange = (evt) => { state.touchBox = evt.target.checked; };
      document.getElementById("sel-stroke").onchange = (evt) => { state.scaleStroke = evt.target.checked; };
      document.getElementById("sel-corners").onchange = (evt) => { state.scaleCorners = evt.target.checked; };
      document.getElementById("sel-gradient").onchange = (evt) => { state.scaleGradient = evt.target.checked; };
      document.getElementById("sel-pattern").onchange = (evt) => { state.scalePattern = evt.target.checked; };
      document.getElementById("sel-unit").onchange = (evt) => { state.unit = evt.target.value; refreshToolbar(); };
      document.getElementById("sel-rot-ccw").onclick = () => rotateBy(-90);
      document.getElementById("sel-rot-cw").onclick = () => rotateBy(90);
      document.getElementById("sel-flip-h").onclick = () => flip("horizontal");
      document.getElementById("sel-flip-v").onclick = () => flip("vertical");
      document.getElementById("sel-raise").onclick = async () => { await InkEngine.call("raise"); await ed.syncFromEngine(); };
      document.getElementById("sel-lower").onclick = async () => { await InkEngine.call("lower"); await ed.syncFromEngine(); };
      document.getElementById("sel-front").onclick = async () => { await InkEngine.call("raiseFront"); await ed.syncFromEngine(); };
      document.getElementById("sel-back").onclick = async () => { await InkEngine.call("lowerBack"); await ed.syncFromEngine(); };
      return bar;
    }

    function unitFactor() {
      if (state.unit === "mm") return 96 / 25.4;
      if (state.unit === "in") return 96;
      return 1;
    }
    function toUnit(v) { return v / unitFactor(); }
    function fromUnit(v) { return v * unitFactor(); }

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
      const box = ed.bboxOfSelection();
      const has = Boolean(box);
      ["sel-none", "sel-rot-ccw", "sel-rot-cw", "sel-flip-h", "sel-flip-v", "sel-front", "sel-raise", "sel-lower", "sel-back", "sel-x", "sel-y", "sel-w", "sel-h", "sel-lock"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.disabled = !has;
      });
      if (!box) return;
      document.getElementById("sel-x").value = toUnit(box.x).toFixed(3);
      document.getElementById("sel-y").value = toUnit(box.y).toFixed(3);
      document.getElementById("sel-w").value = toUnit(box.w).toFixed(3);
      document.getElementById("sel-h").value = toUnit(box.h).toFixed(3);
    }

    function centerOf(box) {
      if (state.center) return state.center;
      return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    }

    function paintIds(obj) {
      const ids = [];
      [obj && obj.fill, obj && obj.stroke].forEach((value) => {
        const m = /^url\(#([^)]+)\)$/.exec(value || "");
        if (m) ids.push(m[1]);
      });
      return ids;
    }

    function applyPoint(m, x, y) {
      return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
    }

    function mul(a, b) {
      return [
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5],
      ];
    }

    function parsePaintTransform(text) {
      let m = [1, 0, 0, 1, 0, 0];
      const re = /translate\(\s*([-\d.]+)(?:[ ,]+([-\d.]+))?\s*\)|matrix\(\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)\s*\)/g;
      const ops = [];
      let hit;
      while ((hit = re.exec(text || ""))) {
        if (hit[1] != null) ops.push([1, 0, 0, 1, Number(hit[1]), Number(hit[2] || 0)]);
        else ops.push([Number(hit[3]), Number(hit[4]), Number(hit[5]), Number(hit[6]), Number(hit[7]), Number(hit[8])]);
      }
      for (let i = ops.length - 1; i >= 0; i--) m = mul(m, ops[i]);
      return m;
    }

    function paintUsersFromSvg(svg) {
      const users = {};
      const re = /<([A-Za-z][\w:.-]*)\b([^>]*)>/g;
      let m;
      while ((m = re.exec(svg || ""))) {
        const attrs = m[2] || "";
        const id = /(?:^|\s)id="([^"]+)"/.exec(attrs);
        if (!id) continue;
        const found = [];
        const fill = /(?:^|\s)fill="url\(#([^)]+)\)"/.exec(attrs) || /fill:\s*url\(#([^)]+)\)/.exec(attrs);
        const stroke = /(?:^|\s)stroke="url\(#([^)]+)\)"/.exec(attrs) || /stroke:\s*url\(#([^)]+)\)/.exec(attrs);
        if (fill) found.push(fill[1]);
        if (stroke) found.push(stroke[1]);
        found.forEach((pid) => { (users[pid] ||= []).push(id[1]); });
      }
      return users;
    }

    function transformTag(tag, matrix) {
      const kind = /pattern/i.test(tag) ? "pattern" : "gradient";
      if (kind === "gradient" && !state.scaleGradient) return tag;
      if (kind === "pattern" && !state.scalePattern) return tag;
      let next = tag;
      const attr = kind === "pattern" ? "patternTransform" : "gradientTransform";
      const existing = new RegExp(attr + "=\"([^\"]+)\"").exec(next);
      const composed = existing ? mul(matrix, parsePaintTransform(existing[1])) : matrix;
      const pureMove = Math.abs(composed[0] - 1) < 1e-9 && Math.abs(composed[1]) < 1e-9 && Math.abs(composed[2]) < 1e-9 && Math.abs(composed[3] - 1) < 1e-9;
      const matrixText = pureMove ? ("translate(" + composed[4] + "," + composed[5] + ")") : ("matrix(" + composed.join(" ") + ")");
      if (existing) next = next.replace(existing[0], attr + "=\"" + matrixText + "\"");
      else next = next.replace(/\/?>$/, (end) => " " + attr + "=\"" + matrixText + "\"" + end);
      return next;
    }

    function nextCloneId(defs, kind) {
      const prefix = kind === "pattern" ? "pattern" : "linearGradient";
      let n = 1;
      while (defs.includes("id=\"" + prefix + n + "\"")) n += 1;
      return prefix + n;
    }

    async function transformPaints(matrix) {
      if (!state.scaleGradient && !state.scalePattern) return;
      let defs = await InkEngine.query("defs") || (ed.scene && ed.scene.defs) || "";
      const sel = (ed.state() && ed.state().selection) || [];
      const svg = await InkEngine.saveSvg();
      const users = paintUsersFromSvg(svg);
      const ids = new Set();
      sel.forEach((oid) => {
        Object.keys(users).forEach((pid) => {
          if ((users[pid] || []).includes(oid)) ids.add(pid);
        });
      });
      if (!ids.size) return;
      const retarget = [];
      ids.forEach((id) => {
        const re = new RegExp("(<(linearGradient|radialGradient|pattern)\\b[^>]*id=\"" + id + "\"[^>]*>)", "i");
        const found = re.exec(defs);
        if (!found) return;
        const tag = found[1];
        const kind = /pattern/i.test(tag) ? "pattern" : "gradient";
        if (kind === "gradient" && !state.scaleGradient) return;
        if (kind === "pattern" && !state.scalePattern) return;
        const owners = users[id] || [];
        const shared = owners.some((oid) => !sel.includes(oid));
        const linked = /(?:xlink:)?href=\"#/.test(tag);
        const clone = kind === "pattern" ? !linked || shared : shared;
        if (!clone) {
          defs = defs.replace(re, (open) => transformTag(open, matrix));
          return;
        }
        const cloneId = nextCloneId(defs, kind);
        const href = /(?:xlink:)?href=\"#([^\"]+)\"/.exec(tag);
        const root = href ? href[1] : id;
        const cloned = transformTag("<" + (kind === "pattern" ? "pattern" : "linearGradient") + " id=\"" + cloneId + "\" xlink:href=\"#" + root + "\" href=\"#" + root + "\">", matrix).replace(/>$/, "/>");
        defs = defs.replace(/<\/defs>/i, "  " + cloned + "\n</defs>");
        sel.forEach((oid) => {
          if ((users[id] || []).includes(oid)) {
            const block = new RegExp("<[^>]*\\sid=\"" + oid + "\"[^>]*>").exec(svg);
            const attrs = block ? block[0] : "";
            if (/fill:\s*url\(#/.test(attrs) || /\sfill="url\(#/.test(attrs)) retarget.push({ id: oid, fill: "url(#" + cloneId + ")" });
            if (/stroke:\s*url\(#/.test(attrs) || /\sstroke="url\(#/.test(attrs)) retarget.push({ id: oid, stroke: "url(#" + cloneId + ")" });
          }
        });
      });
      await InkEngine.run("setDefs", defs);
      for (const item of retarget) {
        await InkEngine.call("select", item.id, 0);
        if (item.fill) await InkEngine.call("setFill", item.fill);
        if (item.stroke) await InkEngine.call("setStroke", item.stroke);
      }
      if (sel.length) await InkEngine.call("select", sel.join(","), 0);
    }

    async function scaleSelection(sx, sy, ox, oy) {
      const before = ed.selectedObjects().map((o) => ({ id: o.id, sw: o.strokeWidth || 0 }));
      await InkEngine.call("scale", sx, sy, ox, oy);
      await transformPaints([sx, 0, 0, sy, ox - sx * ox, oy - sy * oy]);
      if (state.scaleStroke) {
        const factor = Math.sqrt(Math.abs(sx * sy)) || 1;
        for (const item of before) {
          await InkEngine.call("select", item.id, 0);
          await InkEngine.call("setStrokeWidth", Math.max(0, item.sw * factor));
        }
        const ids = before.map((item) => item.id).join(",");
        if (ids) await InkEngine.call("select", ids, 0);
      }
    }

    async function rotateBy(deg) {
      const box = geomBox();
      if (!box) return;
      const c = centerOf(box);
      await InkEngine.call("beginUndo");
      await InkEngine.call("rotate", deg, c.x, c.y);
      const rad = deg * Math.PI / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      await transformPaints([cos, sin, -sin, cos, c.x - cos * c.x + sin * c.y, c.y - sin * c.x - cos * c.y]);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function flip(dir) {
      await InkEngine.call("beginUndo");
      await InkEngine.run("flip", dir);
      const box = ed.bboxOfSelection();
      if (box) {
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        if (dir === "horizontal") await transformPaints([-1, 0, 0, 1, 2 * cx, 0]);
        else await transformPaints([1, 0, 0, -1, 0, 2 * cy]);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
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
      const handles = [
        ["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
        ["n", box.x + box.w / 2, box.y], ["s", box.x + box.w / 2, box.y + box.h],
        ["w", box.x, box.y + box.h / 2], ["e", box.x + box.w, box.y + box.h / 2],
      ];
      handles.forEach(([name, x, y]) => {
        overlay.appendChild(svgEl("rect", {
          class: "handle", "data-handle": name, "data-mode": state.mode,
          x: x - hs / 2, y: y - hs / 2, width: hs, height: hs,
          fill: state.mode === "rotate" ? "#f6c453" : "#fff",
          stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
        }));
      });
      const c = centerOf(box);
      overlay.appendChild(svgEl("circle", {
        class: "handle", "data-handle": "center",
        cx: c.x, cy: c.y, r: 3.5 / view.scale,
        fill: "#fff", stroke: "#2b6cb0", "stroke-width": 1 / view.scale,
      }));
      overlay.appendChild(svgEl("path", {
        d: `M ${c.x - 5 / view.scale} ${c.y} H ${c.x + 5 / view.scale} M ${c.x} ${c.y - 5 / view.scale} V ${c.y + 5 / view.scale}`,
        stroke: "#2b6cb0", "stroke-width": 1 / view.scale, fill: "none",
      }));
    }

    function itemsInBox(a, b, touch) {
      const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
      const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
      return ed.scene.drawList.filter((item) => {
        if (touch) return !(item.box.x1 < x0 || item.box.x0 > x1 || item.box.y1 < y0 || item.box.y0 > y1);
        return item.box.x0 >= x0 && item.box.y0 >= y0 && item.box.x1 <= x1 && item.box.y1 <= y1;
      }).map((item) => item.id);
    }

    function hitSelectHandle(p) {
      const box = ed.bboxOfSelection();
      if (!box) return null;
      const hs = 5 / ed.view.scale;
      const handles = [
        ["nw", box.x, box.y], ["ne", box.x + box.w, box.y], ["sw", box.x, box.y + box.h], ["se", box.x + box.w, box.y + box.h],
        ["n", box.x + box.w / 2, box.y], ["s", box.x + box.w / 2, box.y + box.h],
        ["w", box.x, box.y + box.h / 2], ["e", box.x + box.w, box.y + box.h / 2],
      ];
      for (const [name, x, y] of handles) {
        if (Math.abs(p.x - x) <= hs && Math.abs(p.y - y) <= hs) return name;
      }
      if (state.mode === "rotate") {
        const c = centerOf(box);
        if (Math.hypot(p.x - c.x, p.y - c.y) <= hs) return "center";
      }
      return null;
    }

    async function onDown(ctx) {
      const { snapshot, preciseHit } = ctx;
      const p = ctx.raw || ctx.p;
      const data = { handle: hitSelectHandle(p) };
      if (data.handle === "center") {
        ctx.setDrag({ kind: "center", last: p });
        return true;
      }
      if (data.handle && data.handle !== "center") {
        const box = ed.bboxOfSelection();
        if (!box) return true;
        const c = centerOf(box);
        if (state.mode === "rotate") {
          if (data.handle.length === 2) {
            ctx.setDrag({ kind: "rotate", cx: c.x, cy: c.y, last: p, start: p, handle: data.handle, box });
          } else {
            ctx.setDrag({ kind: "skew", handle: data.handle, box, start: p, cx: c.x, cy: c.y });
          }
        } else {
          ctx.setDrag({ kind: "scale", handle: data.handle, box, start: p });
        }
        await InkEngine.call("beginUndo");
        return true;
      }
      let id = preciseHit(p.x, p.y);
      if (snapshot.ctrlKey && id) {
        const obj = ed.scene.find(id);
        if (obj && obj.parent && obj.parent !== ed.scene.currentLayer) id = obj.id;
      }
      const selected = (ed.state() && ed.state().selection) || [];
      if (id && !(snapshot.shiftKey && snapshot.altKey)) {
        const already = selected.includes(id);
        if (!snapshot.shiftKey && !already) await InkEngine.call("select", id, 0);
        else if (snapshot.shiftKey && !snapshot.ctrlKey && !already) await InkEngine.call("select", id, 1);
        state.lastClicked = id;
        ctx.setDrag({
          kind: "move", last: p, start: p, moved: false,
          already, id, shift: snapshot.shiftKey, box: ed.bboxOfSelection(),
        });
        await InkEngine.call("beginUndo");
        await ed.syncFromEngine();
        return true;
      }
      ctx.setDrag({
        kind: snapshot.altKey ? "touchpath" : "rubber",
        start: p, current: p, points: [p],
        touch: state.touchBox, add: snapshot.shiftKey, remove: snapshot.shiftKey && snapshot.ctrlKey,
      });
      if (!snapshot.shiftKey) await InkEngine.call("clearSelection");
      state.mode = "scale";
      await ed.syncFromEngine();
      return true;
    }

    async function onMove(ctx) {
      const { drag, evt } = ctx;
      const p = ctx.raw || ctx.p;
      if (!drag) return false;
      if (drag.kind === "center") {
        state.center = { x: p.x, y: p.y };
        ed.paint();
        return true;
      }
      if (drag.kind === "move") {
        const dist = Math.hypot(p.x - drag.start.x, p.y - drag.start.y) * ed.view.scale;
        if (!drag.moved && dist < CLICK_TOL_PX) return true;
        drag.moved = true;
        let dx = p.x - drag.last.x;
        let dy = p.y - drag.last.y;
        if (evt.ctrlKey) {
          if (Math.abs(p.x - drag.start.x) >= Math.abs(p.y - drag.start.y)) {
            dy = 0;
            dx = p.x - drag.last.x;
          } else {
            dx = 0;
            dy = p.y - drag.last.y;
          }
        }
        if (evt.altKey) {
          const nv = ed.namedview();
          const grid = (nv.grids && nv.grids[0]) || { spacingx: 10, spacingy: 10 };
          const totalX = (p.x - drag.start.x);
          const totalY = (p.y - drag.start.y);
          const snappedX = Math.round(totalX / Math.max(grid.spacingx || 10, 0.1)) * (grid.spacingx || 10);
          const snappedY = Math.round(totalY / Math.max(grid.spacingy || 10, 0.1)) * (grid.spacingy || 10);
          dx = snappedX - (drag.last.x - drag.start.x);
          dy = snappedY - (drag.last.y - drag.start.y);
        }
        const box = ed.bboxOfSelection();
        if (box && global.InkSnap && !evt.shiftKey && !evt.altKey) {
          const ignore = new Set(ed.state().selection || []);
          const snapped = InkSnap.snapTranslation(box, dx, dy, ed.namedview(), ed.scene, ed.view.scale, ignore);
          dx = snapped.dx;
          dy = snapped.dy;
          if (snapped.snapped) ed.setStatus(InkSnap.snapLabel(snapped.kind));
        } else if (drag.moved) {
          ed.setStatus("Move; with Ctrl to confine to horizontal or vertical; with Alt to move by grid increments");
        }
        await InkEngine.call("translate", dx, dy);
        await transformPaints([1, 0, 0, 1, dx, dy]);
        drag.last = { x: drag.last.x + dx, y: drag.last.y + dy };
        if (evt.code === "Space" || drag.stamp) {
          /* stamp handled on keydown */
        }
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "scale") {
        if (!drag.base) {
          drag.base = await InkEngine.saveSvg();
          drag.selection = (InkEngine.state().selection || []).join(",");
          drag.strokes = ed.selectedObjects().map((o) => ({ id: o.id, sw: o.strokeWidth || 0 }));
        }
        await InkEngine.call("loadSvg", drag.base);
        await InkEngine.call("select", drag.selection, 0);
        const box = drag.box;
        const c = centerOf(box);
        let sx = 1, sy = 1, ox = box.x, oy = box.y;
        if (drag.handle.includes("e")) { sx = (p.x - box.x) / Math.max(box.w, 0.001); ox = box.x; }
        if (drag.handle.includes("s")) { sy = (p.y - box.y) / Math.max(box.h, 0.001); oy = box.y; }
        if (drag.handle.includes("w")) { sx = (box.x + box.w - p.x) / Math.max(box.w, 0.001); ox = box.x + box.w; }
        if (drag.handle.includes("n")) { sy = (box.y + box.h - p.y) / Math.max(box.h, 0.001); oy = box.y + box.h; }
        if (evt.shiftKey) { ox = c.x; oy = c.y; }
        if (evt.ctrlKey) {
          if (drag.handle.length === 1) {
            const s = drag.handle === "e" || drag.handle === "w" ? sx : sy;
            sx = s; sy = s;
          } else if (Math.abs(sx) > Math.abs(sy)) {
            sx = Math.abs(sy) * Math.sign(sx || 1);
          } else {
            sy = Math.abs(sx) * Math.sign(sy || 1);
          }
        }
        if (evt.altKey) {
          const snapFactor = (v) => (Math.abs(v) > 1 ? Math.round(v) : (v === 0 ? v : 1 / Math.round(1 / Math.min(Math.abs(v), 10))) * Math.sign(v));
          sx = snapFactor(sx);
          sy = snapFactor(sy);
        }
        await scaleSelection(sx, sy, ox, oy);
        ed.setStatus("Scale: " + (sx * 100).toFixed(2) + "% x " + (sy * 100).toFixed(2) + "%; with Ctrl to scale uniformly; with Shift to scale around rotation center");
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "rotate") {
        if (!drag.base) {
          drag.base = await InkEngine.saveSvg();
          drag.selection = (InkEngine.state().selection || []).join(",");
        }
        await InkEngine.call("loadSvg", drag.base);
        await InkEngine.call("select", drag.selection, 0);
        let cx = drag.cx, cy = drag.cy;
        if (evt.shiftKey && drag.box) {
          const opp = { nw: "se", ne: "sw", sw: "ne", se: "nw" }[drag.handle] || "center";
          const box = drag.box;
          const map = {
            nw: [box.x, box.y], ne: [box.x + box.w, box.y], sw: [box.x, box.y + box.h], se: [box.x + box.w, box.y + box.h],
          };
          if (map[opp]) { cx = map[opp][0]; cy = map[opp][1]; }
        }
        const a0 = Math.atan2(drag.start.y - cy, drag.start.x - cx);
        const a1 = Math.atan2(p.y - cy, p.x - cx);
        let deg = ((a1 - a0) * 180) / Math.PI;
        if (evt.ctrlKey || evt.altKey) deg = Math.round(deg / 15) * 15;
        await InkEngine.call("rotate", deg, cx, cy);
        const rad = deg * Math.PI / 180;
        const cos = Math.cos(rad), sin = Math.sin(rad);
        await transformPaints([cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy]);
        ed.setStatus("Rotate: " + deg.toFixed(2) + "°; with Ctrl or Alt to snap angle; with Shift to rotate around the opposite corner");
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "skew") {
        const box = drag.box;
        const c = { x: drag.cx, y: drag.cy };
        let skx = 0, sky = 0;
        if (drag.handle === "n" || drag.handle === "s") skx = (p.x - drag.start.x) / Math.max(box.h, 0.001);
        if (drag.handle === "e" || drag.handle === "w") sky = (p.y - drag.start.y) / Math.max(box.w, 0.001);
        if (evt.shiftKey && drag.box) {
          const opp = { n: "s", s: "n", e: "w", w: "e" }[drag.handle];
          if (opp === "s") { /* origin stays opposite side via center y */ }
        }
        if (evt.ctrlKey || evt.altKey) {
          const step = Math.PI / 12;
          if (skx) skx = Math.tan(Math.round(Math.atan(skx) / step) * step);
          if (sky) sky = Math.tan(Math.round(Math.atan(sky) / step) * step);
        }
        if (!drag.base) {
          drag.base = await InkEngine.saveSvg();
          drag.selection = (InkEngine.state().selection || []).join(",");
        }
        await InkEngine.call("loadSvg", drag.base);
        await InkEngine.call("select", drag.selection, 0);
        let ox = c.x, oy = c.y;
        if (evt.shiftKey && drag.box) {
          if (drag.handle === "n") oy = drag.box.y + drag.box.h;
          if (drag.handle === "s") oy = drag.box.y;
          if (drag.handle === "e") ox = drag.box.x;
          if (drag.handle === "w") ox = drag.box.x + drag.box.w;
        }
        await InkEngine.run("skew", "", "", skx, sky, ox, oy);
        await transformPaints([1, sky, skx, 1, ox - ox - skx * oy, oy - sky * ox - oy]);
        ed.setStatus("Skew; with Alt to snap angle; with Shift to skew around the opposite side");
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "rubber" || drag.kind === "touchpath") {
        drag.current = p;
        if (drag.kind === "touchpath") drag.points.push(p);
        ed.paint();
        return true;
      }
      return false;
    }

    async function onUp(ctx) {
      const { drag, snapshot } = ctx;
      if (!drag) return false;
      if (drag.kind === "move") {
        if (!drag.moved) {
          if (snapshot.shiftKey && snapshot.ctrlKey) {
            /* already removed on down */
          } else if (snapshot.shiftKey) {
            const selected = (ed.state() && ed.state().selection) || [];
            if (drag.already) {
              const next = selected.filter((item) => item !== drag.id);
              await InkEngine.call("clearSelection");
              if (next.length) await InkEngine.call("select", next.join(","), 0);
            }
          } else if (drag.already && selectedCount() === 1) {
            state.mode = state.mode === "scale" ? "rotate" : "scale";
          }
          await ed.syncFromEngine();
        }
        return true;
      }
      if (drag.kind === "rubber") {
        const ids = itemsInBox(drag.start, drag.current, drag.touch || state.touchBox);
        if (drag.remove) {
          const selected = new Set((ed.state() && ed.state().selection) || []);
          ids.forEach((id) => selected.delete(id));
          await InkEngine.call("clearSelection");
          if (selected.size) await InkEngine.call("select", [...selected].join(","), 0);
        } else if (ids.length) {
          await InkEngine.call("select", ids.join(","), drag.add ? 1 : 0);
        }
        await ed.syncFromEngine();
        return true;
      }
      if (drag.kind === "touchpath") {
        const ids = [];
        (drag.points || []).forEach((pt) => {
          const id = ed.preciseHit(pt.x, pt.y);
          if (id && !ids.includes(id)) ids.push(id);
        });
        if (ids.length) await InkEngine.call("select", ids.join(","), drag.add ? 1 : 0);
        await ed.syncFromEngine();
        return true;
      }
      return drag.kind === "scale" || drag.kind === "rotate" || drag.kind === "skew" || drag.kind === "center";
    }

    function selectedCount() {
      return ((ed.state() && ed.state().selection) || []).length;
    }

    async function enterGroup() {
      const selected = ed.selectedObjects();
      const obj = selected[0];
      if (!obj || obj.type !== "group") {
        ed.setStatus("Selected object is not a group. Cannot enter.");
        return false;
      }
      await InkEngine.call("setCurrentLayer", obj.id);
      await InkEngine.call("clearSelection");
      await ed.syncFromEngine();
      ed.setStatus("Entered group " + (obj.label || obj.id) + ". Ctrl+Backspace leaves the group.");
      return true;
    }

    async function exitGroup() {
      const current = ed.scene.currentLayer;
      const parent = current ? ed.scene.parentOf(current) : null;
      if (!parent) return false;
      if (parent.type === "layer" || parent.type === "group") {
        await InkEngine.call("setCurrentLayer", parent.id);
        if (ed.scene.find(current) && ed.scene.find(current).type === "group") {
          await InkEngine.call("select", current, 0);
        } else {
          await InkEngine.call("clearSelection");
        }
        await ed.syncFromEngine();
        ed.setStatus("Left group.");
        return true;
      }
      return false;
    }

    async function onDblClick(p) {
      const hit = ed.preciseHit(p.x, p.y);
      if (!hit) {
        await exitGroup();
        return true;
      }
      const selected = ed.selectedObjects();
      const obj = selected[0] || ed.scene.find(hit);
      if (obj && obj.type === "group") {
        await InkEngine.call("select", obj.id, 0);
        await enterGroup();
        return true;
      }
      await ed.setTool("node");
      return true;
    }

    async function cycleAt(p, deltaY, add) {
      const hits = [];
      const items = ed.scene.queryBox(p.x, p.y, p.x, p.y);
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        const box = item.box;
        if (p.x < box.x0 || p.x > box.x1 || p.y < box.y0 || p.y > box.y1) continue;
        const id = ed.scene.selectableId(item.id, ed.scene.currentLayer, false);
        if (id && !hits.includes(id)) hits.push(id);
      }
      if (!hits.length) return;
      const selected = (ed.state() && ed.state().selection) || [];
      let idx = hits.indexOf(selected[0]);
      if (idx < 0) idx = deltaY < 0 ? -1 : 0;
      idx = (idx + (deltaY < 0 ? 1 : -1) + hits.length) % hits.length;
      await InkEngine.call("select", hits[idx], add ? 1 : 0);
      state.mode = "scale";
      await ed.syncFromEngine();
    }

    async function cycle(dir) {
      const items = ed.scene.drawList.map((item) => item.id);
      if (!items.length) return;
      const selected = (ed.state() && ed.state().selection) || [];
      let idx = selected.length ? items.indexOf(selected[selected.length - 1]) : -1;
      idx = (idx + dir + items.length) % items.length;
      await InkEngine.call("select", items[idx], 0);
      state.mode = "scale";
      await ed.syncFromEngine();
    }

    async function nudge(dx, dy) {
      if (!(ed.state() && ed.state().selection && ed.state().selection.length)) return;
      await InkEngine.call("beginUndo");
      await InkEngine.call("translate", dx, dy);
      await transformPaints([1, 0, 0, 1, dx, dy]);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function stamp() {
      if (!(ed.state() && ed.state().selection && ed.state().selection.length)) return;
      const svg = await InkEngine.saveSvg();
      const sel = (ed.state().selection || []).join(",");
      await InkEngine.run("duplicate");
      await InkEngine.call("select", sel, 0);
      await ed.syncFromEngine();
      return svg;
    }

    global.addEventListener("keydown", async (evt) => {
      if (evt.target && evt.target.matches && evt.target.matches("input, textarea, select")) return;
      const active = document.querySelector(".tool.active");
      if (!active || active.dataset.tool !== "select") return;
      const step = evt.shiftKey ? NUDGE * 10 : (evt.altKey ? NUDGE / 10 : NUDGE);
      if (evt.key === "ArrowLeft") { evt.preventDefault(); await nudge(-step, 0); }
      if (evt.key === "ArrowRight") { evt.preventDefault(); await nudge(step, 0); }
      if (evt.key === "ArrowUp") { evt.preventDefault(); await nudge(0, -step); }
      if (evt.key === "ArrowDown") { evt.preventDefault(); await nudge(0, step); }
      if (evt.key === "Tab") { evt.preventDefault(); await cycle(evt.shiftKey ? -1 : 1); }
      if (evt.code === "Space") { await stamp(); }
      if (evt.key === "Escape") { await InkEngine.call("clearSelection"); await ed.syncFromEngine(); }
      if (evt.key === "[" || evt.key === "]") {
        const box = geomBox();
        if (!box) return;
        const f = evt.key === "]" ? 1.05 : 1 / 1.05;
        await InkEngine.call("beginUndo");
        await scaleSelection(f, f, box.x + box.w / 2, box.y + box.h / 2);
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      }
      if (evt.key === "<" || evt.key === "," || evt.key === ">" || evt.key === ".") {
        await rotateBy((evt.key === ">" || evt.key === ".") ? 15 : -15);
      }
    });

    global.addEventListener("ink-sync", refreshToolbar);
    document.getElementById("toolbox").addEventListener("click", () => setTimeout(refreshToolbar, 0));

    global.InkSelect = {
      draw, onDown, onMove, onUp, onDblClick, refreshToolbar, state, stamp, itemsInBox, geomBox,
      enterGroup, exitGroup, cycleAt, transformPaints,
    };
    refreshToolbar();
  });
})(window);
