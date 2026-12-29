/* Preferences dialog. Page tree follows Inkscape src/ui/dialog/inkscape-preferences.cpp.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const D = window.InkDialogs;
  const PAGES = [
    { id: "tools", title: "Tools", children: [
      { id: "select", title: "Select" },
      { id: "node", title: "Node" },
      { id: "shapes", title: "Shapes", children: [
        { id: "rect", title: "Rectangle" },
        { id: "ellipse", title: "Ellipse" },
        { id: "star", title: "Star" },
        { id: "box3d", title: "3D Box" },
        { id: "spiral", title: "Spiral" },
      ]},
      { id: "pen", title: "Pen" },
      { id: "pencil", title: "Pencil" },
      { id: "calligraphy", title: "Calligraphy" },
      { id: "text", title: "Text" },
      { id: "gradient", title: "Gradient" },
      { id: "dropper", title: "Dropper" },
      { id: "paintbucket", title: "Paint Bucket" },
      { id: "tweak", title: "Tweak" },
      { id: "spray", title: "Spray" },
      { id: "eraser", title: "Eraser" },
      { id: "connector", title: "Connector" },
      { id: "lpe", title: "LPE Tool" },
      { id: "measure", title: "Measure" },
      { id: "zoom", title: "Zoom" },
    ]},
    { id: "ui", title: "Interface", children: [
      { id: "theme", title: "Theming" },
      { id: "toolbars", title: "Toolbars" },
      { id: "windows", title: "Windows" },
      { id: "colorpick", title: "Color Selector" },
      { id: "grids", title: "Grids" },
      { id: "cmdpalette", title: "Command Palette" },
      { id: "keys", title: "Keyboard Shortcuts" },
    ]},
    { id: "io", title: "Input/Output", children: [
      { id: "mouse", title: "Input devices" },
      { id: "svgout", title: "SVG output" },
      { id: "svgexport", title: "SVG export" },
      { id: "cms", title: "Color management" },
      { id: "autosave", title: "Autosave" },
    ]},
    { id: "behavior", title: "Behavior", children: [
      { id: "selecting", title: "Selecting" },
      { id: "transforms", title: "Transforms" },
      { id: "scrolling", title: "Scrolling" },
      { id: "snapping", title: "Snapping" },
      { id: "steps", title: "Steps" },
      { id: "clones", title: "Clones" },
      { id: "masks", title: "Clippaths and masks" },
      { id: "clipboard", title: "Clipboard" },
      { id: "cleanup", title: "Cleanup" },
      { id: "lpebehavior", title: "Live Path Effects (LPE)" },
    ]},
    { id: "rendering", title: "Rendering" },
    { id: "bitmaps", title: "Imported Images" },
    { id: "spell", title: "Spellcheck" },
    { id: "templates", title: "Templates" },
    { id: "system", title: "System" },
  ];

  D.register("prefs", `
    <div class="prefs-split">
      <ul id="pref-tree"></ul>
      <div id="pref-page"></div>
    </div>
  `);

  D.ready(() => {
    const KEY = "inkscape-web-prefs";
    function load() {
      try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
    }
    function save(data) { localStorage.setItem(KEY, JSON.stringify(data)); }

    function renderTree(pages, list) {
      pages.forEach((page) => {
        const li = document.createElement("li");
        li.textContent = page.title;
        li.dataset.page = page.id;
        li.onclick = (evt) => {
          evt.stopPropagation();
          show(page.id, page.title);
        };
        list.appendChild(li);
        if (page.children) {
          const child = document.createElement("ul");
          renderTree(page.children, child);
          list.appendChild(child);
        }
      });
    }

    function show(id, title) {
      const data = load();
      const page = document.getElementById("pref-page");
      document.querySelectorAll("#pref-tree li").forEach((li) => li.classList.toggle("current", li.dataset.page === id));
      let html = "<p class='dlg-section'>" + title + "</p>";
      if (id === "tools") {
        html += "<p>Bounding box to use</p>";
        html += "<label class='check'><input type='radio' name='pref-bbox' value='visual'> Visual bounding box</label>";
        html += "<label class='check'><input type='radio' name='pref-bbox' value='geometric' checked> Geometric bounding box</label>";
      } else if (id === "select") {
        html += "<label class='check'><input type='checkbox' id='pref-selcue' checked> Show selection cue</label>";
        html += "<label class='check'><input type='checkbox' id='pref-graddrag' checked> Enable gradient editing</label>";
      } else if (id === "snapping") {
        html += "<label class='check'><input type='checkbox' id='pref-snap' checked> Enable snapping</label>";
        html += "<p>Snap indicator</p>";
        html += "<label class='check'><input type='checkbox' id='pref-snap-ind' checked> Show snap indicator</label>";
        html += "<p>What should snap</p>";
        html += "<label class='check'><input type='checkbox' id='pref-snap-obj' checked> Snap to objects</label>";
      } else if (id === "steps") {
        html += "<label>Arrow keys move by: <input type='number' id='pref-nudge' value='" + (data.nudge || 1) + "'></label>";
        html += "<label>&gt; and &lt; scale by: <input type='number' id='pref-scale' value='" + (data.scale || 2) + "'></label>";
        html += "<label>Inset/Outset by: <input type='number' id='pref-inset' value='" + (data.inset || 2) + "'></label>";
        html += "<label>Rotation snaps every: <input type='number' id='pref-rotsnap' value='" + (data.rotsnap || 15) + "'> degrees</label>";
        html += "<label>Zoom in/out by: <input type='number' id='pref-zoom' value='" + (data.zoom || 141) + "'> %</label>";
      } else if (id === "spell") {
        html += "<label>Language <select id='pref-spell-lang'><option>English</option></select></label>";
      } else if (id === "system") {
        html += "<p class='hint'>System information for this browser editor.</p>";
        html += "<pre class='hint'>" + navigator.userAgent + "</pre>";
      } else {
        html += "<p class='hint'>These " + title + " preferences match Inkscape's page names. Settings that this browser editor can honour are stored on this computer.</p>";
      }
      html += "<button type='button' id='pref-apply'>Save preferences</button>";
      page.innerHTML = html;
      const apply = document.getElementById("pref-apply");
      apply.onclick = async () => {
        const next = load();
        const nudge = document.getElementById("pref-nudge");
        if (nudge) next.nudge = nudge.value;
        const snap = document.getElementById("pref-snap");
        if (snap) {
          next.snap = snap.checked;
          const nv = D.editor().namedview();
          nv.snapGlobal = snap.checked;
          D.editor().setNamedview(nv);
          await D.editor().saveNamedview();
        }
        const bbox = document.querySelector('input[name="pref-bbox"]:checked');
        if (bbox) next.bbox = bbox.value;
        const scale = document.getElementById("pref-scale");
        if (scale) next.scale = scale.value;
        const inset = document.getElementById("pref-inset");
        if (inset) next.inset = inset.value;
        const rot = document.getElementById("pref-rotsnap");
        if (rot) next.rotsnap = rot.value;
        const zoom = document.getElementById("pref-zoom");
        if (zoom) next.zoom = zoom.value;
        save(next);
        localStorage.setItem("inkscape-web-nudge", next.nudge || "1");
      };
    }

    renderTree(PAGES, document.getElementById("pref-tree"));
    show("tools", "Tools");
  });
})();
