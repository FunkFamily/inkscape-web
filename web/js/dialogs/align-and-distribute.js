/* Align and Distribute dialog, matching Inkscape share/ui/align-and-distribute.ui
 * and src/actions/actions-object-align.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const C = window.InkDialogCommon;

  C.body("align", `
    <div id="align-object-pane">
      <div class="align-toolbar">
        <button type="button" id="align-on-canvas" title="Enable on-canvas alignment handles">On canvas</button>
        <button type="button" id="align-move-as-group" title="Treat selection as group">As group</button>
      </div>
      <label>Relative to:
        <select id="align-relative">
          <option value="last">Last selected</option>
          <option value="first">First selected</option>
          <option value="biggest">Biggest object</option>
          <option value="smallest">Smallest object</option>
          <option value="page">Page</option>
          <option value="page-margin">Page Margins</option>
          <option value="page-bleed">Page Bleed</option>
          <option value="drawing">Drawing</option>
          <option value="selection" selected>Selection Area</option>
        </select>
      </label>
      <p class="dlg-section">Align</p>
      <div class="icon-grid" id="align-buttons">
        <button type="button" data-align="right anchor" title="Align right edges of objects to the left edge of anchor">⇥</button>
        <button type="button" data-align="left" title="Align left edges">⇤</button>
        <button type="button" data-align="hcenter" title="Center on vertical axis">↔</button>
        <button type="button" data-align="right" title="Align right edges">⇥</button>
        <button type="button" data-align="left anchor" title="Align left edges of objects to the right edge of anchor">⇤</button>
        <button type="button" data-align-text="horizontal" title="Align text anchors horizontally">A↔</button>
        <button type="button" data-align="bottom anchor" title="Align bottom edges of objects to the top edge of anchor">↧</button>
        <button type="button" data-align="top" title="Align top edges">↥</button>
        <button type="button" data-align="vcenter" title="Center on horizontal axis">↕</button>
        <button type="button" data-align="bottom" title="Align bottom edges">↧</button>
        <button type="button" data-align="top anchor" title="Align top edges of objects to bottom edge of anchor">↥</button>
        <button type="button" data-align-text="vertical" title="Align text anchors vertically">A↕</button>
      </div>
      <p class="dlg-section">Distribute</p>
      <div class="icon-grid">
        <button type="button" data-dist="left" title="Distribute horizontally with even spacing between left edges">⇤</button>
        <button type="button" data-dist="hcenter" title="Distribute horizontally with even spacing between centers">↔</button>
        <button type="button" data-dist="right" title="Distribute horizontally with even spacing between right edges">⇥</button>
        <button type="button" data-dist="hgap" title="Distribute horizontally with even horizontal gaps">⇔</button>
        <button type="button" data-dist-text="horizontal" title="Distribute text anchors horizontally">A⇔</button>
        <button type="button" data-dist="top" title="Distribute vertically with even spacing between top edges">↥</button>
        <button type="button" data-dist="vcenter" title="Distribute vertically with even spacing between centers">↕</button>
        <button type="button" data-dist="bottom" title="Distribute vertically with even spacing between bottom edges">↧</button>
        <button type="button" data-dist="vgap" title="Distribute vertically with even vertical gaps">⇕</button>
        <button type="button" data-dist-text="vertical" title="Distribute text anchors vertically">A⇕</button>
      </div>
      <p class="dlg-section">Rearrange</p>
      <div class="icon-grid">
        <button type="button" data-rearrange="graph" title="Nicely arrange selected connector network">Graph</button>
        <button type="button" data-rearrange="exchange" title="Exchange positions of selected objects - selection order">Exchange</button>
        <button type="button" data-rearrange="exchangez" title="Exchange positions of selected objects - stacking order">Z-order</button>
        <button type="button" data-rearrange="rotate" title="Exchange positions of selected objects - rotate around center point">Rotate</button>
        <button type="button" data-rearrange="randomize" title="Randomize centers in both dimensions">Random</button>
        <button type="button" data-rearrange="unclump" title="Unclump objects: try to equalize edge-to-edge distances">Unclump</button>
      </div>
      <p class="dlg-section">Remove overlaps</p>
      <div class="align-overlap">
        <label>H <input type="number" id="remove-overlap-hgap" value="0" min="-1000" max="1000" title="Minimum horizontal gap (in pixel units) between bounding boxes"></label>
        <label>V <input type="number" id="remove-overlap-vgap" value="0" min="-1000" max="1000" title="Minimum vertical gap (in pixel units) between bounding boxes"></label>
        <button type="button" id="remove-overlap-button" title="Move objects as little as possible so that their bounding boxes do not overlap">Remove overlaps</button>
      </div>
    </div>
    <div id="align-node-pane" hidden>
      <label>Relative to:
        <select id="align-relative-node">
          <option value="last">Last selected</option>
          <option value="first">First selected</option>
          <option value="middle">Middle of selection</option>
          <option value="min">Min value</option>
          <option value="max">Max value</option>
        </select>
      </label>
      <div class="btn-row">
        <button type="button" id="align-node-horizontal" title="Align selected nodes to a common horizontal line">Align nodes horizontally</button>
        <button type="button" id="align-node-vertical" title="Align selected nodes to a common vertical line">Align nodes vertically</button>
      </div>
      <div class="btn-row">
        <button type="button" id="distribute-node-horizontal" title="Distribute selected nodes horizontally">Distribute nodes horizontally</button>
        <button type="button" id="distribute-node-vertical" title="Distribute selected nodes vertically">Distribute nodes vertically</button>
      </div>
    </div>
  `);

  function itemsFor(ids) {
    return ids.map((id) => {
      const item = C.itemById(id);
      const box = C.visualBox(id) || (item && item.box);
      if (!item || !box) return null;
      return { id, box, obj: item.obj, z: item.z };
    }).filter(Boolean);
  }

  function area(box) {
    return Math.max(0, box.x1 - box.x0) * Math.max(0, box.y1 - box.y0);
  }

  function targetBox(ids, relative, horiz) {
    const items = itemsFor(ids);
    if (!items.length) return null;
    if (relative === "page" || relative === "page-margin" || relative === "page-bleed") return C.pageBox();
    if (relative === "drawing") return C.drawingBox() || C.pageBox();
    if (relative === "selection") return C.unionBox(ids);
    if (relative === "first") return { ...items[0].box };
    if (relative === "last") return { ...items[items.length - 1].box };
    if (relative === "biggest" || relative === "smallest") {
      let best = items[0];
      items.forEach((it) => {
        const better = relative === "biggest" ? area(it.box) > area(best.box) : area(it.box) < area(best.box);
        if (better) best = it;
      });
      return { ...best.box };
    }
    return C.unionBox(ids);
  }

  function focusId(ids, relative) {
    const items = itemsFor(ids);
    if (!items.length) return null;
    if (relative === "first") return items[0].id;
    if (relative === "last") return items[items.length - 1].id;
    if (relative === "biggest" || relative === "smallest") {
      let best = items[0];
      items.forEach((it) => {
        const better = relative === "biggest" ? area(it.box) > area(best.box) : area(it.box) < area(best.box);
        if (better) best = it;
      });
      return best.id;
    }
    return null;
  }

  function alignFactors(token, anchor) {
    let mx0 = 0, mx1 = 0, sx0 = 0, sx1 = 0, my0 = 0, my1 = 0, sy0 = 0, sy1 = 0;
    if (!anchor) {
      if (token === "left") { mx0 = 1; sx0 = 1; }
      else if (token === "hcenter") { mx0 = 0.5; mx1 = 0.5; sx0 = 0.5; sx1 = 0.5; }
      else if (token === "right") { mx1 = 1; sx1 = 1; }
      else if (token === "top") { my0 = 1; sy0 = 1; }
      else if (token === "vcenter") { my0 = 0.5; my1 = 0.5; sy0 = 0.5; sy1 = 0.5; }
      else if (token === "bottom") { my1 = 1; sy1 = 1; }
    } else {
      if (token === "left") { mx1 = 1; sx0 = 1; }
      else if (token === "right") { mx0 = 1; sx1 = 1; }
      else if (token === "top") { my1 = 1; sy0 = 1; }
      else if (token === "bottom") { my0 = 1; sy1 = 1; }
    }
    return { mx0, mx1, sx0, sx1, my0, my1, sy0, sy1 };
  }

  async function alignObjects(spec) {
    const ids = C.selectedIds().slice();
    if (!ids.length) return;
    const parts = spec.split(/\s+/);
    const anchor = parts.includes("anchor");
    const token = parts.find((p) => ["left", "hcenter", "right", "top", "vcenter", "bottom"].includes(p));
    if (!token) return;
    const relative = document.getElementById("align-relative").value;
    const group = document.getElementById("align-move-as-group").classList.contains("active");
    const f = alignFactors(token, anchor);
    const target = targetBox(ids, relative, token === "left" || token === "hcenter" || token === "right");
    if (!target) return;
    const mp = {
      x: f.mx0 * target.x0 + f.mx1 * target.x1,
      y: f.my0 * target.y0 + f.my1 * target.y1,
    };
    const focus = focusId(ids, relative);
    const moves = [];
    if (group) {
      const groupIds = focus ? ids.filter((id) => id !== focus) : ids;
      const gb = C.unionBox(groupIds.length ? groupIds : ids);
      if (!gb) return;
      const sp = { x: f.sx0 * gb.x0 + f.sx1 * gb.x1, y: f.sy0 * gb.y0 + f.sy1 * gb.y1 };
      const dx = mp.x - sp.x, dy = mp.y - sp.y;
      groupIds.forEach((id) => moves.push({ id, dx, dy }));
    } else {
      ids.forEach((id) => {
        if (focus && id === focus) return;
        const box = C.visualBox(id);
        if (!box) return;
        const sp = { x: f.sx0 * box.x0 + f.sx1 * box.x1, y: f.sy0 * box.y0 + f.sy1 * box.y1 };
        moves.push({ id, dx: mp.x - sp.x, dy: mp.y - sp.y });
      });
    }
    await C.translateIds(moves);
  }

  function textAnchor(item) {
    const obj = item.obj;
    if (obj.type === "text") return { x: obj.x, y: obj.y };
    const box = item.box;
    return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  }

  async function alignText(dir) {
    const ids = C.selectedIds().slice();
    const items = itemsFor(ids);
    if (!items.length) return;
    const relative = document.getElementById("align-relative").value;
    const target = targetBox(ids, relative, dir === "horizontal");
    const focus = focusId(ids, relative);
    const focusItem = focus ? C.itemById(focus) : items[0];
    const anchor = textAnchor(focusItem);
    const moves = [];
    items.forEach((it) => {
      if (focus && it.id === focus) return;
      const a = textAnchor(it);
      moves.push({
        id: it.id,
        dx: dir === "vertical" ? anchor.x - a.x : 0,
        dy: dir === "horizontal" ? anchor.y - a.y : 0,
      });
    });
    await C.translateIds(moves);
  }

  async function distribute(token) {
    const ids = C.selectedIds().slice();
    const items = itemsFor(ids);
    if (items.length < 2) return;
    const horiz = token[0] === "h" || token === "left" || token === "right";
    const gap = token === "hgap" || token === "vgap";
    let a = 0.5, b = 0.5;
    if (token === "left" || token === "top") { a = 1; b = 0; }
    if (token === "right" || token === "bottom") { a = 0; b = 1; }
    const sorted = items.slice().sort((p, q) => {
      const pa = horiz ? a * p.box.x0 + b * p.box.x1 : a * p.box.y0 + b * p.box.y1;
      const qa = horiz ? a * q.box.x0 + b * q.box.x1 : a * q.box.y0 + b * q.box.y1;
      return pa - qa;
    });
    const moves = [];
    if (gap) {
      const dist = horiz ? (sorted[sorted.length - 1].box.x1 - sorted[0].box.x0) : (sorted[sorted.length - 1].box.y1 - sorted[0].box.y0);
      const span = sorted.reduce((s, it) => s + (horiz ? it.box.x1 - it.box.x0 : it.box.y1 - it.box.y0), 0);
      const step = (dist - span) / (sorted.length - 1);
      let pos = horiz ? sorted[0].box.x0 : sorted[0].box.y0;
      sorted.forEach((it) => {
        const cur = horiz ? it.box.x0 : it.box.y0;
        const delta = pos - cur;
        moves.push({ id: it.id, dx: horiz ? delta : 0, dy: horiz ? 0 : delta });
        pos += (horiz ? it.box.x1 - it.box.x0 : it.box.y1 - it.box.y0) + step;
      });
    } else {
      const firstA = horiz ? a * sorted[0].box.x0 + b * sorted[0].box.x1 : a * sorted[0].box.y0 + b * sorted[0].box.y1;
      const lastA = horiz ? a * sorted[sorted.length - 1].box.x0 + b * sorted[sorted.length - 1].box.x1 : a * sorted[sorted.length - 1].box.y0 + b * sorted[sorted.length - 1].box.y1;
      const step = (lastA - firstA) / (sorted.length - 1);
      sorted.forEach((it, i) => {
        const cur = horiz ? a * it.box.x0 + b * it.box.x1 : a * it.box.y0 + b * it.box.y1;
        const delta = firstA + step * i - cur;
        moves.push({ id: it.id, dx: horiz ? delta : 0, dy: horiz ? 0 : delta });
      });
    }
    await C.translateIds(moves);
  }

  async function distributeText(dir) {
    const ids = C.selectedIds().slice();
    const items = itemsFor(ids);
    if (items.length < 2) return;
    const horiz = dir === "horizontal";
    const sorted = items.slice().sort((p, q) => horiz ? textAnchor(p).x - textAnchor(q).x : textAnchor(p).y - textAnchor(q).y);
    const start = horiz ? textAnchor(sorted[0]).x : textAnchor(sorted[0]).y;
    const end = horiz ? textAnchor(sorted[sorted.length - 1]).x : textAnchor(sorted[sorted.length - 1]).y;
    const step = (end - start) / (sorted.length - 1);
    const moves = sorted.map((it, i) => {
      const a = textAnchor(it);
      return { id: it.id, dx: horiz ? start + step * i - a.x : 0, dy: horiz ? 0 : start + step * i - a.y };
    });
    await C.translateIds(moves);
  }

  function centerOf(item) {
    const box = item.box;
    return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  }

  async function rearrange(kind) {
    const ids = C.selectedIds().slice();
    const items = itemsFor(ids);
    if (items.length < 2) return;
    const centers = items.map((it) => ({ id: it.id, ...centerOf(it), z: it.z || 0 }));
    let order = centers.slice();
    if (kind === "exchangez") order.sort((a, b) => a.z - b.z);
    if (kind === "rotate") {
      const cx = centers.reduce((s, c) => s + c.x, 0) / centers.length;
      const cy = centers.reduce((s, c) => s + c.y, 0) / centers.length;
      order.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    }
    if (kind === "randomize") {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    if (kind === "exchange" || kind === "exchangez" || kind === "rotate" || kind === "randomize") {
      const dest = centers.map((c) => ({ x: c.x, y: c.y }));
      const moves = order.map((src, i) => ({
        id: src.id,
        dx: dest[i].x - src.x,
        dy: dest[i].y - src.y,
      }));
      await C.translateIds(moves);
      return;
    }
    if (kind === "unclump" || kind === "graph") {
      const box = C.unionBox(ids);
      if (!box) return;
      const cols = Math.ceil(Math.sqrt(items.length));
      const rows = Math.ceil(items.length / cols);
      const cw = (box.x1 - box.x0) / cols;
      const ch = (box.y1 - box.y0) / rows;
      const sorted = items.slice().sort((a, b) => centerOf(a).y - centerOf(b).y || centerOf(a).x - centerOf(b).x);
      const moves = sorted.map((it, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const tx = box.x0 + cw * (col + 0.5);
        const ty = box.y0 + ch * (row + 0.5);
        const c = centerOf(it);
        return { id: it.id, dx: tx - c.x, dy: ty - c.y };
      });
      await C.translateIds(moves);
    }
  }

  async function removeOverlaps() {
    const ids = C.selectedIds().slice();
    let items = itemsFor(ids).map((it) => ({ id: it.id, box: { ...it.box } }));
    if (items.length < 2) return;
    const hgap = Number(document.getElementById("remove-overlap-hgap").value) || 0;
    const vgap = Number(document.getElementById("remove-overlap-vgap").value) || 0;
    const dx = {}, dy = {};
    items.forEach((it) => { dx[it.id] = 0; dy[it.id] = 0; });
    for (let n = 0; n < 40; n++) {
      let moved = false;
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          const ax0 = a.box.x0 + dx[a.id], ax1 = a.box.x1 + dx[a.id];
          const ay0 = a.box.y0 + dy[a.id], ay1 = a.box.y1 + dy[a.id];
          const bx0 = b.box.x0 + dx[b.id], bx1 = b.box.x1 + dx[b.id];
          const by0 = b.box.y0 + dy[b.id], by1 = b.box.y1 + dy[b.id];
          const ox = Math.min(ax1, bx1) - Math.max(ax0, bx0) + hgap;
          const oy = Math.min(ay1, by1) - Math.max(ay0, by0) + vgap;
          if (ox > 0 && oy > 0) {
            if (ox < oy) {
              const push = ox / 2;
              if ((ax0 + ax1) / 2 < (bx0 + bx1) / 2) { dx[a.id] -= push; dx[b.id] += push; }
              else { dx[a.id] += push; dx[b.id] -= push; }
            } else {
              const push = oy / 2;
              if ((ay0 + ay1) / 2 < (by0 + by1) / 2) { dy[a.id] -= push; dy[b.id] += push; }
              else { dy[a.id] += push; dy[b.id] -= push; }
            }
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    await C.translateIds(items.map((it) => ({ id: it.id, dx: dx[it.id], dy: dy[it.id] })));
  }

  async function alignNodes(dir) {
    const nodes = await InkEngine.nodes();
    if (!nodes || !nodes.length) return;
    const rel = document.getElementById("align-relative-node").value;
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    let tx, ty;
    if (rel === "first") { tx = nodes[0].x; ty = nodes[0].y; }
    else if (rel === "last") { tx = nodes[nodes.length - 1].x; ty = nodes[nodes.length - 1].y; }
    else if (rel === "min") { tx = Math.min(...xs); ty = Math.min(...ys); }
    else if (rel === "max") { tx = Math.max(...xs); ty = Math.max(...ys); }
    else { tx = xs.reduce((s, v) => s + v, 0) / xs.length; ty = ys.reduce((s, v) => s + v, 0) / ys.length; }
    await InkEngine.call("beginUndo");
    for (const n of nodes) {
      await InkEngine.call("moveNode", n.i, dir === "vertical" ? tx : n.x, dir === "horizontal" ? ty : n.y);
    }
    await InkEngine.call("endUndo");
    await C.sync();
  }

  async function distributeNodes(dir) {
    const nodes = await InkEngine.nodes();
    if (!nodes || nodes.length < 3) return;
    const horiz = dir === "horizontal";
    const sorted = nodes.slice().sort((a, b) => horiz ? a.x - b.x : a.y - b.y);
    const start = horiz ? sorted[0].x : sorted[0].y;
    const end = horiz ? sorted[sorted.length - 1].x : sorted[sorted.length - 1].y;
    const step = (end - start) / (sorted.length - 1);
    await InkEngine.call("beginUndo");
    for (let i = 0; i < sorted.length; i++) {
      const n = sorted[i];
      await InkEngine.call("moveNode", n.i, horiz ? start + step * i : n.x, horiz ? n.y : start + step * i);
    }
    await InkEngine.call("endUndo");
    await C.sync();
  }

  function updateRelativeOptions() {
    const ids = C.selectedIds();
    const single = ids.length === 1;
    const sel = document.getElementById("align-relative");
    [...sel.options].forEach((opt) => {
      if (single) opt.hidden = !(opt.value === "page" || opt.value === "drawing" || opt.value === "page-margin" || opt.value === "page-bleed");
      else opt.hidden = false;
    });
    if (single && sel.value !== "page" && sel.value !== "drawing") sel.value = "page";
    const nodeTool = C.editor() && document.querySelector(".tool.active") && document.querySelector(".tool.active").dataset.tool === "node";
    document.getElementById("align-object-pane").hidden = !!nodeTool;
    document.getElementById("align-node-pane").hidden = !nodeTool;
  }

  C.ready(() => {
    const saved = localStorage.getItem("inkscape-web-align-to");
    if (saved) document.getElementById("align-relative").value = saved;
    if (localStorage.getItem("inkscape-web-align-group") === "1") {
      document.getElementById("align-move-as-group").classList.add("active");
    }
    document.getElementById("align-relative").addEventListener("change", (e) => {
      localStorage.setItem("inkscape-web-align-to", e.target.value);
    });
    document.getElementById("align-move-as-group").addEventListener("click", (e) => {
      e.currentTarget.classList.toggle("active");
      localStorage.setItem("inkscape-web-align-group", e.currentTarget.classList.contains("active") ? "1" : "0");
    });
    document.getElementById("align-on-canvas").addEventListener("click", (e) => {
      e.currentTarget.classList.toggle("active");
      document.body.classList.toggle("align-on-canvas", e.currentTarget.classList.contains("active"));
    });
    document.querySelectorAll("[data-align]").forEach((btn) => btn.addEventListener("click", () => alignObjects(btn.dataset.align)));
    document.querySelectorAll("[data-align-text]").forEach((btn) => btn.addEventListener("click", () => alignText(btn.dataset.alignText)));
    document.querySelectorAll("[data-dist]").forEach((btn) => btn.addEventListener("click", () => distribute(btn.dataset.dist)));
    document.querySelectorAll("[data-dist-text]").forEach((btn) => btn.addEventListener("click", () => distributeText(btn.dataset.distText)));
    document.querySelectorAll("[data-rearrange]").forEach((btn) => btn.addEventListener("click", () => rearrange(btn.dataset.rearrange)));
    document.getElementById("remove-overlap-button").addEventListener("click", removeOverlaps);
    document.getElementById("align-node-horizontal").addEventListener("click", () => alignNodes("horizontal"));
    document.getElementById("align-node-vertical").addEventListener("click", () => alignNodes("vertical"));
    document.getElementById("distribute-node-horizontal").addEventListener("click", () => distributeNodes("horizontal"));
    document.getElementById("distribute-node-vertical").addEventListener("click", () => distributeNodes("vertical"));
    window.addEventListener("ink-sync", updateRelativeOptions);
    document.querySelectorAll(".tool").forEach((btn) => btn.addEventListener("click", () => setTimeout(updateRelativeOptions, 0)));
    updateRelativeOptions();
  });
})();
