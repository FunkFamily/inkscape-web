/* Transform dialog. Matches Inkscape 1.2 Transform dialog pages:
 * Move (relative/absolute), Scale, Rotate, Skew, Matrix.
 * Source: src/ui/dialog/transformation.cpp
 * Desktop checks: transform-translate / transform-scale / transform-rotate.
 */
(function (global) {
  function ready(fn) {
    if (global.InkEditor) fn();
    else global.addEventListener("ink-ready", fn, { once: true });
  }

  function whenDialog(fn) {
    const start = () => {
      const body = document.querySelector('.dialog-body[data-dialog="transform"]');
      if (body && global.InkEditor) fn(body);
      else setTimeout(start, 30);
    };
    start();
  }

  whenDialog((body) => {
    const ed = global.InkEditor;
    if (!body.querySelector('[data-xf-tab="matrix"]')) {
      const tabs = body.querySelector(".dlg-tabs");
      if (!tabs) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.xfTab = "matrix";
      btn.textContent = "Matrix";
      tabs.appendChild(btn);
      const pane = document.createElement("div");
      pane.dataset.xfPane = "matrix";
      pane.hidden = true;
      pane.innerHTML = '<label>A <input type="number" id="xf-a" value="1" step="0.1"></label>' +
        '<label>B <input type="number" id="xf-b" value="0" step="0.1"></label>' +
        '<label>C <input type="number" id="xf-c" value="0" step="0.1"></label>' +
        '<label>D <input type="number" id="xf-d" value="1" step="0.1"></label>' +
        '<label>E <input type="number" id="xf-e" value="0" step="0.1"></label>' +
        '<label>F <input type="number" id="xf-f" value="0" step="0.1"></label>' +
        '<button type="button" id="xf-matrix-apply">Apply</button>';
      body.appendChild(pane);
      btn.addEventListener("click", () => {
        body.querySelectorAll("[data-xf-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        body.querySelectorAll("[data-xf-pane]").forEach((p) => { p.hidden = p.dataset.xfPane !== "matrix"; });
      });
    }

    async function applyMove() {
      const dx = Number(document.getElementById("xf-dx").value) || 0;
      const dy = Number(document.getElementById("xf-dy").value) || 0;
      const rel = document.getElementById("xf-move-rel");
      const box = ed.bboxOfSelection();
      if (!box) return;
      await InkEngine.call("beginUndo");
      if (!rel || rel.checked) {
        // Inkscape relative vertical: positive Y is up (desktop yaxisdir = -1).
        await InkEngine.call("translate", dx, -dy);
      } else {
        await InkEngine.call("translate", dx - box.x, -dy - box.y);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function applyScale() {
      const box = ed.bboxOfSelection();
      if (!box) return;
      const sx = (Number(document.getElementById("xf-sx").value) || 100) / 100;
      const sy = (Number(document.getElementById("xf-sy").value) || 100) / 100;
      await InkEngine.call("beginUndo");
      await InkEngine.call("scale", sx, sy, box.x + box.w / 2, box.y + box.h / 2);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function applyRotate() {
      const box = ed.bboxOfSelection();
      if (!box) return;
      // Inkscape Transform rotate is counter-clockwise for positive angles.
      const angle = Number(document.getElementById("xf-rot").value) || 0;
      await InkEngine.call("beginUndo");
      await InkEngine.call("rotate", -angle, box.x + box.w / 2, box.y + box.h / 2);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function applySkew() {
      const box = ed.bboxOfSelection();
      if (!box) return;
      const skx = Math.tan((Number(document.getElementById("xf-skx").value) || 0) * Math.PI / 180);
      const sky = Math.tan((Number(document.getElementById("xf-sky").value) || 0) * Math.PI / 180);
      await InkEngine.call("beginUndo");
      await InkEngine.run("skew", "", "", skx, sky, box.x + box.w / 2, box.y + box.h / 2);
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    async function applyMatrix() {
      const a = Number(document.getElementById("xf-a").value);
      const b = Number(document.getElementById("xf-b").value);
      const c = Number(document.getElementById("xf-c").value);
      const d = Number(document.getElementById("xf-d").value);
      const e = Number(document.getElementById("xf-e").value);
      const f = Number(document.getElementById("xf-f").value);
      await InkEngine.call("beginUndo");
      await InkEngine.run("setAttr", "transform", "matrix(" + [a, b, c, d, e, f].join(",") + ")");
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    const move = document.getElementById("xf-move-apply");
    const scale = document.getElementById("xf-scale-apply");
    const rot = document.getElementById("xf-rot-apply");
    const skew = document.getElementById("xf-skew-apply");
    if (move) move.onclick = applyMove;
    if (scale) scale.onclick = applyScale;
    if (rot) rot.onclick = applyRotate;
    if (skew) skew.onclick = applySkew;
    const matrixBtn = document.getElementById("xf-matrix-apply");
    if (matrixBtn) matrixBtn.onclick = applyMatrix;

    global.InkTransform = { applyMove, applyScale, applyRotate, applySkew, applyMatrix };
  });
})(window);
