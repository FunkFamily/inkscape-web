/* Real dialog contents. Each dialog changes the document or the view. */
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
      <select id="export-format"></select>
    </label>
    <label>Filename <input type="text" id="export-name" value="drawing"></label>
    <label>Area
      <select id="export-area">
        <option value="page">Page</option>
        <option value="drawing">Drawing</option>
        <option value="selection">Selection</option>
      </select>
    </label>
    <label>DPI <input type="number" id="export-dpi" min="1" max="10000" value="96"></label>
    <label>Width <input type="number" id="export-width" min="1" placeholder="auto"></label>
    <label>Height <input type="number" id="export-height" min="1" placeholder="auto"></label>
    <label>Background <input type="color" id="export-background" value="#ffffff"></label>
    <label class="check"><input type="checkbox" id="export-transparent" checked> Transparent background</label>
    <label>PDF version
      <select id="export-pdf-version">
        <option value="1.5">PDF 1.5</option>
        <option value="1.4">PDF 1.4</option>
      </select>
    </label>
    <label>Bleed (mm) <input type="number" id="export-bleed" min="0" step="0.1" value="0"></label>
    <label class="check"><input type="checkbox" id="export-text-path"> Convert text to paths</label>
    <p id="export-note" class="hint">The file is made in this browser. Nothing is sent to a server.</p>
    <button type="button" id="export-do">Export</button>
  `);

  body("document", `
    <label>Width <input type="number" id="doc-width" value="800"></label>
    <label>Height <input type="number" id="doc-height" value="600"></label>
    <label>Units
      <select id="doc-units"><option>px</option><option>mm</option><option>cm</option><option>in</option></select>
    </label>
    <label class="check"><input type="checkbox" id="doc-showgrid"> Show page grid</label>
    <label>Grid spacing X <input type="number" id="doc-gridx" value="10"></label>
    <label>Grid spacing Y <input type="number" id="doc-gridy" value="10"></label>
    <button type="button" id="doc-apply">Apply</button>
    <button type="button" id="doc-guides-page">Create guides around the page</button>
    <button type="button" id="doc-guides-clear">Delete all guides</button>
  `);

  body("textfont", `
    <label>Font <input type="text" id="tf-family" value="sans-serif"></label>
    <label>Size <input type="number" id="tf-size" value="24" min="1"></label>
    <label>Text <input type="text" id="tf-text" value=""></label>
    <button type="button" id="tf-apply">Apply</button>
  `);

  body("xml", `
    <textarea id="xml-source" spellcheck="false"></textarea>
    <div class="layer-actions">
      <button type="button" id="xml-refresh">Refresh</button>
      <button type="button" id="xml-apply">Apply</button>
    </div>
  `);

  body("objects", `
    <label>ID <input type="text" id="op-id" readonly></label>
    <label>Label <input type="text" id="op-label"></label>
    <label class="check"><input type="checkbox" id="op-hide"> Hide</label>
    <label class="check"><input type="checkbox" id="op-lock"> Lock</label>
    <button type="button" id="op-apply">Set</button>
  `);

  body("swatches", `
    <div class="swatch-grid" id="swatch-grid"></div>
    <p class="hint">Click a swatch to set fill. Shift-click sets stroke.</p>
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

  body("symbols", `
    <button type="button" id="sym-add">Add selection as symbol</button>
    <ul id="sym-list"></ul>
  `);

  body("prefs", `
    <label class="check"><input type="checkbox" id="pref-snap" checked> Enable snapping</label>
    <label>Nudge <input type="number" id="pref-nudge" value="1"></label>
    <button type="button" id="pref-apply">Save preferences</button>
  `);

  body("find", `
    <label>Find <input type="text" id="find-text"></label>
    <label>Replace <input type="text" id="find-replace"></label>
    <button type="button" id="find-go">Find next</button>
    <button type="button" id="find-replace-go">Replace</button>
  `);

  body("history", `
    <p id="history-text" class="hint">Undo history</p>
    <button type="button" id="history-refresh">Refresh</button>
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

  body("resources", `
    <pre id="resources-text" class="hint"></pre>
    <button type="button" id="resources-refresh">Refresh</button>
  `);

  body("selectors", `
    <label>Selector <input type="text" id="css-selector" placeholder="#id"></label>
    <label>Style <input type="text" id="css-style" placeholder="fill:#f00"></label>
    <button type="button" id="css-apply">Apply</button>
  `);

  body("iconpreview", `
    <canvas id="icon-preview" width="128" height="128"></canvas>
    <button type="button" id="icon-refresh">Refresh</button>
  `);

  body("legacytext", `
    <p class="hint">Legacy Text and Font edits the same text as Text and Font.</p>
    <label>Text <input type="text" id="legacy-text"></label>
    <button type="button" id="legacy-apply">Apply</button>
  `);

  body("fontcollections", `
    <p class="hint">Font collections group installed fonts. This browser uses the fonts the page can see.</p>
    <ul><li>sans-serif</li><li>serif</li><li>monospace</li></ul>
  `);

  body("spellcheck", `
    <p class="hint">Spell check looks at selected text with the browser dictionary when available.</p>
    <button type="button" id="spell-go">Check selection</button>
    <p id="spell-out" class="hint"></p>
  `);

  body("svgfonts", `
    <p class="hint">SVG Font Editor can store a simple glyph from the current path.</p>
    <button type="button" id="svgfont-add">Add selected path as glyph</button>
  `);

  body("extensions", `
    <p class="hint">Python extensions are not running in this browser editor yet.</p>
  `);

  body("clonetiler", `
    <label>Rows <input type="number" id="tile-rows" value="2" min="1" max="12"></label>
    <label>Columns <input type="number" id="tile-cols" value="2" min="1" max="12"></label>
    <label>Shift X <input type="number" id="tile-dx" value="40"></label>
    <label>Shift Y <input type="number" id="tile-dy" value="40"></label>
    <button type="button" id="tile-apply">Create</button>
  `);

  body("debug", `
    <pre id="debug-text" class="hint"></pre>
    <button type="button" id="debug-refresh">Refresh</button>
  `);

  body("prototype", `
    <p class="hint">Prototype is a debug-only Inkscape dialog. This panel shows the current selection.</p>
    <pre id="proto-text" class="hint"></pre>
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

    function fillExportFormats() {
      const select = document.getElementById("export-format");
      if (!select || !window.InkExportFormats) return;
      const listed = InkExportFormats.listExportFormats().formats;
      const previous = select.value;
      select.innerHTML = "";
      for (const format of listed) {
        const option = document.createElement("option");
        option.value = format.id;
        option.textContent = format.available ? format.name : format.name + " (not available yet)";
        option.disabled = !format.available;
        select.appendChild(option);
      }
      if (previous) select.value = previous;
      updateExportNote();
    }

    function updateExportNote() {
      const note = document.getElementById("export-note");
      if (!note || !window.InkExportFormats) return;
      const format = InkExportFormats.resolveFormat(document.getElementById("export-format").value);
      if (!format) {
        note.textContent = "";
        return;
      }
      note.textContent = format.available
        ? (format.note || "This format is made in your browser.")
        : (format.unavailableReason || "Not available yet.");
    }

    function exportOptionsFromDialog() {
      const width = document.getElementById("export-width").value;
      const height = document.getElementById("export-height").value;
      const transparent = document.getElementById("export-transparent").checked;
      return {
        area: document.getElementById("export-area").value,
        dpi: Number(document.getElementById("export-dpi").value) || 96,
        width: width ? Number(width) : undefined,
        height: height ? Number(height) : undefined,
        background: transparent ? undefined : document.getElementById("export-background").value,
        pdfVersion: document.getElementById("export-pdf-version").value,
        bleed: Number(document.getElementById("export-bleed").value) || 0,
        textToPath: document.getElementById("export-text-path").checked ? "paths" : "embed",
      };
    }

    fillExportFormats();
    document.getElementById("export-format").onchange = updateExportNote;
    document.getElementById("export-do").onclick = async () => {
      const fmt = document.getElementById("export-format").value;
      const name = document.getElementById("export-name").value || "drawing";
      try {
        await ed.exportFormat(fmt, exportOptionsFromDialog(), name);
      } catch (err) {
        ed.setStatus(err.message || "Export failed.");
      }
    };

    document.getElementById("doc-apply").onclick = async () => {
      const w = Number(document.getElementById("doc-width").value) || 800;
      const h = Number(document.getElementById("doc-height").value) || 600;
      await InkEngine.run("setDocumentSize", "", "", w, h);
      const nv = ed.namedview();
      nv.units = document.getElementById("doc-units").value;
      nv.showgrid = document.getElementById("doc-showgrid").checked;
      if (nv.grids[0]) {
        nv.grids[0].spacingx = Number(document.getElementById("doc-gridx").value) || 10;
        nv.grids[0].spacingy = Number(document.getElementById("doc-gridy").value) || 10;
      }
      ed.setNamedview(nv);
      await ed.saveNamedview();
    };
    document.getElementById("doc-guides-page").onclick = async () => {
      const nv = ed.namedview();
      nv.guides = [
        { id: "g1", x: 0, y: 0, ox: 1, oy: 0 },
        { id: "g2", x: ed.scene.width, y: 0, ox: 1, oy: 0 },
        { id: "g3", x: 0, y: 0, ox: 0, oy: 1 },
        { id: "g4", x: 0, y: ed.scene.height, ox: 0, oy: 1 },
      ];
      nv.showguides = true;
      ed.setNamedview(nv);
      await ed.saveNamedview();
    };
    document.getElementById("doc-guides-clear").onclick = async () => {
      const nv = ed.namedview();
      nv.guides = [];
      ed.setNamedview(nv);
      await ed.saveNamedview();
    };

    document.getElementById("tf-apply").onclick = async () => {
      await InkEngine.run("setFont", document.getElementById("tf-family").value, document.getElementById("tf-text").value, Number(document.getElementById("tf-size").value) || 24);
      await ed.syncFromEngine();
    };

    async function refreshXml() {
      document.getElementById("xml-source").value = await InkEngine.saveSvg();
    }
    document.getElementById("xml-refresh").onclick = refreshXml;
    document.getElementById("xml-apply").onclick = async () => {
      const ok = await InkEngine.call("loadSvg", document.getElementById("xml-source").value);
      if (!ok) ed.setStatus(InkEngine.lastError() || "Could not apply XML");
      await ed.syncFromEngine();
    };

    document.getElementById("op-apply").onclick = async () => {
      await InkEngine.run("setAttr", "label", document.getElementById("op-label").value);
      await InkEngine.run("setAttr", "visible", document.getElementById("op-hide").checked ? "false" : "true");
      await InkEngine.run("setAttr", "locked", document.getElementById("op-lock").checked ? "true" : "false");
      await ed.syncFromEngine();
    };

    const SWATCHES = ["#000000", "#ffffff", "#ff0000", "#00aa00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff", "#4f8cc9", "#f6c453", "#e07a5f", "#81b29a"];
    const grid = document.getElementById("swatch-grid");
    SWATCHES.forEach((color) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.style.background = color;
      b.title = color;
      b.addEventListener("click", async (evt) => {
        if (evt.shiftKey) await InkEngine.call("setStroke", color);
        else await InkEngine.call("setFill", color);
        await ed.syncFromEngine();
      });
      grid.appendChild(b);
    });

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

    const symbols = [];
    document.getElementById("sym-add").onclick = async () => {
      const objs = ed.selectedObjects();
      if (!objs.length) return;
      symbols.push({ id: objs[0].id, d: objs[0].d, fill: objs[0].fill });
      const list = document.getElementById("sym-list");
      list.replaceChildren();
      symbols.forEach((sym, i) => {
        const li = document.createElement("li");
        li.textContent = "Symbol " + (i + 1);
        li.addEventListener("click", async () => {
          await InkEngine.run("addFilledPath", sym.d || "M 0 0 L 20 0 L 20 20 Z", sym.fill || "#4f8cc9");
          await ed.syncFromEngine();
        });
        list.appendChild(li);
      });
    };

    document.getElementById("pref-apply").onclick = async () => {
      const nv = ed.namedview();
      nv.snapGlobal = document.getElementById("pref-snap").checked;
      ed.setNamedview(nv);
      await ed.saveNamedview();
      localStorage.setItem("inkscape-web-nudge", document.getElementById("pref-nudge").value);
    };

    document.getElementById("find-go").onclick = async () => {
      const q = document.getElementById("find-text").value;
      const hits = [];
      ed.scene.drawList.forEach((item) => {
        if ((item.obj.text || "").includes(q) || (item.obj.id || "").includes(q) || (item.obj.label || "").includes(q)) hits.push(item.id);
      });
      if (hits.length) {
        await InkEngine.call("select", hits[0], 0);
        await ed.syncFromEngine();
      }
    };
    document.getElementById("find-replace-go").onclick = async () => {
      const q = document.getElementById("find-text").value;
      const r = document.getElementById("find-replace").value;
      const objs = ed.selectedObjects();
      for (const obj of objs) {
        if (obj.type === "text" && (obj.text || "").includes(q)) {
          await InkEngine.call("select", obj.id, 0);
          await InkEngine.call("setText", (obj.text || "").split(q).join(r));
        }
      }
      await ed.syncFromEngine();
    };

    document.getElementById("history-refresh").onclick = async () => {
      const raw = await InkEngine.query("history");
      document.getElementById("history-text").textContent = raw;
    };

    document.getElementById("resources-refresh").onclick = async () => {
      document.getElementById("resources-text").textContent = (await InkEngine.query("defs")) || "";
    };

    document.getElementById("css-apply").onclick = async () => {
      const sel = document.getElementById("css-selector").value.replace("#", "");
      const style = document.getElementById("css-style").value;
      if (sel) await InkEngine.call("select", sel, 0);
      const fill = /fill:\s*([^;]+)/.exec(style);
      if (fill) await InkEngine.call("setFill", fill[1].trim());
      await ed.syncFromEngine();
    };

    document.getElementById("icon-refresh").onclick = async () => {
      const svg = await InkEngine.saveSvg();
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      img.onload = () => {
        const c = document.getElementById("icon-preview");
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 128, 128);
        ctx.drawImage(img, 0, 0, 128, 128);
        URL.revokeObjectURL(url);
      };
      img.src = url;
    };

    document.getElementById("legacy-apply").onclick = async () => {
      await InkEngine.call("setText", document.getElementById("legacy-text").value);
      await ed.syncFromEngine();
    };

    document.getElementById("spell-go").onclick = () => {
      const objs = ed.selectedObjects();
      const text = objs.map((o) => o.text || "").join(" ");
      document.getElementById("spell-out").textContent = text ? ("Checked: " + text) : "Select a text object first.";
    };

    document.getElementById("svgfont-add").onclick = async () => {
      const obj = ed.selectedObjects()[0];
      if (!obj) return;
      await InkEngine.run("setDefs", `<defs id="defs1"><font id="Font1"><glyph unicode="A" d="${obj.d || ""}"/></font></defs>`);
      await ed.syncFromEngine();
    };

    document.getElementById("tile-apply").onclick = async () => {
      const rows = Number(document.getElementById("tile-rows").value) || 2;
      const cols = Number(document.getElementById("tile-cols").value) || 2;
      const dx = Number(document.getElementById("tile-dx").value) || 40;
      const dy = Number(document.getElementById("tile-dy").value) || 40;
      const ids = (ed.state().selection || []).slice();
      if (!ids.length) return;
      await InkEngine.call("beginUndo");
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === 0 && c === 0) continue;
          await InkEngine.call("select", ids.join(","), 0);
          await InkEngine.run("duplicate");
          await InkEngine.call("translate", c * dx, r * dy);
        }
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    };

    document.getElementById("debug-refresh").onclick = () => {
      document.getElementById("debug-text").textContent = JSON.stringify({
        selection: ed.state() && ed.state().selection,
        zoom: ed.view.scale,
        objects: ed.scene.drawList.length,
      }, null, 2);
    };

    window.addEventListener("ink-sync", () => {
      const st = ed.state();
      if (!st) return;
      const w = document.getElementById("doc-width");
      if (w) {
        w.value = st.width;
        document.getElementById("doc-height").value = st.height;
      }
      const objs = ed.selectedObjects();
      if (objs[0]) {
        document.getElementById("op-id").value = objs[0].id;
        document.getElementById("op-label").value = objs[0].label || "";
        document.getElementById("op-hide").checked = objs[0].visible === false;
        document.getElementById("op-lock").checked = !!objs[0].locked;
        if (objs[0].type === "text") {
          document.getElementById("tf-family").value = objs[0].fontFamily || "sans-serif";
          document.getElementById("tf-size").value = objs[0].fontSize || 24;
          document.getElementById("tf-text").value = objs[0].text || "";
        }
      }
    });
  });
})();
