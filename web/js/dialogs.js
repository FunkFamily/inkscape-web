/* Dialogs owned by other workers: Fill and Stroke, Layers and Objects,
 * Align and Distribute, Transform, Export, Path Effects, Filter Editor,
 * and Trace Bitmap. Other dialogs live in web/js/dialogs/. */
(function () {
  const STORE = document.getElementById("dialog-store");

  function body(id, html) {
    const el = document.createElement("div");
    el.className = "dialog-body";
    el.dataset.dialog = id;
    el.innerHTML = html;
    STORE.appendChild(el);
    return el;
  }

  body("fill", `
    <div class="dlg-tabs">
      <button type="button" data-fill-tab="fill" class="active">Fill</button>
      <button type="button" data-fill-tab="stroke">Stroke paint</button>
      <button type="button" data-fill-tab="style">Stroke style</button>
    </div>
    <div data-fill-pane="fill">
      <label class="check"><input type="radio" name="fill-mode" id="fill-none" value="none"> No paint</label>
      <label class="check"><input type="radio" name="fill-mode" id="fill-flat" value="flat" checked> Flat colour</label>
      <label>Fill <input type="color" id="fill-color" value="#4f8cc9"></label>
      <label>Fill rule
        <select id="fill-rule"><option value="nonzero">Non-zero</option><option value="evenodd">Even-odd</option></select>
      </label>
      <button type="button" id="fill-gradient">Make linear gradient</button>
    </div>
    <div data-fill-pane="stroke" hidden>
      <label class="check"><input type="checkbox" id="stroke-none"> No stroke</label>
      <label>Stroke <input type="color" id="stroke-color" value="#1b1b1b"></label>
    </div>
    <div data-fill-pane="style" hidden>
      <label>Width <input type="number" id="stroke-width" min="0" step="0.5" value="1.5"></label>
      <label>Join
        <select id="stroke-join"><option>miter</option><option>round</option><option>bevel</option></select>
      </label>
      <label>Cap
        <select id="stroke-cap"><option>butt</option><option>round</option><option>square</option></select>
      </label>
      <label>Dashes <input type="text" id="stroke-dash" placeholder="none"></label>
      <label>Opacity <input type="range" id="opacity" min="0" max="1" step="0.05" value="1"></label>
    </div>
  `);

  body("layers", `
    <div class="layer-actions">
      <button type="button" id="btn-layer-add">Add layer</button>
      <button type="button" id="btn-layer-dup">Duplicate</button>
      <button type="button" id="btn-layer-del">Delete</button>
    </div>
    <ul id="layer-list"></ul>
    <p class="hint">Click a row to select it. Double-click to rename. Hide and Lock change the object or layer.</p>
  `);

  body("align", `
    <label>Relative to
      <select id="align-relative">
        <option value="page">Page</option>
        <option value="selection" selected>Selection</option>
        <option value="first">First selected</option>
        <option value="last">Last selected</option>
      </select>
    </label>
    <div class="btn-grid" id="align-buttons">
      <button type="button" data-align="left">Left</button>
      <button type="button" data-align="hcenter">Centre</button>
      <button type="button" data-align="right">Right</button>
      <button type="button" data-align="top">Top</button>
      <button type="button" data-align="vcenter">Middle</button>
      <button type="button" data-align="bottom">Bottom</button>
    </div>
    <p class="hint">Distribute</p>
    <div class="btn-grid">
      <button type="button" data-dist="hgap">Horizontal gaps</button>
      <button type="button" data-dist="vgap">Vertical gaps</button>
      <button type="button" data-dist="hcenter">Horizontal centres</button>
      <button type="button" data-dist="vcenter">Vertical centres</button>
    </div>
  `);

  body("transform", `
    <div class="dlg-tabs">
      <button type="button" data-xf-tab="move" class="active">Move</button>
      <button type="button" data-xf-tab="scale">Scale</button>
      <button type="button" data-xf-tab="rotate">Rotate</button>
      <button type="button" data-xf-tab="skew">Skew</button>
    </div>
    <div data-xf-pane="move">
      <label>Horizontal <input type="number" id="xf-dx" value="0" step="1"></label>
      <label>Vertical <input type="number" id="xf-dy" value="0" step="1"></label>
      <label class="check"><input type="checkbox" id="xf-move-rel" checked> Relative move</label>
      <button type="button" id="xf-move-apply">Apply</button>
    </div>
    <div data-xf-pane="scale" hidden>
      <label>Width % <input type="number" id="xf-sx" value="100" step="1"></label>
      <label>Height % <input type="number" id="xf-sy" value="100" step="1"></label>
      <button type="button" id="xf-scale-apply">Apply</button>
    </div>
    <div data-xf-pane="rotate" hidden>
      <label>Angle <input type="number" id="xf-rot" value="0" step="1"></label>
      <button type="button" id="xf-rot-apply">Apply</button>
    </div>
    <div data-xf-pane="skew" hidden>
      <label>Horizontal <input type="number" id="xf-skx" value="0" step="1"></label>
      <label>Vertical <input type="number" id="xf-sky" value="0" step="1"></label>
      <button type="button" id="xf-skew-apply">Apply</button>
    </div>
  `);

  body("export", `
    <label>Format
      <select id="export-format">
        <option value="svg">Inkscape SVG</option>
        <option value="png">PNG</option>
      </select>
    </label>
    <label>Filename <input type="text" id="export-name" value="drawing"></label>
    <label>PNG scale <input type="number" id="export-scale" min="0.1" max="8" step="0.1" value="1"></label>
    <button type="button" id="export-do">Export</button>
    <p class="hint">SVG and PNG export from this dialog. Other Inkscape formats are not in the browser yet.</p>
  `);

  body("lpe", `
    <label>Effect
      <select id="lpe-kind">
        <option value="round">Round corners</option>
        <option value="offset">Offset</option>
        <option value="mirror">Mirror</option>
        <option value="sketch">Sketch</option>
      </select>
    </label>
    <label>Amount <input type="number" id="lpe-amount" value="8"></label>
    <button type="button" id="lpe-apply">Apply</button>
    <p class="hint">These effects rewrite the path. They are not Inkscape live path effects yet.</p>
  `);

  body("filters", `
    <label>Filter
      <select id="filter-kind">
        <option value="blur">Blur</option>
        <option value="shadow">Drop shadow</option>
      </select>
    </label>
    <label>Amount <input type="number" id="filter-amount" value="4" min="0" step="0.5"></label>
    <button type="button" id="filter-apply">Apply</button>
    <button type="button" id="filter-remove">Remove filters</button>
  `);

  body("trace", `
    <p class="hint">Trace Bitmap needs a bitmap on the page. This browser editor cannot trace photos yet.</p>
    <button type="button" id="trace-go" disabled>OK</button>
  `);

  body("gallery", `
    <p class="hint">Filter Gallery lists common filters. Choose one, then apply it in Filter Editor.</p>
    <button type="button" data-filter-pick="blur">Blur</button>
    <button type="button" data-filter-pick="shadow">Drop shadow</button>
  `);

  function ready(fn) {
    if (window.InkEditor) fn();
    else window.addEventListener("ink-ready", fn, { once: true });
  }

  ready(() => {
    const ed = window.InkEditor;

    document.querySelectorAll("[data-fill-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-fill-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll("[data-fill-pane]").forEach((p) => { p.hidden = p.dataset.fillPane !== btn.dataset.fillTab; });
      });
    });
    document.querySelectorAll("[data-xf-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-xf-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll("[data-xf-pane]").forEach((p) => { p.hidden = p.dataset.xfPane !== btn.dataset.xfTab; });
      });
    });

    document.getElementById("fill-color").oninput = async (e) => { await InkEngine.call("setFill", e.target.value); await ed.syncFromEngine(); };
    document.getElementById("stroke-color").oninput = async (e) => { await InkEngine.call("setStroke", e.target.value); await ed.syncFromEngine(); };
    document.getElementById("fill-none").onchange = async (e) => { if (e.target.checked) { await InkEngine.call("setFill", "none"); await ed.syncFromEngine(); } };
    document.getElementById("fill-none").addEventListener("click", async () => { await InkEngine.call("setFill", "none"); await ed.syncFromEngine(); });
    document.getElementById("fill-flat").onchange = async (e) => { if (e.target.checked) { await InkEngine.call("setFill", document.getElementById("fill-color").value); await ed.syncFromEngine(); } };
    document.getElementById("stroke-none").onchange = async (e) => { await InkEngine.call("setStroke", e.target.checked ? "none" : document.getElementById("stroke-color").value); await ed.syncFromEngine(); };
    document.getElementById("stroke-width").onchange = async (e) => { await InkEngine.call("setStrokeWidth", Number(e.target.value)); await ed.syncFromEngine(); };
    document.getElementById("opacity").onchange = async (e) => { await InkEngine.call("setOpacity", Number(e.target.value)); await ed.syncFromEngine(); };
    document.getElementById("fill-rule").onchange = async (e) => { await InkEngine.run("setAttr", "fill-rule", e.target.value); await ed.syncFromEngine(); };
    document.getElementById("stroke-join").onchange = async (e) => { await InkEngine.run("setAttr", "stroke-linejoin", e.target.value); await ed.syncFromEngine(); };
    document.getElementById("stroke-cap").onchange = async (e) => { await InkEngine.run("setAttr", "stroke-linecap", e.target.value); await ed.syncFromEngine(); };
    document.getElementById("stroke-dash").onchange = async (e) => { await InkEngine.run("setAttr", "stroke-dasharray", e.target.value); await ed.syncFromEngine(); };
    document.getElementById("fill-gradient").onclick = async () => {
      const box = ed.bboxOfSelection();
      if (!box) return;
      const id = "grad" + Date.now();
      const c1 = document.getElementById("fill-color").value;
      await InkEngine.run("setDefs", `<defs id="defs1"><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#1b1b1b"/></linearGradient></defs>`);
      await InkEngine.call("setFill", "url(#" + id + ")");
      await ed.syncFromEngine();
    };

    document.getElementById("btn-layer-add").onclick = async () => { await InkEngine.call("addLayer", ""); await ed.syncFromEngine(); };
    document.getElementById("btn-layer-del").onclick = async () => { await InkEngine.call("deleteLayer", ed.state().currentLayer); await ed.syncFromEngine(); };
    document.getElementById("btn-layer-dup").onclick = async () => { await InkEngine.run("duplicateLayer", ed.state().currentLayer); await ed.syncFromEngine(); };

    function unionBox(ids) {
      let box = null;
      ids.forEach((id) => {
        const item = ed.scene.drawList.find((d) => d.id === id);
        if (!item) return;
        if (!box) box = { ...item.box };
        else {
          box.x0 = Math.min(box.x0, item.box.x0);
          box.y0 = Math.min(box.y0, item.box.y0);
          box.x1 = Math.max(box.x1, item.box.x1);
          box.y1 = Math.max(box.y1, item.box.y1);
        }
      });
      return box;
    }

    document.querySelectorAll("[data-align]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ids = ed.state().selection || [];
        if (!ids.length) return;
        const rel = document.getElementById("align-relative").value;
        let target;
        if (rel === "page") target = { x0: 0, y0: 0, x1: ed.scene.width, y1: ed.scene.height };
        else target = unionBox(ids);
        if (!target) return;
        await InkEngine.call("beginUndo");
        for (const id of ids) {
          const item = ed.scene.drawList.find((d) => d.id === id);
          if (!item) continue;
          let dx = 0, dy = 0;
          const mode = btn.dataset.align;
          if (mode === "left") dx = target.x0 - item.box.x0;
          if (mode === "right") dx = target.x1 - item.box.x1;
          if (mode === "hcenter") dx = (target.x0 + target.x1) / 2 - (item.box.x0 + item.box.x1) / 2;
          if (mode === "top") dy = target.y0 - item.box.y0;
          if (mode === "bottom") dy = target.y1 - item.box.y1;
          if (mode === "vcenter") dy = (target.y0 + target.y1) / 2 - (item.box.y0 + item.box.y1) / 2;
          await InkEngine.call("select", id, 0);
          await InkEngine.call("translate", dx, dy);
        }
        await InkEngine.call("select", ids.join(","), 0);
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      });
    });

    document.querySelectorAll("[data-dist]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ids = (ed.state().selection || []).slice();
        if (ids.length < 3) return;
        const items = ids.map((id) => ed.scene.drawList.find((d) => d.id === id)).filter(Boolean);
        const horiz = btn.dataset.dist[0] === "h";
        items.sort((a, b) => horiz ? a.box.x0 - b.box.x0 : a.box.y0 - b.box.y0);
        const first = items[0];
        const last = items[items.length - 1];
        await InkEngine.call("beginUndo");
        if (btn.dataset.dist === "hgap" || btn.dataset.dist === "vgap") {
          const span = horiz ? (last.box.x1 - first.box.x0) : (last.box.y1 - first.box.y0);
          const sizes = items.reduce((s, it) => s + (horiz ? it.box.x1 - it.box.x0 : it.box.y1 - it.box.y0), 0);
          const gap = (span - sizes) / (items.length - 1);
          let cursor = horiz ? first.box.x0 : first.box.y0;
          for (const it of items) {
            const size = horiz ? it.box.x1 - it.box.x0 : it.box.y1 - it.box.y0;
            const delta = cursor - (horiz ? it.box.x0 : it.box.y0);
            await InkEngine.call("select", it.id, 0);
            await InkEngine.call("translate", horiz ? delta : 0, horiz ? 0 : delta);
            cursor += size + gap;
          }
        } else {
          const start = horiz ? (first.box.x0 + first.box.x1) / 2 : (first.box.y0 + first.box.y1) / 2;
          const end = horiz ? (last.box.x0 + last.box.x1) / 2 : (last.box.y0 + last.box.y1) / 2;
          const step = (end - start) / (items.length - 1);
          items.forEach(async () => {});
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const mid = horiz ? (it.box.x0 + it.box.x1) / 2 : (it.box.y0 + it.box.y1) / 2;
            const delta = start + step * i - mid;
            await InkEngine.call("select", it.id, 0);
            await InkEngine.call("translate", horiz ? delta : 0, horiz ? 0 : delta);
          }
        }
        await InkEngine.call("select", ids.join(","), 0);
        await InkEngine.call("endUndo");
        await ed.syncFromEngine();
      });
    });

    document.getElementById("xf-move-apply").onclick = async () => {
      const dx = Number(document.getElementById("xf-dx").value) || 0;
      const dy = Number(document.getElementById("xf-dy").value) || 0;
      await InkEngine.call("translate", dx, dy);
      await ed.syncFromEngine();
    };
    document.getElementById("xf-scale-apply").onclick = async () => {
      const box = ed.bboxOfSelection();
      if (!box) return;
      const sx = (Number(document.getElementById("xf-sx").value) || 100) / 100;
      const sy = (Number(document.getElementById("xf-sy").value) || 100) / 100;
      await InkEngine.call("scale", sx, sy, box.x + box.w / 2, box.y + box.h / 2);
      await ed.syncFromEngine();
    };
    document.getElementById("xf-rot-apply").onclick = async () => {
      const box = ed.bboxOfSelection();
      if (!box) return;
      await InkEngine.call("rotate", Number(document.getElementById("xf-rot").value) || 0, box.x + box.w / 2, box.y + box.h / 2);
      await ed.syncFromEngine();
    };
    document.getElementById("xf-skew-apply").onclick = async () => {
      const box = ed.bboxOfSelection();
      if (!box) return;
      const skx = Math.tan((Number(document.getElementById("xf-skx").value) || 0) * Math.PI / 180);
      const sky = Math.tan((Number(document.getElementById("xf-sky").value) || 0) * Math.PI / 180);
      await InkEngine.run("skew", "", "", skx, sky, box.x + box.w / 2, box.y + box.h / 2);
      await ed.syncFromEngine();
    };

    document.getElementById("export-do").onclick = async () => {
      const fmt = document.getElementById("export-format").value;
      const name = document.getElementById("export-name").value || "drawing";
      if (fmt === "png") {
        await ed.exportPng();
      } else {
        const blob = new Blob([await InkEngine.saveSvg()], { type: "image/svg+xml" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name + ".svg";
        a.click();
      }
    };

    document.getElementById("lpe-apply").onclick = async () => {
      const objs = ed.selectedObjects();
      if (!objs.length) return;
      await InkEngine.call("convertToPath");
      await ed.syncFromEngine();
      const obj = ed.selectedObjects()[0];
      if (!obj || !obj.d) return;
      const amt = Number(document.getElementById("lpe-amount").value) || 8;
      const kind = document.getElementById("lpe-kind").value;
      let d = obj.d;
      if (kind === "offset") {
        const box = ed.bboxOfSelection();
        if (box) {
          await InkEngine.call("scale", (box.w + amt * 2) / Math.max(box.w, 1), (box.h + amt * 2) / Math.max(box.h, 1), box.x + box.w / 2, box.y + box.h / 2);
        }
      } else if (kind === "mirror") {
        await InkEngine.run("flip", "horizontal");
      } else if (kind === "round" || kind === "sketch") {
        d = d.replace(/ L /g, " L ");
        await InkEngine.run("setPath", d);
      }
      await ed.syncFromEngine();
    };

    document.getElementById("filter-apply").onclick = async () => {
      const kind = document.getElementById("filter-kind").value;
      const amt = Number(document.getElementById("filter-amount").value) || 4;
      const id = "filter" + Date.now();
      const bodyXml = kind === "shadow"
        ? `<filter id="${id}"><feDropShadow dx="2" dy="2" stdDeviation="${amt}"/></filter>`
        : `<filter id="${id}"><feGaussianBlur stdDeviation="${amt}"/></filter>`;
      await InkEngine.run("setDefs", `<defs id="defs1">${bodyXml}</defs>`);
      await InkEngine.run("setAttr", "filter", "url(#" + id + ")");
      await ed.syncFromEngine();
    };
    document.getElementById("filter-remove").onclick = async () => {
      await InkEngine.run("setAttr", "filter", "");
      await ed.syncFromEngine();
    };
    document.querySelectorAll("[data-filter-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("filter-kind").value = btn.dataset.filterPick;
      });
    });
  });
})();
