/* Document Properties dialog. Follows Inkscape src/ui/dialog/document-properties.cpp
 * and share/ui/page-properties.glade.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const META = ["title", "date", "creator", "rights", "publisher", "identifier", "source", "relation", "language", "coverage", "description", "keywords", "contributor"];
  D.register("document", `
    <div class="dlg-tabs">
      <button type="button" data-dp="display" class="active">Display</button>
      <button type="button" data-dp="guides">Guides</button>
      <button type="button" data-dp="grids">Grids</button>
      <button type="button" data-dp="color">Color</button>
      <button type="button" data-dp="script">Scripting</button>
      <button type="button" data-dp="meta">Metadata</button>
      <button type="button" data-dp="license">License</button>
    </div>
    <div data-dp-pane="display">
      <p class="dlg-section">Front page</p>
      <label>Format
        <select id="doc-format" title="Predefined paper sizes to choose from">
          <option value="custom">Custom</option>
          <option value="A4">A4</option>
          <option value="Letter">US Letter</option>
          <option value="A3">A3</option>
        </select>
      </label>
      <label>Units
        <select id="doc-units" title="Document's units used to specify document size only">
          <option>px</option><option>mm</option><option>cm</option><option>in</option><option>pt</option>
        </select>
      </label>
      <label>Width <input type="number" id="doc-width" value="800" title="Width of front page"></label>
      <label>Height <input type="number" id="doc-height" value="600" title="Height of front page"></label>
      <label>Orientation
        <select id="doc-orient"><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
      </label>
      <button type="button" id="doc-fit" title="Fit the page to the current selection or the drawing if there's no selection.">Resize to content</button>
      <p class="dlg-section">Coordinate system</p>
      <label class="check"><input type="checkbox" id="doc-y-down" checked> Origin at the top of the page, Y pointing down</label>
      <label>Scale <input type="number" id="doc-scale" value="1" step="0.01" title="Document scale establishes size of user units."></label>
      <p class="dlg-section">Display</p>
      <label>Display units <select id="doc-display-units"><option>px</option><option>mm</option><option>cm</option><option>in</option></select></label>
      <label>Page <input type="color" id="doc-pagecolor" value="#ffffff" title="Page background color used during editing and exporting"></label>
      <label>Border <input type="color" id="doc-border" value="#000000" title="Page border color"></label>
      <label>Desk <input type="color" id="doc-desk" value="#e0e0e0" title="Desk background color surrounding pages"></label>
      <label class="check"><input type="checkbox" id="doc-checker"> Checkerboard</label>
      <label class="check"><input type="checkbox" id="doc-showborder" checked> Border</label>
      <label class="check"><input type="checkbox" id="doc-border-top"> Always on top</label>
      <label class="check"><input type="checkbox" id="doc-shadow" checked> Show shadow</label>
      <label class="check"><input type="checkbox" id="doc-clip"> Clip to page</label>
      <label class="check"><input type="checkbox" id="doc-aa" checked> Use antialiasing</label>
    </div>
    <div data-dp-pane="guides" hidden>
      <p><b>Guides</b></p>
      <label class="check"><input type="checkbox" id="doc-showguides" checked> Show guides</label>
      <label class="check"><input type="checkbox" id="doc-lockguides"> Lock all guides</label>
      <label>Guide color: <input type="color" id="doc-guidecolor" value="#0000ff"></label>
      <label>Highlight color: <input type="color" id="doc-guidehi" value="#ff0000"></label>
      <button type="button" id="doc-guides-page">Create guides around the current page</button>
      <button type="button" id="doc-guides-clear">Delete all guides</button>
    </div>
    <div data-dp-pane="grids" hidden>
      <label class="check"><input type="checkbox" id="doc-showgrid"> Show page grid</label>
      <label>Grid spacing X <input type="number" id="doc-gridx" value="10"></label>
      <label>Grid spacing Y <input type="number" id="doc-gridy" value="10"></label>
      <button type="button" id="doc-grid-new">New</button>
    </div>
    <div data-dp-pane="color" hidden>
      <p><b>Color Profiles:</b></p>
      <p class="hint">Available Color Profiles:</p>
      <ul id="doc-icc"><li>sRGB (system)</li></ul>
      <button type="button" id="doc-link-icc" title="Link Profile">Link Profile</button>
    </div>
    <div data-dp-pane="script" hidden>
      <div class="dlg-tabs">
        <button type="button" data-dps="ext" class="active">External scripts</button>
        <button type="button" data-dps="emb">Embedded scripts</button>
      </div>
      <div data-dps-pane="ext">
        <p><b>External script files:</b></p>
        <ul id="doc-ext-scripts"></ul>
        <input type="text" id="doc-ext-name" placeholder="Filename">
        <button type="button" id="doc-ext-add" title="Add the current file name or browse for a file">Add</button>
        <button type="button" id="doc-ext-remove" title="Remove">Remove</button>
      </div>
      <div data-dps-pane="emb" hidden>
        <p><b>Embedded script files:</b></p>
        <ul id="doc-emb-scripts"></ul>
        <button type="button" id="doc-emb-new" title="New">New</button>
        <button type="button" id="doc-emb-remove" title="Remove">Remove</button>
        <p><b>Content:</b></p>
        <textarea id="doc-emb-content" rows="6"></textarea>
      </div>
    </div>
    <div data-dp-pane="meta" hidden>
      <p><b>Dublin Core Entities</b></p>
      ${META.map((k) => `<label>${k} <input type="text" data-meta="${k}"></label>`).join("")}
      <button type="button" id="doc-meta-save" title="Save this metadata as the default metadata">Save as default</button>
      <button type="button" id="doc-meta-load" title="Use the previously saved default metadata here">Use default</button>
    </div>
    <div data-dp-pane="license" hidden>
      <p><b>License</b></p>
      <label>License
        <select id="doc-license">
          <option value="">None</option>
          <option value="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</option>
          <option value="https://creativecommons.org/publicdomain/zero/1.0/">CC0</option>
          <option value="proprietary">Proprietary</option>
        </select>
      </label>
    </div>
    <button type="button" id="doc-apply">Apply</button>
  `);

  D.ready(() => {
    const root = document.querySelector('[data-dialog="document"]');
    D.tabs(root, "dp");
    D.tabs(root, "dps");
    const ed = D.editor();

    const PAPER = {
      A4: { w: 210, h: 297, units: "mm" },
      Letter: { w: 8.5, h: 11, units: "in" },
      A3: { w: 297, h: 420, units: "mm" },
    };

    async function fill() {
      const st = ed.state();
      if (!st) return;
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const root = doc.documentElement;
      const widthAttr = root.getAttribute("width") || String(st.width);
      const heightAttr = root.getAttribute("height") || String(st.height);
      const unitMatch = /([a-z%]+)$/i.exec(widthAttr);
      const unit = unitMatch ? unitMatch[1] : "px";
      if ([...document.getElementById("doc-units").options].some((o) => o.value === unit)) {
        document.getElementById("doc-units").value = unit;
      }
      document.getElementById("doc-width").value = parseFloat(widthAttr) || st.width;
      document.getElementById("doc-height").value = parseFloat(heightAttr) || st.height;
      const nv = ed.namedview();
      document.getElementById("doc-showgrid").checked = !!nv.showgrid;
      document.getElementById("doc-showguides").checked = nv.showguides !== false;
      document.getElementById("doc-lockguides").checked = !!nv.lockGuides;
      if (nv.pagecolor) document.getElementById("doc-pagecolor").value = nv.pagecolor;
      if (nv.grids && nv.grids[0]) {
        document.getElementById("doc-gridx").value = nv.grids[0].spacingx;
        document.getElementById("doc-gridy").value = nv.grids[0].spacingy;
      }
      const meta = root.querySelector("metadata");
      META.forEach((key) => {
        const input = document.querySelector(`[data-meta="${key}"]`);
        const node = meta && meta.querySelector(key);
        if (input) input.value = node ? node.textContent : "";
      });
    }

    document.getElementById("doc-format").onchange = () => {
      const paper = PAPER[document.getElementById("doc-format").value];
      if (!paper) return;
      document.getElementById("doc-units").value = paper.units;
      const land = document.getElementById("doc-orient").value === "landscape";
      document.getElementById("doc-width").value = land ? paper.h : paper.w;
      document.getElementById("doc-height").value = land ? paper.w : paper.h;
    };

    const PX = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, pt: 96 / 72 };

    document.getElementById("doc-apply").onclick = async () => {
      const unit = document.getElementById("doc-units").value || "px";
      const wUser = Number(document.getElementById("doc-width").value) || 800;
      const hUser = Number(document.getElementById("doc-height").value) || 600;
      const w = wUser * (PX[unit] || 1);
      const h = hUser * (PX[unit] || 1);
      await InkEngine.run("setDocumentSize", "", "", w, h);
      const nv = ed.namedview();
      nv.units = unit;
      nv.showgrid = document.getElementById("doc-showgrid").checked;
      nv.showguides = document.getElementById("doc-showguides").checked;
      nv.pagecolor = document.getElementById("doc-pagecolor").value;
      if (nv.grids[0]) {
        nv.grids[0].spacingx = Number(document.getElementById("doc-gridx").value) || 10;
        nv.grids[0].spacingy = Number(document.getElementById("doc-gridy").value) || 10;
      }
      ed.setNamedview(nv);
      await ed.saveNamedview();
      await D.mutateSvg((doc) => {
        const svg = doc.documentElement;
        svg.setAttribute("width", unit === "px" ? String(wUser) : wUser + unit);
        svg.setAttribute("height", unit === "px" ? String(hUser) : hUser + unit);
        svg.setAttribute("viewBox", "0 0 " + w + " " + h);
        let named = svg.querySelector("namedview, sodipodi\\:namedview");
        if (named) {
          named.setAttribute("pagecolor", document.getElementById("doc-pagecolor").value);
          named.setAttribute("bordercolor", document.getElementById("doc-border").value);
          named.setAttribute("inkscape:document-units", unit);
          named.setAttribute("showguides", document.getElementById("doc-showguides").checked ? "true" : "false");
          named.setAttribute("showgrid", document.getElementById("doc-showgrid").checked ? "true" : "false");
          named.setAttribute("inkscape:lockguides", document.getElementById("doc-lockguides").checked ? "true" : "false");
          named.setAttribute("inkscape:cx", String(w / 2));
          named.setAttribute("inkscape:cy", String(h / 2));
        }
        let meta = svg.querySelector("metadata");
        if (!meta) {
          meta = doc.createElementNS("http://www.w3.org/2000/svg", "metadata");
          svg.insertBefore(meta, svg.firstChild);
        }
        META.forEach((key) => {
          const input = document.querySelector(`[data-meta="${key}"]`);
          if (!input) return;
          let node = meta.querySelector(key);
          if (!input.value) {
            if (node) node.remove();
            return;
          }
          if (!node) {
            node = doc.createElement(key);
            meta.appendChild(node);
          }
          node.textContent = input.value;
        });
        const license = document.getElementById("doc-license").value;
        if (license) svg.setAttribute("inkscape:document-license", license);
        else svg.removeAttribute("inkscape:document-license");
      });
    };

    document.getElementById("doc-fit").onclick = async () => {
      const box = ed.bboxOfSelection();
      const w = box ? Math.max(1, box.w) : ed.scene.width;
      const h = box ? Math.max(1, box.h) : ed.scene.height;
      document.getElementById("doc-width").value = w;
      document.getElementById("doc-height").value = h;
      document.getElementById("doc-apply").click();
    };

    function rot90(dx, dy) {
      return { x: -dy, y: dx };
    }

    function pageGuide(id, x1, y1, x2, y2, height, locked) {
      const n = rot90(x2 - x1, y2 - y1);
      // Same stored form Inkscape 1.5 writes: Y from the bottom, orientation X flipped.
      return {
        id,
        x: x1,
        y: y1,
        ox: -n.x,
        oy: n.y,
        locked: !!locked,
      };
    }

    document.getElementById("doc-guides-page").onclick = async () => {
      const nv = ed.namedview();
      const w = ed.scene.width;
      const h = ed.scene.height;
      const locked = document.getElementById("doc-lockguides").checked;
      const stamp = Date.now();
      // Page corners in display coordinates, Y down, matching Inkscape's selected page rect.
      const corners = [
        [0, 0, w, 0],
        [w, 0, w, h],
        [w, h, 0, h],
        [0, h, 0, 0],
      ];
      nv.guides = (nv.guides || []).concat(corners.map((c, i) => pageGuide("guide" + stamp + "-" + (i + 1), c[0], c[1], c[2], c[3], h, locked)));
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
    document.getElementById("doc-showguides").onchange = async () => {
      const nv = ed.namedview();
      nv.showguides = document.getElementById("doc-showguides").checked;
      ed.setNamedview(nv);
      await ed.saveNamedview();
      const box = document.getElementById("show-guides");
      if (box) box.checked = nv.showguides;
    };
    document.getElementById("doc-lockguides").onchange = async () => {
      const nv = ed.namedview();
      const locked = document.getElementById("doc-lockguides").checked;
      nv.lockGuides = locked;
      (nv.guides || []).forEach((guide) => { guide.locked = locked; });
      ed.setNamedview(nv);
      await ed.saveNamedview();
    };
    document.getElementById("doc-meta-save").onclick = () => {
      const data = {};
      META.forEach((k) => { data[k] = document.querySelector(`[data-meta="${k}"]`).value; });
      localStorage.setItem("inkscape-web-default-metadata", JSON.stringify(data));
    };
    document.getElementById("doc-meta-load").onclick = () => {
      try {
        const data = JSON.parse(localStorage.getItem("inkscape-web-default-metadata") || "{}");
        META.forEach((k) => { document.querySelector(`[data-meta="${k}"]`).value = data[k] || ""; });
      } catch (e) { /* ignore */ }
    };
    document.getElementById("doc-ext-add").onclick = () => {
      const name = document.getElementById("doc-ext-name").value.trim();
      if (!name) return;
      const li = document.createElement("li");
      li.textContent = name;
      document.getElementById("doc-ext-scripts").appendChild(li);
    };
    document.getElementById("doc-emb-new").onclick = () => {
      const li = document.createElement("li");
      li.textContent = "script" + (document.getElementById("doc-emb-scripts").children.length + 1);
      document.getElementById("doc-emb-scripts").appendChild(li);
    };

    window.addEventListener("ink-sync", fill);
    fill();
  });
})();
