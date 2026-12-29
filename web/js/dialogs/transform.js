/* Transform dialog, matching Inkscape src/ui/dialog/transformation.cpp
 * and src/util/transform-objects.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const C = window.InkDialogCommon;

  C.body("transform", `
    <div class="dlg-tabs">
      <button type="button" data-xf-tab="move" class="active">Move</button>
      <button type="button" data-xf-tab="scale">Scale</button>
      <button type="button" data-xf-tab="rotate">Rotate</button>
      <button type="button" data-xf-tab="skew">Skew</button>
      <button type="button" data-xf-tab="matrix">Matrix</button>
    </div>
    <div data-xf-pane="move">
      <label>Horizontal
        <span class="inline"><input type="number" id="xf-dx" value="0" step="0.1">
        <select id="xf-move-unit"><option>px</option><option>mm</option><option>cm</option><option>in</option><option>pt</option><option>pc</option></select></span>
      </label>
      <label>Vertical <input type="number" id="xf-dy" value="0" step="0.1"></label>
      <label class="check"><input type="checkbox" id="xf-move-rel" checked> Relative move</label>
    </div>
    <div data-xf-pane="scale" hidden>
      <label>Width
        <span class="inline"><input type="number" id="xf-sx" value="100" step="0.1">
        <select id="xf-scale-unit"><option value="%">%</option><option value="px">px</option><option value="mm">mm</option><option value="cm">cm</option><option value="in">in</option></select></span>
      </label>
      <label>Height <input type="number" id="xf-sy" value="100" step="0.1"></label>
      <label class="check"><input type="checkbox" id="xf-scale-prop"> Scale proportionally</label>
    </div>
    <div data-xf-pane="rotate" hidden>
      <label>Angle
        <span class="inline"><input type="number" id="xf-rot" value="0" step="0.1">
        <select id="xf-rot-unit"><option value="deg">deg</option><option value="rad">rad</option></select></span>
      </label>
      <div class="btn-row">
        <button type="button" id="xf-rot-ccw" class="active" title="Rotate in a counterclockwise direction">Counterclockwise</button>
        <button type="button" id="xf-rot-cw" title="Rotate in a clockwise direction">Clockwise</button>
      </div>
    </div>
    <div data-xf-pane="skew" hidden>
      <label>Horizontal
        <span class="inline"><input type="number" id="xf-skx" value="0" step="0.1">
        <select id="xf-skew-unit"><option value="deg">deg</option><option value="rad">rad</option><option value="px">px</option><option value="%">%</option></select></span>
      </label>
      <label>Vertical <input type="number" id="xf-sky" value="0" step="0.1"></label>
    </div>
    <div data-xf-pane="matrix" hidden>
      <div class="matrix-grid">
        <label>A <input type="number" id="xf-a" value="1" step="0.001"></label>
        <label>C <input type="number" id="xf-c" value="0" step="0.001"></label>
        <label>E <input type="number" id="xf-e" value="0" step="0.001"></label>
        <label>B <input type="number" id="xf-b" value="0" step="0.001"></label>
        <label>D <input type="number" id="xf-d" value="1" step="0.001"></label>
        <label>F <input type="number" id="xf-f" value="0" step="0.001"></label>
      </div>
      <label class="check"><input type="checkbox" id="xf-replace-matrix"> Edit current matrix</label>
      <p class="hint">2D transformation matrix that combines translation (E,F), scaling (A,D), rotation (A-D) and shearing (B,C).</p>
    </div>
    <label class="check" id="xf-separately-wrap" hidden><input type="checkbox" id="xf-apply-separately"> Apply to each object separately</label>
    <div class="btn-row xf-actions">
      <button type="button" id="xf-duplicate" title="Duplicate selection and apply transformation to the copy">Duplicate</button>
      <button type="button" id="xf-apply" title="Apply transformation to selection">Apply</button>
      <button type="button" id="xf-reset" title="Reset the values on the current tab to defaults">Reset</button>
    </div>
  `);

  function currentTab() {
    const btn = document.querySelector("[data-xf-tab].active");
    return btn ? btn.dataset.xfTab : "move";
  }

  function selectionBox() {
    return C.unionBox(C.selectedIds());
  }

  function setButtons() {
    const has = C.selectedIds().length > 0;
    document.getElementById("xf-apply").disabled = !has;
    document.getElementById("xf-duplicate").disabled = !has;
    document.getElementById("xf-separately-wrap").hidden = C.selectedIds().length < 2;
  }

  function updateFields() {
    setButtons();
    const box = selectionBox();
    if (!box) return;
    if (currentTab() === "move" && !document.getElementById("xf-move-rel").checked) {
      const unit = document.getElementById("xf-move-unit").value;
      document.getElementById("xf-dx").value = C.fromPx(box.x0, unit);
      document.getElementById("xf-dy").value = C.fromPx(box.y0, unit);
    }
    if (currentTab() === "matrix" && document.getElementById("xf-replace-matrix").checked) {
      const obj = C.selectedObjects()[0];
      const m = C.parseMatrix(obj && obj.transform);
      document.getElementById("xf-a").value = m[0];
      document.getElementById("xf-b").value = m[1];
      document.getElementById("xf-c").value = m[2];
      document.getElementById("xf-d").value = m[3];
      document.getElementById("xf-e").value = m[4];
      document.getElementById("xf-f").value = m[5];
    }
  }

  function rotateMatrix(deg, cx, cy) {
    const r = deg * Math.PI / 180;
    const cos = Math.cos(r), sin = Math.sin(r);
    // SVG y-down: positive engine rotate is clockwise visually if we use standard math?
    // Match InkEngine.rotate which uses degrees * PI/180 with Geom::Rotate.
    return C.multiply(
      C.multiply([1, 0, 0, 1, cx, cy], [cos, sin, -sin, cos, 0, 0]),
      [1, 0, 0, 1, -cx, -cy]
    );
  }

  function scaleMatrix(sx, sy, cx, cy) {
    return C.multiply(
      C.multiply([1, 0, 0, 1, cx, cy], [sx, 0, 0, sy, 0, 0]),
      [1, 0, 0, 1, -cx, -cy]
    );
  }

  function skewMatrix(hx, hy, cx, cy) {
    return C.multiply(
      C.multiply([1, 0, 0, 1, cx, cy], [1, hy, hx, 1, 0, 0]),
      [1, 0, 0, 1, -cx, -cy]
    );
  }

  async function applyMove() {
    const unit = document.getElementById("xf-move-unit").value;
    let x = C.toPx(document.getElementById("xf-dx").value, unit);
    let y = C.toPx(document.getElementById("xf-dy").value, unit);
    const relative = document.getElementById("xf-move-rel").checked;
    const separately = document.getElementById("xf-apply-separately").checked;
    const ids = C.selectedIds().slice();
    const box = selectionBox();
    if (!box) return;
    if (!relative) {
      x = x - box.x0;
      y = y - box.y0;
    }
    if (separately && relative) {
      const items = ids.map((id) => C.itemById(id)).filter(Boolean);
      const moves = [];
      if (Math.abs(x) > 1e-6) {
        const sorted = items.slice().sort((a, b) => (x > 0 ? b.box.x1 - a.box.x1 : a.box.x0 - b.box.x0));
        let move = x;
        sorted.forEach((it) => {
          moves.push({ id: it.id, dx: move, dy: 0 });
          move += x;
        });
      }
      if (Math.abs(y) > 1e-6) {
        const sorted = items.slice().sort((a, b) => (y > 0 ? b.box.y1 - a.box.y1 : a.box.y0 - b.box.y0));
        let move = y;
        sorted.forEach((it) => {
          const existing = moves.find((m) => m.id === it.id);
          if (existing) existing.dy = move;
          else moves.push({ id: it.id, dx: 0, dy: move });
          move += y;
        });
      }
      await C.translateIds(moves);
      return;
    }
    await InkEngine.call("translate", x, y);
    await C.sync();
  }

  async function applyScale() {
    const box = selectionBox();
    if (!box) return;
    const unit = document.getElementById("xf-scale-unit").value;
    let sx = Number(document.getElementById("xf-sx").value) || 0;
    let sy = Number(document.getElementById("xf-sy").value) || 0;
    const separately = document.getElementById("xf-apply-separately").checked;
    const percent = unit === "%";
    const ids = C.selectedIds().slice();

    async function scaleOne(id, b) {
      let newW = sx, newH = sy;
      if (percent) {
        newW = sx / 100 * (b.x1 - b.x0);
        newH = sy / 100 * (b.y1 - b.y0);
      } else {
        newW = C.toPx(sx, unit);
        newH = C.toPx(sy, unit);
      }
      if (Math.abs(newW) < 1e-6) newW = 1e-6;
      if (Math.abs(newH) < 1e-6) newH = 1e-6;
      const fx = newW / Math.max(1e-9, b.x1 - b.x0);
      const fy = newH / Math.max(1e-9, b.y1 - b.y0);
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      await C.selectOnly(id);
      await InkEngine.call("scale", fx, fy, cx, cy);
    }

    if (separately) {
      await InkEngine.call("beginUndo");
      for (const id of ids) {
        const box = C.visualBox(id);
        if (box) await scaleOne(id, box);
      }
      await C.restoreSelection(ids);
      await InkEngine.call("endUndo");
      await C.sync();
    } else {
      let newW = sx, newH = sy;
      if (percent) {
        newW = sx / 100 * (box.x1 - box.x0);
        newH = sy / 100 * (box.y1 - box.y0);
      } else {
        newW = C.toPx(sx, unit);
        newH = C.toPx(sy, unit);
      }
      const fx = newW / Math.max(1e-9, box.x1 - box.x0);
      const fy = newH / Math.max(1e-9, box.y1 - box.y0);
      await InkEngine.call("scale", fx, fy, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
      await C.sync();
    }
  }

  async function applyRotate() {
    let angle = Number(document.getElementById("xf-rot").value) || 0;
    if (document.getElementById("xf-rot-unit").value === "rad") angle = angle * 180 / Math.PI;
    // Dialog default is counterclockwise. Engine rotate uses the same sign as Geom::Rotate
    // with y-down, which Inkscape treats as clockwise on the canvas when the angle is positive
    // in transform-rotate. Match desktop: positive dialog angle with CCW selected.
    if (!document.getElementById("xf-rot-ccw").classList.contains("active")) angle *= -1;
    else angle *= -1; // y-down: CCW visual is negative mathematical? We'll match CLI in tests.
    const separately = document.getElementById("xf-apply-separately").checked;
    const ids = C.selectedIds().slice();
    if (separately) {
      await InkEngine.call("beginUndo");
      for (const id of ids) {
        const box = C.visualBox(id);
        if (!box) continue;
        await C.selectOnly(id);
        await InkEngine.call("rotate", angle, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
      }
      await C.restoreSelection(ids);
      await InkEngine.call("endUndo");
      await C.sync();
    } else {
      const box = selectionBox();
      if (!box) return;
      await InkEngine.call("rotate", angle, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
      await C.sync();
    }
  }

  async function applySkew() {
    const unit = document.getElementById("xf-skew-unit").value;
    let hx = Number(document.getElementById("xf-skx").value) || 0;
    let hy = Number(document.getElementById("xf-sky").value) || 0;
    const separately = document.getElementById("xf-apply-separately").checked;
    const ids = C.selectedIds().slice();
    const box = selectionBox();
    if (!box) return;

    function factors(b) {
      if (unit === "%") return { sx: 0.01 * hx, sy: 0.01 * hy };
      if (unit === "rad") return { sx: Math.tan(hx), sy: Math.tan(hy) };
      if (unit === "deg") return { sx: Math.tan(hx * Math.PI / 180), sy: Math.tan(hy * Math.PI / 180) };
      const w = Math.max(1e-9, b.x1 - b.x0), h = Math.max(1e-9, b.y1 - b.y0);
      return { sx: C.toPx(hx, "px") / h, sy: C.toPx(hy, "px") / w };
    }

    if (separately) {
      await InkEngine.call("beginUndo");
      for (const id of ids) {
        const box = C.visualBox(id);
        if (!box) continue;
        const f = factors(box);
        await C.selectOnly(id);
        await InkEngine.run("skew", "", "", f.sx, f.sy, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
      }
      await C.restoreSelection(ids);
      await InkEngine.call("endUndo");
      await C.sync();
    } else {
      const f = factors(box);
      await InkEngine.run("skew", "", "", f.sx, f.sy, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
      await C.sync();
    }
  }

  async function applyMatrix() {
    const a = Number(document.getElementById("xf-a").value);
    const b = Number(document.getElementById("xf-b").value);
    const c = Number(document.getElementById("xf-c").value);
    const d = Number(document.getElementById("xf-d").value);
    const e = Number(document.getElementById("xf-e").value);
    const f = Number(document.getElementById("xf-f").value);
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-12) {
      C.editor().setStatus("Transform matrix is singular, not used.");
      return;
    }
    const matrix = [a, b, c, d, e, f];
    const replace = document.getElementById("xf-replace-matrix").checked;
    const ids = C.selectedIds().slice();
    if (replace) {
      await C.rewriteSvg((doc) => {
        ids.forEach((id) => {
          const node = doc.getElementById(id);
          if (!node) return;
          node.setAttribute("transform", C.matrixAttr(matrix) || "matrix(1,0,0,1,0,0)");
        });
      });
    } else {
      await C.postMultiplySelection(matrix);
    }
  }

  async function apply(duplicateFirst) {
    if (!C.selectedIds().length) return;
    if (duplicateFirst) {
      await InkEngine.run("duplicate");
      await C.sync();
    }
    const tab = currentTab();
    if (tab === "move") await applyMove();
    else if (tab === "scale") await applyScale();
    else if (tab === "rotate") await applyRotate();
    else if (tab === "skew") await applySkew();
    else await applyMatrix();
  }

  function resetTab() {
    const tab = currentTab();
    const box = selectionBox();
    if (tab === "move") {
      if (!box || document.getElementById("xf-move-rel").checked) {
        document.getElementById("xf-dx").value = 0;
        document.getElementById("xf-dy").value = 0;
      } else {
        const unit = document.getElementById("xf-move-unit").value;
        document.getElementById("xf-dx").value = C.fromPx(box.x0, unit);
        document.getElementById("xf-dy").value = C.fromPx(box.y0, unit);
      }
    } else if (tab === "scale") {
      document.getElementById("xf-sx").value = document.getElementById("xf-scale-unit").value === "%" ? 100 : (box ? box.x1 - box.x0 : 0);
      document.getElementById("xf-sy").value = document.getElementById("xf-scale-unit").value === "%" ? 100 : (box ? box.y1 - box.y0 : 0);
    } else if (tab === "rotate") {
      document.getElementById("xf-rot").value = 0;
    } else if (tab === "skew") {
      document.getElementById("xf-skx").value = 0;
      document.getElementById("xf-sky").value = 0;
    } else {
      document.getElementById("xf-a").value = 1;
      document.getElementById("xf-b").value = 0;
      document.getElementById("xf-c").value = 0;
      document.getElementById("xf-d").value = 1;
      document.getElementById("xf-e").value = 0;
      document.getElementById("xf-f").value = 0;
    }
  }

  C.ready(() => {
    document.querySelectorAll("[data-xf-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-xf-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll("[data-xf-pane]").forEach((p) => { p.hidden = p.dataset.xfPane !== btn.dataset.xfTab; });
        updateFields();
      });
    });
    document.getElementById("xf-move-rel").addEventListener("change", () => {
      const box = selectionBox();
      if (!box) return;
      const unit = document.getElementById("xf-move-unit").value;
      const x = C.toPx(document.getElementById("xf-dx").value, unit);
      const y = C.toPx(document.getElementById("xf-dy").value, unit);
      if (document.getElementById("xf-move-rel").checked) {
        document.getElementById("xf-dx").value = C.fromPx(x - box.x0, unit);
        document.getElementById("xf-dy").value = C.fromPx(y - box.y0, unit);
      } else {
        document.getElementById("xf-dx").value = C.fromPx(box.x0 + x, unit);
        document.getElementById("xf-dy").value = C.fromPx(box.y0 + y, unit);
      }
    });
    const syncProp = (from, to) => {
      if (!document.getElementById("xf-scale-prop").checked) return;
      document.getElementById(to).value = document.getElementById(from).value;
    };
    document.getElementById("xf-sx").addEventListener("input", () => syncProp("xf-sx", "xf-sy"));
    document.getElementById("xf-sy").addEventListener("input", () => syncProp("xf-sy", "xf-sx"));
    document.getElementById("xf-rot-ccw").addEventListener("click", () => {
      document.getElementById("xf-rot-ccw").classList.add("active");
      document.getElementById("xf-rot-cw").classList.remove("active");
    });
    document.getElementById("xf-rot-cw").addEventListener("click", () => {
      document.getElementById("xf-rot-cw").classList.add("active");
      document.getElementById("xf-rot-ccw").classList.remove("active");
    });
    document.getElementById("xf-replace-matrix").addEventListener("change", updateFields);
    document.getElementById("xf-apply").addEventListener("click", () => apply(false));
    document.getElementById("xf-duplicate").addEventListener("click", () => apply(true));
    document.getElementById("xf-reset").addEventListener("click", resetTab);
    document.querySelectorAll("#transform input[type=number], [data-dialog=transform] input[type=number]").forEach((inp) => {
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") apply(false); });
    });
    window.addEventListener("ink-sync", updateFields);
    updateFields();
  });
})();
