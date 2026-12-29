/* Object Properties dialog. Labels and fields follow Inkscape share/ui/object-properties.ui
 * and src/ui/dialog/object-properties.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const INTERACT = [
    ["Click", "onclick"],
    ["MouseOver", "onmouseover"],
    ["MouseOut", "onmouseout"],
    ["MouseDown", "onmousedown"],
    ["MouseUp", "onmouseup"],
    ["MouseMove", "onmousemove"],
    ["FocusIn", "onfocusin"],
    ["FocusOut", "onfocusout"],
    ["Load", "onload"],
  ];

  D.register("objects", `
    <div class="op-grid">
      <label>Title <input type="text" id="op-title"></label>
      <label>Description <textarea id="op-desc" rows="3"></textarea></label>
      <label>ID <span class="op-id-row"><input type="text" id="op-id"><button type="button" id="op-set-id" title="Change element's identifier">Set</button></span></label>
      <div class="op-loc">
        <span>Location</span>
        <label>X <input type="number" id="op-x" step="0.1"></label>
        <label>Y <input type="number" id="op-y" step="0.1"></label>
        <button type="button" id="op-round-loc" title="Round numbers to the nearest integer">Round</button>
      </div>
      <div class="op-loc">
        <span>Size</span>
        <label>W <input type="number" id="op-w" step="0.1" min="0"></label>
        <label>H <input type="number" id="op-h" step="0.1" min="0"></label>
        <button type="button" id="op-round-size" title="Round numbers to the nearest integer">Round</button>
      </div>
      <label>Selection <span class="op-id-row"><input type="text" id="op-label" title="Object's label"><button type="button" id="op-lock" title="Lock object to prevent selection by mouse">Lock</button></span></label>
      <label class="check"><input type="checkbox" id="op-hide"> Hide</label>
      <div class="op-blur">
        <span>Blur</span>
        <label><input type="number" id="op-blur" min="0" max="100" step="1" title="Blur filter"> %</label>
        <button type="button" id="op-add-blur" title="Add blur filter">+</button>
        <button type="button" id="op-clear-blur" title="Remove blur filter">−</button>
      </div>
      <div class="op-blur">
        <span>Filter</span>
        <select id="op-filter"><option value="">None</option></select>
        <button type="button" id="op-add-filter" title="Add filter">+</button>
        <button type="button" id="op-clear-filters" title="Remove filter">−</button>
      </div>
      <p class="hint">Path effects</p>
      <ul id="op-lpe-list"></ul>
      <p class="dlg-section">Interactivity</p>
      ${INTERACT.map(([label, attr]) => `<label>${label} <input type="text" data-op-event="${attr}"></label>`).join("")}
    </div>
  `);

  D.ready(() => {
    const ed = D.editor();

    function current() {
      return D.selectedObjects()[0] || null;
    }

    async function refreshFilters() {
      const svg = await D.readSvg();
      const doc = D.parseSvg(svg);
      const sel = document.getElementById("op-filter");
      const currentVal = sel.value;
      sel.replaceChildren();
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "None";
      sel.appendChild(none);
      doc.querySelectorAll("filter").forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f.getAttribute("id") || "";
        opt.textContent = f.getAttribute("inkscape:label") || opt.value;
        sel.appendChild(opt);
      });
      sel.value = currentVal;
    }

    async function fill() {
      const obj = current();
      const box = ed.bboxOfSelection();
      document.getElementById("op-id").value = obj ? obj.id : "";
      document.getElementById("op-label").value = obj ? (D.labelOf(obj.id) || obj.label || "") : "";
      document.getElementById("op-hide").checked = !!(obj && obj.visible === false);
      document.getElementById("op-lock").classList.toggle("active", !!(obj && obj.locked));
      document.getElementById("op-title").value = obj ? D.titleOf(obj.id) : "";
      document.getElementById("op-desc").value = obj ? D.descOf(obj.id) : "";
      if (box) {
        document.getElementById("op-x").value = box.x.toFixed(2);
        document.getElementById("op-y").value = box.y.toFixed(2);
        document.getElementById("op-w").value = box.w.toFixed(2);
        document.getElementById("op-h").value = box.h.toFixed(2);
      }
      if (obj) {
        const svg = await D.readSvg();
        const node = D.parseSvg(svg).getElementById(obj.id);
        INTERACT.forEach(([, attr]) => {
          const input = document.querySelector(`[data-op-event="${attr}"]`);
          if (input) input.value = node ? (node.getAttribute(attr) || "") : "";
        });
        const filter = node && node.getAttribute("filter");
        const m = filter && /url\(#([^)]+)\)/.exec(filter);
        document.getElementById("op-filter").value = m ? m[1] : "";
      }
      await refreshFilters();
    }

    document.getElementById("op-set-id").onclick = async () => {
      const obj = current();
      const next = document.getElementById("op-id").value.trim();
      if (!obj || !next || next === obj.id) return;
      await D.mutateSvg((doc) => {
        const node = doc.getElementById(obj.id);
        if (node) node.setAttribute("id", next);
      });
      D.setTitle(next, D.titleOf(obj.id));
      D.setDesc(next, D.descOf(obj.id));
      await InkEngine.call("select", next, 0);
      await ed.syncFromEngine();
    };

    async function applyMeta() {
      const obj = current();
      if (!obj) return;
      const title = document.getElementById("op-title").value;
      const desc = document.getElementById("op-desc").value;
      const label = document.getElementById("op-label").value;
      D.setTitle(obj.id, title);
      D.setDesc(obj.id, desc);
      D.setLabel(obj.id, label);
      await D.mutateSvg((doc) => {
        const node = doc.getElementById(obj.id);
        if (!node) return;
        if (label) node.setAttribute("inkscape:label", label);
        else node.removeAttribute("inkscape:label");
        if (document.getElementById("op-hide").checked) node.setAttribute("display", "none");
        else node.removeAttribute("display");
        INTERACT.forEach(([, attr]) => {
          const input = document.querySelector(`[data-op-event="${attr}"]`);
          if (input.value) node.setAttribute(attr, input.value);
          else node.removeAttribute(attr);
        });
        function setKid(name, value) {
          let kid = Array.from(node.children).find((c) => c.localName === name);
          if (!value) {
            if (kid) kid.remove();
            return;
          }
          if (!kid) {
            kid = doc.createElementNS("http://www.w3.org/2000/svg", name);
            node.insertBefore(kid, node.firstChild);
          }
          kid.textContent = value;
        }
        setKid("title", title);
        setKid("desc", desc);
      });
    }

    ["op-title", "op-desc", "op-label", "op-hide"].forEach((id) => {
      document.getElementById(id).addEventListener("change", applyMeta);
    });
    INTERACT.forEach(([, attr]) => {
      document.querySelector(`[data-op-event="${attr}"]`).addEventListener("change", applyMeta);
    });

    document.getElementById("op-lock").onclick = async () => {
      const obj = current();
      if (!obj) return;
      await D.mutateSvg((doc) => {
        const node = doc.getElementById(obj.id);
        if (!node) return;
        if (obj.locked) node.removeAttribute("sodipodi:insensitive");
        else node.setAttribute("sodipodi:insensitive", "true");
      });
    };

    async function applyBox(round) {
      const box = ed.bboxOfSelection();
      if (!box) return;
      let x = Number(document.getElementById("op-x").value);
      let y = Number(document.getElementById("op-y").value);
      let w = Number(document.getElementById("op-w").value);
      let h = Number(document.getElementById("op-h").value);
      if (round) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
        document.getElementById("op-x").value = x;
        document.getElementById("op-y").value = y;
        document.getElementById("op-w").value = w;
        document.getElementById("op-h").value = h;
      }
      await InkEngine.call("beginUndo");
      await InkEngine.call("translate", x - box.x, y - box.y);
      if (box.w > 0 && box.h > 0 && w > 0 && h > 0) {
        await InkEngine.call("scale", w / box.w, h / box.h, x, y);
      }
      await InkEngine.call("endUndo");
      await ed.syncFromEngine();
    }

    ["op-x", "op-y", "op-w", "op-h"].forEach((id) => {
      document.getElementById(id).addEventListener("change", () => applyBox(false));
    });
    document.getElementById("op-round-loc").onclick = () => applyBox(true);
    document.getElementById("op-round-size").onclick = () => applyBox(true);

    async function setBlur(amount) {
      const obj = current();
      if (!obj) return;
      if (!amount) {
        await InkEngine.run("setAttr", "filter", "");
      } else {
        const id = "blur-" + obj.id;
        await D.mutateSvg((doc) => {
          let defs = doc.querySelector("defs");
          if (!defs) {
            defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
            doc.documentElement.insertBefore(defs, doc.documentElement.firstChild);
          }
          let filter = defs.querySelector("#" + CSS.escape(id));
          if (!filter) {
            filter = doc.createElementNS("http://www.w3.org/2000/svg", "filter");
            filter.setAttribute("id", id);
            defs.appendChild(filter);
          }
          filter.innerHTML = "";
          const blur = doc.createElementNS("http://www.w3.org/2000/svg", "feGaussianBlur");
          blur.setAttribute("stdDeviation", String(amount / 10));
          filter.appendChild(blur);
          const node = doc.getElementById(obj.id);
          if (node) node.setAttribute("filter", "url(#" + id + ")");
        });
        return;
      }
      await ed.syncFromEngine();
    }

    document.getElementById("op-add-blur").onclick = () => setBlur(Number(document.getElementById("op-blur").value) || 5);
    document.getElementById("op-blur").onchange = () => setBlur(Number(document.getElementById("op-blur").value) || 0);
    document.getElementById("op-clear-blur").onclick = () => setBlur(0);
    document.getElementById("op-add-filter").onclick = async () => {
      const id = document.getElementById("op-filter").value;
      await InkEngine.run("setAttr", "filter", id ? "url(#" + id + ")" : "");
      await ed.syncFromEngine();
    };
    document.getElementById("op-clear-filters").onclick = async () => {
      await InkEngine.run("setAttr", "filter", "");
      await ed.syncFromEngine();
    };
    document.getElementById("op-filter").onchange = async (e) => {
      await InkEngine.run("setAttr", "filter", e.target.value ? "url(#" + e.target.value + ")" : "");
      await ed.syncFromEngine();
    };

    window.addEventListener("ink-sync", fill);
    fill();
  });
})();
