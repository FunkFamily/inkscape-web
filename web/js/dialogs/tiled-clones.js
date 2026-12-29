/* Tiled Clones dialog. Follows Inkscape src/ui/dialog/clonetiler.cpp tabs and Create/Remove/Reset.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  D.register("clonetiler", `
    <div class="dlg-tabs">
      <button type="button" data-tc="sym" class="active">Symmetry</button>
      <button type="button" data-tc="shift">Shift</button>
      <button type="button" data-tc="scale">Scale</button>
      <button type="button" data-tc="rot">Rotation</button>
      <button type="button" data-tc="blur">Blur &amp; opacity</button>
      <button type="button" data-tc="color">Color</button>
      <button type="button" data-tc="trace">Trace</button>
    </div>
    <div data-tc-pane="sym">
      <label>Symmetry
        <select id="tc-sym">
          <option value="P1">P1: simple translation</option>
          <option value="P2">P2: 180° rotation</option>
          <option value="PM">PM: reflection</option>
          <option value="PG">PG: glide reflection</option>
          <option value="CM">CM: reflection + glide reflection</option>
          <option value="PMM">PMM: reflection + reflection</option>
          <option value="PMG">PMG: reflection + 180° rotation</option>
          <option value="PGG">PGG: glide reflection + 180° rotation</option>
          <option value="CMM">CMM: reflection + reflection + 180° rotation</option>
          <option value="P4">P4: 90° rotation</option>
          <option value="P4M">P4M: 90° rotation + 45° reflection</option>
          <option value="P4G">P4G: 90° rotation + 90° reflection</option>
          <option value="P3">P3: 120° rotation</option>
          <option value="P31M">P31M: reflection + 120° rotation, dense</option>
          <option value="P3M1">P3M1: reflection + 120° rotation, sparse</option>
          <option value="P6">P6: 60° rotation</option>
          <option value="P6M">P6M: reflection + 60° rotation</option>
        </select>
      </label>
      <p class="hint">Select one of the 17 symmetry groups for the tiling</p>
    </div>
    <div data-tc-pane="shift" hidden>
      <p>Shift X:</p>
      <label>Per row: <input type="number" id="tc-shift-x-row" value="0"> %</label>
      <label>Per column: <input type="number" id="tc-shift-x-col" value="0"> %</label>
      <label>Randomize: <input type="number" id="tc-shift-x-rand" value="0"> %</label>
      <p>Shift Y:</p>
      <label>Per row: <input type="number" id="tc-shift-y-row" value="0"> %</label>
      <label>Per column: <input type="number" id="tc-shift-y-col" value="0"> %</label>
      <label>Randomize: <input type="number" id="tc-shift-y-rand" value="0"> %</label>
      <label>Exponent: <input type="number" id="tc-exp" value="1" step="0.1"></label>
    </div>
    <div data-tc-pane="scale" hidden>
      <p>Scale X:</p>
      <label>Per row: <input type="number" id="tc-scale-x-row" value="0"> %</label>
      <label>Per column: <input type="number" id="tc-scale-x-col" value="0"> %</label>
      <p>Scale Y:</p>
      <label>Per row: <input type="number" id="tc-scale-y-row" value="0"> %</label>
      <label>Per column: <input type="number" id="tc-scale-y-col" value="0"> %</label>
    </div>
    <div data-tc-pane="rot" hidden>
      <p>Angle:</p>
      <label>Per row: <input type="number" id="tc-rot-row" value="0"> °</label>
      <label>Per column: <input type="number" id="tc-rot-col" value="0"> °</label>
      <label>Randomize: <input type="number" id="tc-rot-rand" value="0"> %</label>
    </div>
    <div data-tc-pane="blur" hidden>
      <p>Blur:</p>
      <label>Per row: <input type="number" id="tc-blur-row" value="0"> %</label>
      <label>Per column: <input type="number" id="tc-blur-col" value="0"> %</label>
      <p>Opacity:</p>
      <label>Per row: <input type="number" id="tc-op-row" value="0"> %</label>
      <label>Per column: <input type="number" id="tc-op-col" value="0"> %</label>
    </div>
    <div data-tc-pane="color" hidden>
      <label>Initial color: <input type="color" id="tc-color" value="#000000"></label>
      <label>H per row: <input type="number" id="tc-h-row" value="0"> %</label>
      <label>S per row: <input type="number" id="tc-s-row" value="0"> %</label>
      <label>L per row: <input type="number" id="tc-l-row" value="0"> %</label>
    </div>
    <div data-tc-pane="trace" hidden>
      <label class="check"><input type="checkbox" id="tc-trace"> Trace the drawing under the tiles</label>
      <p class="hint">1. Pick from the drawing:</p>
      <label class="check"><input type="radio" name="tc-pick" value="color" checked> Color</label>
      <label class="check"><input type="radio" name="tc-pick" value="opacity"> Opacity</label>
      <label class="check"><input type="radio" name="tc-pick" value="r"> R</label>
      <label class="check"><input type="radio" name="tc-pick" value="g"> G</label>
      <label class="check"><input type="radio" name="tc-pick" value="b"> B</label>
    </div>
    <label class="check"><input type="radio" name="tc-size" value="rc" checked> Rows, columns:</label>
    <label>Rows <input type="number" id="tile-rows" value="2" min="1" max="50" title="How many rows in the tiling"></label>
    <label>Columns <input type="number" id="tile-cols" value="2" min="1" max="50" title="How many columns in the tiling"></label>
    <label class="check"><input type="radio" name="tc-size" value="wh"> Width, height:</label>
    <label>Width <input type="number" id="tc-width" value="100"></label>
    <label>Height <input type="number" id="tc-height" value="100"></label>
    <p class="hint" id="tc-status">Nothing selected.</p>
    <div class="layer-actions">
      <button type="button" id="tile-apply" title="Create and tile the clones of the selection">Create</button>
      <button type="button" id="tc-unclump" title="Spread out clones to reduce clumping; can be applied repeatedly">Unclump</button>
      <button type="button" id="tc-remove" title="Remove existing tiled clones of the selected object (siblings only)">Remove</button>
      <button type="button" id="tc-reset" title="Reset all shifts, scales, rotates, opacity and color changes in the dialog to zero">Reset</button>
    </div>
  `);

  D.ready(() => {
    const root = document.querySelector('[data-dialog="clonetiler"]');
    D.tabs(root, "tc");

    function status() {
      const ids = D.selectedIds();
      const el = document.getElementById("tc-status");
      if (!ids.length) el.innerHTML = "Nothing selected.";
      else if (ids.length > 1) el.innerHTML = "More than one object selected.";
      else el.innerHTML = "Ready to tile the selection.";
    }

    document.getElementById("tile-apply").onclick = async () => {
      const ids = D.selectedIds();
      if (ids.length !== 1) {
        document.getElementById("tc-status").innerHTML = ids.length ? "If you want to clone several objects, group them and clone the group." : "Select an object to clone.";
        return;
      }
      const box = D.editor().bboxOfSelection();
      if (!box) return;
      let rows = Number(document.getElementById("tile-rows").value) || 2;
      let cols = Number(document.getElementById("tile-cols").value) || 2;
      if (document.querySelector('input[name="tc-size"]:checked').value === "wh") {
        cols = Math.max(1, Math.round((Number(document.getElementById("tc-width").value) || box.w) / Math.max(box.w, 1)));
        rows = Math.max(1, Math.round((Number(document.getElementById("tc-height").value) || box.h) / Math.max(box.h, 1)));
      }
      const shiftXRow = Number(document.getElementById("tc-shift-x-row").value) || 0;
      const shiftYCol = Number(document.getElementById("tc-shift-y-col").value) || 0;
      const rotRow = Number(document.getElementById("tc-rot-row").value) || 0;
      const rotCol = Number(document.getElementById("tc-rot-col").value) || 0;
      const src = ids[0];
      await D.mutateSvg((doc) => {
        const node = doc.getElementById(src);
        if (!node || !node.parentNode) return;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (r === 0 && c === 0) continue;
            const use = doc.createElementNS("http://www.w3.org/2000/svg", "use");
            const id = "clone" + Date.now() + "-" + r + "-" + c;
            use.setAttribute("id", id);
            use.setAttribute("x", "0");
            use.setAttribute("y", "0");
            use.setAttribute("href", "#" + src);
            use.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", "#" + src);
            use.setAttribute("inkscape:tiled-clone-of", "#" + src);
            const dx = c * box.w + (r * shiftXRow * box.w) / 100;
            const dy = r * box.h + (c * shiftYCol * box.h) / 100;
            const angle = r * rotRow + c * rotCol;
            let tf = "translate(" + dx + "," + dy + ")";
            if (angle) tf += " rotate(" + angle + "," + (box.x + box.w / 2) + "," + (box.y + box.h / 2) + ")";
            if (document.getElementById("tc-sym").value === "P2" && (r + c) % 2) {
              tf += " rotate(180," + (box.x + dx + box.w / 2) + "," + (box.y + dy + box.h / 2) + ")";
            }
            use.setAttribute("transform", tf);
            node.parentNode.appendChild(use);
          }
        }
      });
      D.record("Create tiled clones");
    };

    document.getElementById("tc-remove").onclick = async () => {
      const ids = D.selectedIds();
      if (ids.length !== 1) return;
      const src = ids[0];
      await D.mutateSvg((doc) => {
        doc.querySelectorAll("[inkscape\\:tiled-clone-of]").forEach((node) => {
          const of = node.getAttribute("inkscape:tiled-clone-of") || "";
          if (of === "#" + src || of === src) node.remove();
        });
      });
    };

    document.getElementById("tc-reset").onclick = () => {
      root.querySelectorAll("input[type=number]").forEach((input) => {
        if (input.id === "tile-rows" || input.id === "tile-cols") return;
        if (input.id === "tc-exp") input.value = "1";
        else if (input.id === "tc-width" || input.id === "tc-height") return;
        else input.value = "0";
      });
    };

    document.getElementById("tc-unclump").onclick = async () => {
      await D.mutateSvg((doc) => {
        doc.querySelectorAll("[inkscape\\:tiled-clone-of]").forEach((node) => {
          const t = node.getAttribute("transform") || "";
          const m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(t);
          if (!m) return;
          const dx = Number(m[1]) + (Math.random() - 0.5) * 4;
          const dy = Number(m[2]) + (Math.random() - 0.5) * 4;
          node.setAttribute("transform", t.replace(m[0], "translate(" + dx + "," + dy + ")"));
        });
      });
    };

    window.addEventListener("ink-sync", status);
    status();
  });
})();
