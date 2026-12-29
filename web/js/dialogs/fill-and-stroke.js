/* Fill and Stroke dialog, matching Inkscape src/ui/dialog/fill-and-stroke.cpp
 * and widgets PaintSwitch, StrokeStyle, ObjectCompositeSettings, AdvancedTab.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  const C = window.InkDialogCommon;
  const PATTERNS = [
    { id: "Stripes1", label: "Stripes 1:1", pitch: 8, angle: 45 },
    { id: "Stripes2", label: "Stripes 1:2", pitch: 12, angle: 45 },
    { id: "Dots", label: "Dots", pitch: 10, angle: 0 },
    { id: "Checks", label: "Checkerboard", pitch: 10, angle: 0 },
    { id: "Wavy", label: "Wavy", pitch: 14, angle: 0 },
    { id: "Hatch", label: "Hatch", pitch: 8, angle: 45, hatch: true },
  ];
  const MARKERS = [
    { id: "", label: "None" },
    { id: "Arrow1L", label: "Arrow 1" },
    { id: "Arrow2L", label: "Arrow 2" },
    { id: "DotL", label: "Dot" },
    { id: "SquareL", label: "Square" },
  ];

  C.body("fill", `
    <div class="dlg-tabs" role="tablist">
      <button type="button" data-fs-tab="fill" class="active" title="Fill">Fill</button>
      <button type="button" data-fs-tab="stroke" title="Stroke paint">Stroke paint</button>
      <button type="button" data-fs-tab="style" title="Stroke style">Stroke style</button>
      <button type="button" data-fs-tab="advanced" title="Advanced">Advanced</button>
    </div>
    <p class="fs-placeholder hint" id="fs-placeholder" hidden>No object selected</p>

    <div data-fs-pane="fill" class="fs-pane">
      <div class="paint-modes" data-paint-for="fill"></div>
      <div class="fs-fill-rule">
        <span>Fill rule</span>
        <label class="check"><input type="radio" name="fs-fill-rule" value="nonzero" checked> Non-zero</label>
        <label class="check"><input type="radio" name="fs-fill-rule" value="evenodd"> Even-odd</label>
      </div>
      <div data-paint-page="fill"></div>
    </div>

    <div data-fs-pane="stroke" class="fs-pane" hidden>
      <div class="paint-modes" data-paint-for="stroke"></div>
      <div data-paint-page="stroke"></div>
    </div>

    <div data-fs-pane="style" class="fs-pane" hidden>
      <label>Width
        <span class="inline">
          <input type="number" id="stroke-width" min="0" step="0.1" value="1.5">
          <select id="stroke-width-unit">
            <option value="px">px</option><option value="mm">mm</option><option value="cm">cm</option>
            <option value="in">in</option><option value="pt">pt</option><option value="pc">pc</option>
            <option value="hairline">Hairline</option>
          </select>
        </span>
      </label>
      <div class="fs-row"><span>Dashes</span>
        <select id="stroke-dash-preset"></select>
      </div>
      <label>Pattern <input type="text" id="stroke-dash" placeholder="none"></label>
      <label>Offset <input type="number" id="stroke-dash-offset" value="0" step="0.1"></label>
      <div class="fs-row"><span>Markers</span></div>
      <label>Start <select id="marker-start"></select></label>
      <label>Mid <select id="marker-mid"></select></label>
      <label>End <select id="marker-end"></select></label>
      <div class="fs-row"><span>Cap</span>
        <div class="btn-row" id="stroke-caps">
          <button type="button" data-cap="butt" title="Butt cap" class="active">Butt</button>
          <button type="button" data-cap="round" title="Round cap">Round</button>
          <button type="button" data-cap="square" title="Square cap">Square</button>
        </div>
      </div>
      <div class="fs-row"><span>Join</span>
        <div class="btn-row" id="stroke-joins">
          <button type="button" data-join="miter" title="Miter join" class="active">Miter</button>
          <button type="button" data-join="round" title="Round join">Round</button>
          <button type="button" data-join="bevel" title="Bevel join">Bevel</button>
        </div>
      </div>
      <label>Miter limit <input type="number" id="stroke-miter" min="0" step="0.1" value="4"></label>
      <div class="fs-row"><span>Order</span>
        <select id="paint-order">
          <option value="normal">Fill, Stroke, Markers</option>
          <option value="fill stroke markers">Fill, Stroke, Markers</option>
          <option value="stroke fill markers">Stroke, Fill, Markers</option>
          <option value="fill markers stroke">Fill, Markers, Stroke</option>
          <option value="markers stroke fill">Markers, Stroke, Fill</option>
          <option value="stroke markers fill">Stroke, Markers, Fill</option>
          <option value="markers fill stroke">Markers, Fill, Stroke</option>
        </select>
      </div>
    </div>

    <div data-fs-pane="advanced" class="fs-pane" hidden>
      <label>Color picker format
        <select id="fs-format">
          <option>RGB</option><option>HSL</option><option>CMYK</option><option>HSV</option><option>CMS</option>
        </select>
      </label>
      <label>Color interpolation
        <select id="fs-interp">
          <option value="auto">auto</option>
          <option value="sRGB">sRGB</option>
          <option value="linearRGB">linearRGB</option>
        </select>
      </label>
      <label>Document profile
        <select id="fs-doc-profile">
          <option value="sRGB">sRGB</option>
        </select>
      </label>
      <details open>
        <summary>Recolor Selection</summary>
        <p class="hint">Pick a colour used in the selection, then replace it. Hue, saturation, and lightness can also shift every colour.</p>
        <div id="recolor-list" class="recolor-list"></div>
        <label>Replace with <input type="color" id="recolor-to" value="#4f8cc9"></label>
        <label class="check"><input type="checkbox" id="recolor-live" checked> Live preview</label>
        <button type="button" id="recolor-replace">Replace colour</button>
        <label>Hue <input type="range" id="recolor-h" min="-180" max="180" value="0"></label>
        <label>Saturation <input type="range" id="recolor-s" min="-100" max="100" value="0"></label>
        <label>Lightness <input type="range" id="recolor-l" min="-100" max="100" value="0"></label>
        <button type="button" id="recolor-apply">Recolor Selection</button>
      </details>
    </div>

    <div class="fs-composite">
      <label>Blur % <input type="number" id="fs-blur" min="0" max="100" step="0.1" value="0"></label>
      <label>Opacity % <input type="number" id="opacity" min="0" max="100" step="0.1" value="100"></label>
      <label>Blend
        <select id="fs-blend">
          <option value="normal">Normal</option>
          <option value="multiply">Multiply</option>
          <option value="screen">Screen</option>
          <option value="darken">Darken</option>
          <option value="lighten">Lighten</option>
          <option value="overlay">Overlay</option>
          <option value="color-dodge">Color dodge</option>
          <option value="color-burn">Color burn</option>
          <option value="hard-light">Hard light</option>
          <option value="soft-light">Soft light</option>
          <option value="difference">Difference</option>
          <option value="exclusion">Exclusion</option>
          <option value="hue">Hue</option>
          <option value="saturation">Saturation</option>
          <option value="color">Color</option>
          <option value="luminosity">Luminosity</option>
        </select>
      </label>
    </div>
    <input type="hidden" id="fill-none">
    <input type="hidden" id="fill-flat">
    <input type="hidden" id="stroke-none">
    <input type="color" id="fill-color" value="#4f8cc9" hidden>
    <input type="color" id="stroke-color" value="#1b1b1b" hidden>
  `);

  const MODE_DEFS = [
    { mode: "solid", label: "Flat", title: "Flat color" },
    { mode: "gradient", label: "Gradient", title: "Linear gradient fill" },
    { mode: "mesh", label: "Mesh", title: "Mesh fill" },
    { mode: "pattern", label: "Pattern", title: "Pattern and hatch fill" },
    { mode: "swatch", label: "Swatch", title: "Swatch color" },
    { mode: "derived", label: "Inherited", title: "Inherited" },
    { mode: "none", label: "None", title: "No paint" },
  ];

  function paintPageHtml(kind) {
    return `
      <div data-mode-page="none" hidden><p class="hint">No Paint</p></div>
      <div data-mode-page="derived" hidden>
        <label>Inherited paint
          <select data-derived="${kind}">
            <option value="unset">Unset</option>
            <option value="inherit">Inherit</option>
            <option value="context-fill">Context fill</option>
            <option value="context-stroke">Context stroke</option>
            <option value="currentColor">Current color</option>
          </select>
        </label>
      </div>
      <div data-mode-page="solid">
        <div class="btn-row" data-plate-row="${kind}">
          <button type="button" data-plate="rgb" class="active" title="RGB sliders">RGB</button>
          <button type="button" data-plate="hsl" title="HSL sliders">HSL</button>
          <button type="button" data-plate="hsv" title="HSV sliders">HSV</button>
          <button type="button" data-plate="cmyk" title="CMYK sliders">CMYK</button>
          <button type="button" data-plate="wheel" title="Colour wheel">Wheel</button>
          <button type="button" data-plate="cms" title="CMS / ICC">CMS</button>
        </div>
        <canvas class="color-wheel" data-wheel="${kind}" width="140" height="140" hidden></canvas>
        <div class="rgb-picker" data-picker="${kind}">
          <label>R <input type="range" min="0" max="255" data-ch="r" value="${kind === "fill" ? 79 : 27}"><input type="number" min="0" max="255" data-chn="r"></label>
          <label>G <input type="range" min="0" max="255" data-ch="g" value="${kind === "fill" ? 140 : 27}"><input type="number" min="0" max="255" data-chn="g"></label>
          <label>B <input type="range" min="0" max="255" data-ch="b" value="${kind === "fill" ? 201 : 27}"><input type="number" min="0" max="255" data-chn="b"></label>
          <label>A <input type="range" min="0" max="100" data-ch="a" value="100"><input type="number" min="0" max="100" data-chn="a"></label>
          <label>RGBA <input type="text" data-rgba maxlength="9"></label>
        </div>
        <div class="space-picker" data-space-picker="${kind}" hidden></div>
        <div class="cms-picker" data-cms="${kind}" hidden>
          <label>Profile
            <select data-cms-profile="${kind}">
              <option value="sRGB">sRGB</option>
              <option value="linearRGB">linearRGB</option>
            </select>
          </label>
          <label>Load ICC <input type="file" data-cms-file="${kind}" accept=".icc,.icm"></label>
          <p class="hint">CMS stores an ICC colour next to the screen colour, as Inkscape does.</p>
        </div>
      </div>
      <div data-mode-page="gradient" hidden>
        <label>Type
          <select data-grad-type="${kind}"><option value="linear">Linear</option><option value="radial">Radial</option></select>
        </label>
        <div class="btn-row">
          <button type="button" data-grad-dup="${kind}" title="Duplicate gradient">Duplicate</button>
          <button type="button" data-grad-rev="${kind}" title="Reverse gradient">Reverse</button>
          <button type="button" data-grad-rot="${kind}" title="Rotate gradient 90°">90°</button>
        </div>
        <label>Repeat
          <select data-grad-spread="${kind}">
            <option value="pad">None</option>
            <option value="repeat">Direct</option>
            <option value="reflect">Reflect</option>
          </select>
        </label>
        <label>Angle <input type="number" data-grad-angle="${kind}" value="0" step="1">
          <input type="range" data-grad-angle-slider="${kind}" min="-180" max="180" value="0">
        </label>
        <div class="grad-stops" data-grad-stops="${kind}"></div>
        <div class="btn-row">
          <button type="button" data-grad-add="${kind}">Add stop</button>
          <button type="button" data-grad-del="${kind}">Delete stop</button>
        </div>
        <label>Stop offset <input type="number" data-stop-offset="${kind}" min="0" max="1" step="0.01" value="0"></label>
        <label>Stop color <input type="color" data-stop-color="${kind}" value="#4f8cc9"></label>
      </div>
      <div data-mode-page="mesh" hidden>
        <p class="hint">Create a mesh, reuse a mesh, and edit mesh node colours.</p>
        <label>Mesh <select data-mesh-list="${kind}"></select></label>
        <div class="btn-row">
          <button type="button" data-mesh-new="${kind}">Create mesh</button>
          <button type="button" data-mesh-row="${kind}">Add row</button>
          <button type="button" data-mesh-col="${kind}">Add column</button>
        </div>
        <div class="mesh-nodes" data-mesh-nodes="${kind}"></div>
        <label>Node colour <input type="color" data-mesh-color="${kind}" value="#4f8cc9"></label>
      </div>
      <div data-mode-page="pattern" hidden>
        <label>Collection <select data-pattern-set="${kind}"></select></label>
        <label>Search <input type="search" data-pattern-search="${kind}" placeholder="Search patterns"></label>
        <div class="pattern-gallery" data-pattern-gallery="${kind}"></div>
        <label>Pattern <select data-pattern-list="${kind}"></select></label>
        <label>Pattern colour <input type="color" data-pattern-color="${kind}" value="#000000"></label>
        <label>Offset X <input type="number" data-pat-ox="${kind}" value="0" step="0.1"></label>
        <label>Offset Y <input type="number" data-pat-oy="${kind}" value="0" step="0.1"></label>
        <label>Scale X <input type="number" data-pat-sx="${kind}" value="1" step="0.05"></label>
        <label>Scale Y <input type="number" data-pat-sy="${kind}" value="1" step="0.05"></label>
        <label>Angle <input type="number" data-pat-angle="${kind}" value="0" step="1"></label>
        <label>Gap X <input type="number" data-pat-gx="${kind}" value="0" step="0.1"></label>
        <label>Gap Y <input type="number" data-pat-gy="${kind}" value="0" step="0.1"></label>
        <div data-hatch-controls="${kind}" hidden>
          <label>Pitch <input type="number" data-hatch-pitch="${kind}" value="8" step="0.1"></label>
          <label>Rotation <input type="number" data-hatch-rot="${kind}" value="45" step="1"></label>
          <label>Thickness <input type="number" data-hatch-thick="${kind}" value="1" step="0.1"></label>
        </div>
      </div>
      <div data-mode-page="swatch" hidden>
        <label>Swatch <select data-swatch-list="${kind}"></select></label>
        <button type="button" data-swatch-new="${kind}">New swatch from current colour</button>
      </div>
    `;
  }

  document.querySelector('[data-paint-page="fill"]').innerHTML = paintPageHtml("fill");
  document.querySelector('[data-paint-page="stroke"]').innerHTML = paintPageHtml("stroke");

  function fillModeButtons() {
    document.querySelectorAll(".paint-modes").forEach((row) => {
      const kind = row.dataset.paintFor;
      MODE_DEFS.forEach((def) => {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.paintMode = def.mode;
        b.dataset.paintKind = kind;
        b.title = def.title;
        b.textContent = def.label;
        row.appendChild(b);
      });
    });
  }
  fillModeButtons();

  const dashPreset = document.getElementById("stroke-dash-preset");
  [
    ["", "None"],
    ["1,1", "1:1"],
    ["1,2", "1:2"],
    ["1,3", "1:3"],
    ["2,1", "2:1"],
    ["3,1", "3:1"],
    ["4,2,1,2", "Dash-dot"],
    ["8,4", "Long dash"],
  ].forEach(([v, l]) => {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = l;
    dashPreset.appendChild(o);
  });
  ["marker-start", "marker-mid", "marker-end"].forEach((id) => {
    const sel = document.getElementById(id);
    MARKERS.forEach((m) => {
      const o = document.createElement("option");
      o.value = m.id;
      o.textContent = m.label;
      sel.appendChild(o);
    });
  });
  ["fill", "stroke"].forEach((kind) => {
    const sel = document.querySelector(`[data-pattern-list="${kind}"]`);
    PATTERNS.forEach((p) => {
      const o = document.createElement("option");
      o.value = p.id;
      o.textContent = p.label;
      sel.appendChild(o);
    });
  });
  window.InkPatternLibrary.load().then((items) => {
    state.library = items;
    fillPatternLists("fill");
    fillPatternLists("stroke");
  });
  fetch("color/srgb.icc").then((r) => r.ok ? r.arrayBuffer() : null).then((buf) => {
    if (buf && window.InkIcc) state.profiles.sRGB = window.InkIcc.parse(buf);
  }).catch(() => {});

  const state = {
    fillMode: "solid",
    strokeMode: "solid",
    fillStop: 0,
    strokeStop: 0,
    fillPlate: "rgb",
    strokePlate: "rgb",
    fillMeshNode: 0,
    strokeMeshNode: 0,
    fillPattern: "",
    strokePattern: "",
    ignore: false,
    library: [],
    profiles: { sRGB: null },
    profileBytes: {},
  };

  function pane(kind) {
    return document.querySelector(`[data-paint-page="${kind}"]`);
  }

  function showMode(kind, mode) {
    state[kind + "Mode"] = mode;
    document.querySelectorAll(`.paint-modes[data-paint-for="${kind}"] button`).forEach((b) => {
      b.classList.toggle("active", b.dataset.paintMode === mode);
    });
    pane(kind).querySelectorAll("[data-mode-page]").forEach((p) => {
      p.hidden = p.dataset.modePage !== mode;
    });
    if (kind === "fill") {
      document.getElementById("fill-none").checked = mode === "none";
      document.getElementById("fill-flat").checked = mode === "solid";
    } else {
      document.getElementById("stroke-none").checked = mode === "none";
    }
  }

  function setPicker(kind, hex, alpha) {
    const S = window.InkColorSpaces;
    const rgb = C.hexToRgb(hex);
    const root = document.querySelector(`[data-picker="${kind}"]`);
    root.querySelector('[data-ch="r"]').value = rgb.r;
    root.querySelector('[data-ch="g"]').value = rgb.g;
    root.querySelector('[data-ch="b"]').value = rgb.b;
    root.querySelector('[data-chn="r"]').value = rgb.r;
    root.querySelector('[data-chn="g"]').value = rgb.g;
    root.querySelector('[data-chn="b"]').value = rgb.b;
    const a = Math.round((alpha == null ? 1 : alpha) * 100);
    root.querySelector('[data-ch="a"]').value = a;
    root.querySelector('[data-chn="a"]').value = a;
    root.querySelector("[data-rgba]").value = C.rgbToHex(rgb.r, rgb.g, rgb.b).slice(1) + Math.round((alpha == null ? 1 : alpha) * 255).toString(16).padStart(2, "0");
    document.getElementById(kind === "fill" ? "fill-color" : "stroke-color").value = C.rgbToHex(rgb.r, rgb.g, rgb.b);
    renderSpacePicker(kind, rgb, a);
    drawWheel(kind, rgb);
  }

  function renderSpacePicker(kind, rgb, alpha) {
    const S = window.InkColorSpaces;
    const plate = state[kind + "Plate"];
    const host = document.querySelector(`[data-space-picker="${kind}"]`);
    const rgbRoot = document.querySelector(`[data-picker="${kind}"]`);
    const wheel = document.querySelector(`[data-wheel="${kind}"]`);
    const cms = document.querySelector(`[data-cms="${kind}"]`);
    rgbRoot.hidden = plate !== "rgb";
    host.hidden = plate === "rgb" || plate === "wheel" || plate === "cms";
    wheel.hidden = plate !== "wheel";
    cms.hidden = plate !== "cms";
    if (plate === "rgb" || plate === "wheel" || plate === "cms") {
      if (plate === "cms") {
        host.hidden = true;
        rgbRoot.hidden = false;
      }
      return;
    }
    let rows = [];
    if (plate === "hsl") {
      const v = S.rgbToHsl(rgb.r, rgb.g, rgb.b);
      rows = [["h", "H", 0, 360, v.h], ["s", "S", 0, 100, v.s], ["l", "L", 0, 100, v.l], ["a", "A", 0, 100, alpha]];
    } else if (plate === "hsv") {
      const v = S.rgbToHsv(rgb.r, rgb.g, rgb.b);
      rows = [["h", "H", 0, 360, v.h], ["s", "S", 0, 100, v.s], ["v", "V", 0, 100, v.v], ["a", "A", 0, 100, alpha]];
    } else if (plate === "cmyk") {
      const v = S.rgbToCmyk(rgb.r, rgb.g, rgb.b);
      rows = [["c", "C", 0, 100, v.c], ["m", "M", 0, 100, v.m], ["y", "Y", 0, 100, v.y], ["k", "K", 0, 100, v.k], ["a", "A", 0, 100, alpha]];
    }
    host.innerHTML = rows.map(([ch, label, min, max, val]) =>
      `<label>${label} <input type="range" min="${min}" max="${max}" data-space="${ch}" value="${Math.round(val)}"><input type="number" min="${min}" max="${max}" data-spacen="${ch}" value="${Math.round(val)}"></label>`
    ).join("");
  }

  function drawWheel(kind, rgb) {
    const canvas = document.querySelector(`[data-wheel="${kind}"]`);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const cx = canvas.width / 2, cy = canvas.height / 2, r = 62;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let a = 0; a < 360; a++) {
      const col = window.InkColorSpaces.hsvToRgb(a, 100, 100);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, (a - 90) * Math.PI / 180, (a - 88) * Math.PI / 180);
      ctx.fillStyle = window.InkColorSpaces.rgbToHex(col.r, col.g, col.b);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = window.InkColorSpaces.rgbToHex(rgb.r, rgb.g, rgb.b);
    ctx.fill();
  }

  function spaceToRgb(kind) {
    const S = window.InkColorSpaces;
    const plate = state[kind + "Plate"];
    const host = document.querySelector(`[data-space-picker="${kind}"]`);
    const val = (ch) => Number((host.querySelector(`[data-space="${ch}"]`) || {}).value || 0);
    if (plate === "hsl") return { ...S.hslToRgb(val("h"), val("s"), val("l")), alpha: val("a") / 100 };
    if (plate === "hsv") return { ...S.hsvToRgb(val("h"), val("s"), val("v")), alpha: val("a") / 100 };
    if (plate === "cmyk") return { ...S.cmykToRgb(val("c"), val("m"), val("y"), val("k")), alpha: val("a") / 100 };
    return null;
  }

  function pickerColor(kind) {
    const space = spaceToRgb(kind);
    if (space) return { hex: C.rgbToHex(space.r, space.g, space.b), alpha: space.alpha };
    const root = document.querySelector(`[data-picker="${kind}"]`);
    return {
      hex: C.rgbToHex(root.querySelector('[data-ch="r"]').value, root.querySelector('[data-ch="g"]').value, root.querySelector('[data-ch="b"]').value),
      alpha: Number(root.querySelector('[data-ch="a"]').value) / 100,
    };
  }

  function currentPaint(obj, kind) {
    return kind === "fill" ? (obj.fill || "#000000") : (obj.stroke || "none");
  }

  function modeFromPaint(paint) {
    if (!paint || paint === "none") return "none";
    if (paint === "inherit" || paint === "unset" || paint === "context-fill" || paint === "context-stroke" || paint === "currentColor") return "derived";
    if (String(paint).startsWith("url(#")) {
      const id = paint.slice(5, -1);
      const defs = (C.editor() && C.editor().scene && C.editor().scene.defs) || "";
      if (defs.includes(`id="${id}"`) && defs.includes("meshgradient")) return "mesh";
      if (defs.includes(`id="${id}"`) && (defs.includes("<pattern") || defs.includes("hatch"))) return "pattern";
      if (defs.includes(`inkscape:swatch`) && defs.includes(id)) return "swatch";
      return "gradient";
    }
    return "solid";
  }

  function parseDefs() {
    const raw = (C.editor() && C.editor().scene && C.editor().scene.defs) || "<defs id='defs1'></defs>";
    return new DOMParser().parseFromString(raw, "image/svg+xml");
  }

  async function writeDefs(doc) {
    const defs = doc.querySelector("defs") || doc.documentElement;
    await InkEngine.run("setDefs", defs.outerHTML);
  }

  function ensureDefs(doc) {
    let defs = doc.querySelector("defs");
    if (!defs) {
      defs = doc.createElementNS("http://www.w3.org/2000/svg", "defs");
      defs.setAttribute("id", "defs1");
      doc.documentElement.appendChild(defs);
    }
    return defs;
  }

  async function applyFlat(kind) {
    const { hex, alpha } = pickerColor(kind);
    const props = {};
    let paint = hex;
    if (state[kind + "Plate"] === "cms") {
      const profileName = document.querySelector(`[data-cms-profile="${kind}"]`).value;
      const rgb = C.hexToRgb(hex);
      const profile = state.profiles[profileName];
      let screen = rgb;
      let channels;
      if (profile && window.InkIcc) {
        if (profile.space === "CMYK") {
          const cmyk = window.InkColorSpaces.rgbToCmyk(rgb.r, rgb.g, rgb.b);
          channels = [cmyk.c / 100, cmyk.m / 100, cmyk.y / 100, cmyk.k / 100];
          screen = window.InkIcc.toSrgb(profile, channels);
        } else {
          channels = window.InkIcc.fromSrgbRgb(profile, rgb);
          screen = window.InkIcc.toSrgb(profile, channels);
        }
      } else {
        const cmyk = window.InkColorSpaces.rgbToCmyk(rgb.r, rgb.g, rgb.b);
        channels = [cmyk.c / 100, cmyk.m / 100, cmyk.y / 100, cmyk.k / 100];
      }
      const screenHex = C.rgbToHex(screen.r, screen.g, screen.b);
      paint = screenHex + " icc-color(" + profileName + ", " + channels.map((v) => Number(v).toFixed(4)).join(", ") + ")";
      await ensureProfile(profileName);
    }
    props[kind] = paint;
    props[kind === "fill" ? "fill-opacity" : "stroke-opacity"] = String(alpha);
    await C.setStyle(props);
  }

  async function ensureProfile(name) {
    const doc = parseDefs();
    const defs = ensureDefs(doc);
    if (![...defs.querySelectorAll("color-profile")].some((n) => n.getAttribute("name") === name || n.id === name)) {
      const profile = doc.createElementNS("http://www.w3.org/2000/svg", "color-profile");
      profile.setAttribute("id", name);
      profile.setAttribute("name", name);
      defs.appendChild(profile);
      await writeDefs(doc);
    }
  }

  async function applyNone(kind) {
    await C.setStyle({ [kind]: "none" });
  }

  async function applyDerived(kind, value) {
    await C.setStyle({ [kind]: value === "unset" ? "" : value });
  }

  function gradientIdFromPaint(paint) {
    const m = /url\(#([^)]+)\)/.exec(paint || "");
    return m ? m[1] : "";
  }

  async function makeGradient(kind, type) {
    const obj = C.selectedObjects()[0];
    const box = C.unionBox(C.selectedIds()) || { x0: 0, y0: 0, x1: 100, y1: 100 };
    const paint = obj ? currentPaint(obj, kind) : "#4f8cc9";
    const start = paint[0] === "#" ? paint : "#4f8cc9";
    const id = (type === "radial" ? "radial" : "linear") + Date.now();
    const doc = parseDefs();
    const defs = ensureDefs(doc);
    const ns = "http://www.w3.org/2000/svg";
    const g = doc.createElementNS(ns, type === "radial" ? "radialGradient" : "linearGradient");
    g.setAttribute("id", id);
    g.setAttribute("gradientUnits", "userSpaceOnUse");
    if (type === "radial") {
      g.setAttribute("cx", String((box.x0 + box.x1) / 2));
      g.setAttribute("cy", String((box.y0 + box.y1) / 2));
      g.setAttribute("r", String(Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2));
    } else {
      g.setAttribute("x1", String(box.x0));
      g.setAttribute("y1", String((box.y0 + box.y1) / 2));
      g.setAttribute("x2", String(box.x1));
      g.setAttribute("y2", String((box.y0 + box.y1) / 2));
    }
    [["0", start, "1"], ["1", start, "0"]].forEach(([off, col, op]) => {
      const s = doc.createElementNS(ns, "stop");
      s.setAttribute("offset", off);
      s.setAttribute("stop-color", col);
      s.setAttribute("stop-opacity", op);
      g.appendChild(s);
    });
    defs.appendChild(g);
    await writeDefs(doc);
    await C.setStyle({ [kind]: "url(#" + id + ")" });
  }

  function currentGradient(kind) {
    const obj = C.selectedObjects()[0];
    if (!obj) return null;
    const id = gradientIdFromPaint(currentPaint(obj, kind));
    if (!id) return null;
    const doc = parseDefs();
    return { id, node: doc.getElementById(id), doc };
  }

  function renderStops(kind) {
    const g = currentGradient(kind);
    const host = document.querySelector(`[data-grad-stops="${kind}"]`);
    host.replaceChildren();
    if (!g || !g.node) return;
    [...g.node.querySelectorAll("stop")].forEach((stop, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(Math.round(Number(stop.getAttribute("offset") || 0) * 100)) + "%";
      b.style.background = stop.getAttribute("stop-color") || "#000";
      b.classList.toggle("active", i === state[kind + "Stop"]);
      b.addEventListener("click", () => {
        state[kind + "Stop"] = i;
        document.querySelector(`[data-stop-offset="${kind}"]`).value = stop.getAttribute("offset") || 0;
        document.querySelector(`[data-stop-color="${kind}"]`).value = (stop.getAttribute("stop-color") || "#000000").slice(0, 7);
        renderStops(kind);
      });
      host.appendChild(b);
    });
  }

  async function editGradient(kind, fn) {
    const g = currentGradient(kind);
    if (!g || !g.node) return;
    fn(g.node, g.doc);
    await writeDefs(g.doc);
    await C.sync();
    renderStops(kind);
  }

  async function makeMesh(kind) {
    const box = C.unionBox(C.selectedIds()) || { x0: 0, y0: 0, x1: 100, y1: 100 };
    const id = "mesh" + Date.now();
    const x = box.x0, y = box.y0, w = Math.max(1, box.x1 - box.x0), h = Math.max(1, box.y1 - box.y0);
    const { hex } = pickerColor(kind);
    const xml = `<meshgradient id="${id}" x="${x}" y="${y}" gradientUnits="userSpaceOnUse">` +
      `<meshrow>` +
      `<meshpatch><stop path="c ${w / 2},0 ${w / 2},0 ${w / 2},0" stop-color="${hex}"/><stop path="c 0,${h / 2} 0,${h / 2} 0,${h / 2}" stop-color="#ffffff"/><stop path="c ${-w / 2},0 ${-w / 2},0 ${-w / 2},0" stop-color="#e07a5f"/><stop path="c 0,${-h / 2} 0,${-h / 2} 0,${-h / 2}" stop-color="#81b29a"/></meshpatch>` +
      `<meshpatch><stop path="c ${w / 2},0 ${w / 2},0 ${w / 2},0" stop-color="#ffffff"/><stop path="c 0,${h / 2} 0,${h / 2} 0,${h / 2}" stop-color="#1b1b1b"/><stop path="c ${-w / 2},0 ${-w / 2},0 ${-w / 2},0" stop-color="#4f8cc9"/></meshpatch>` +
      `</meshrow>` +
      `<meshrow>` +
      `<meshpatch><stop path="c ${w / 2},0 ${w / 2},0 ${w / 2},0" stop-color="#81b29a"/><stop path="c 0,${h / 2} 0,${h / 2} 0,${h / 2}" stop-color="#e07a5f"/><stop path="c ${-w / 2},0 ${-w / 2},0 ${-w / 2},0" stop-color="#ffffff"/></meshpatch>` +
      `<meshpatch><stop path="c ${w / 2},0 ${w / 2},0 ${w / 2},0" stop-color="#1b1b1b"/><stop path="c 0,${h / 2} 0,${h / 2} 0,${h / 2}" stop-color="#4f8cc9"/><stop path="c ${-w / 2},0 ${-w / 2},0 ${-w / 2},0" stop-color="#e07a5f"/></meshpatch>` +
      `</meshrow></meshgradient>`;
    const doc = parseDefs();
    ensureDefs(doc).insertAdjacentHTML("beforeend", xml);
    await writeDefs(doc);
    await C.setStyle({ [kind]: "url(#" + id + ")" });
    renderMeshNodes(kind);
  }

  function currentMesh(kind) {
    const obj = C.selectedObjects()[0];
    if (!obj) return null;
    const id = gradientIdFromPaint(currentPaint(obj, kind));
    if (!id) return null;
    const doc = parseDefs();
    const node = doc.getElementById(id);
    if (!node || node.tagName.toLowerCase() !== "meshgradient") return null;
    return { id, node, doc };
  }

  function meshStops(mesh) {
    return mesh ? [...mesh.node.querySelectorAll("stop")] : [];
  }

  function renderMeshNodes(kind) {
    const host = document.querySelector(`[data-mesh-nodes="${kind}"]`);
    if (!host) return;
    host.replaceChildren();
    const mesh = currentMesh(kind);
    meshStops(mesh).forEach((stop, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(i + 1);
      b.style.background = stop.getAttribute("stop-color") || "#888";
      b.classList.toggle("active", i === state[kind + "MeshNode"]);
      b.addEventListener("click", () => {
        state[kind + "MeshNode"] = i;
        document.querySelector(`[data-mesh-color="${kind}"]`).value = (stop.getAttribute("stop-color") || "#000000").slice(0, 7);
        renderMeshNodes(kind);
      });
      host.appendChild(b);
    });
  }

  async function editMesh(kind, fn) {
    const mesh = currentMesh(kind);
    if (!mesh) return;
    fn(mesh.node, mesh.doc);
    await writeDefs(mesh.doc);
    await C.sync();
    renderMeshNodes(kind);
  }

  function patternTransform(kind) {
    const ox = Number(document.querySelector(`[data-pat-ox="${kind}"]`).value) || 0;
    const oy = Number(document.querySelector(`[data-pat-oy="${kind}"]`).value) || 0;
    const sx = Number(document.querySelector(`[data-pat-sx="${kind}"]`).value) || 1;
    const sy = Number(document.querySelector(`[data-pat-sy="${kind}"]`).value) || 1;
    const angle = Number(document.querySelector(`[data-pat-angle="${kind}"]`).value) || 0;
    return `translate(${ox} ${oy}) rotate(${angle}) scale(${sx} ${sy})`;
  }

  async function applyPattern(kind) {
    const list = document.querySelector(`[data-pattern-list="${kind}"]`);
    const idBase = list.value || state[kind + "Pattern"];
    const color = document.querySelector(`[data-pattern-color="${kind}"]`).value;
    const stock = state.library.find((p) => p.id === idBase);
    const spec = PATTERNS.find((p) => p.id === idBase);
    const id = "pat" + Date.now();
    const gx = Number(document.querySelector(`[data-pat-gx="${kind}"]`).value) || 0;
    const gy = Number(document.querySelector(`[data-pat-gy="${kind}"]`).value) || 0;
    let xml = "";
    if (stock && stock.kind === "hatch") {
      const pitch = Number(document.querySelector(`[data-hatch-pitch="${kind}"]`).value) || stock.width || 8;
      const rot = Number(document.querySelector(`[data-hatch-rot="${kind}"]`).value) || 45;
      const thick = Number(document.querySelector(`[data-hatch-thick="${kind}"]`).value) || 1;
      xml = stock.xml
        .replace(/id="[^"]+"/, `id="${id}"`)
        .replace(/pitch="[^"]*"/, `pitch="${pitch}"`)
        .replace(/rotate="[^"]*"/, `rotate="${rot}"`)
        .replace(/stroke-width:[^;"]+/g, `stroke-width:${thick}`)
        .replace(/stroke="[^"]*"/g, `stroke="${color}"`);
      if (!/id="/.test(xml)) xml = xml.replace("<hatch", `<hatch id="${id}"`);
    } else if (stock) {
      xml = stock.xml.replace(/id="[^"]+"/, `id="${id}"`);
      xml = xml.replace(/fill="#[0-9a-fA-F]{3,8}"/g, `fill="${color}"`).replace(/stroke="#[0-9a-fA-F]{3,8}"/g, `stroke="${color}"`);
    } else {
      const pitch = (spec && spec.pitch) || 8;
      let inner = "";
      if (spec && spec.id === "Dots") inner = `<circle cx="${pitch / 2}" cy="${pitch / 2}" r="${pitch / 5}" fill="${color}"/>`;
      else if (spec && spec.id === "Checks") inner = `<rect width="${pitch / 2}" height="${pitch / 2}" fill="${color}"/><rect x="${pitch / 2}" y="${pitch / 2}" width="${pitch / 2}" height="${pitch / 2}" fill="${color}"/>`;
      else inner = `<path d="M 0 ${pitch} L ${pitch} 0" stroke="${color}" stroke-width="2" fill="none"/>`;
      xml = `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${pitch + gx}" height="${pitch + gy}" patternTransform="${patternTransform(kind)}">${inner}</pattern>`;
    }
    const doc = parseDefs();
    const parsed = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">${xml}</svg>`,
      "image/svg+xml"
    );
    const node = parsed.documentElement.firstElementChild;
    if (!node) return;
    if (stock && stock.kind !== "hatch") {
      const w = (stock.width || Number(node.getAttribute("width")) || 8) + gx;
      const h = (stock.height || Number(node.getAttribute("height")) || 8) + gy;
      node.setAttribute("width", String(w));
      node.setAttribute("height", String(h));
      node.setAttribute("patternTransform", patternTransform(kind));
      node.removeAttribute("x");
      node.removeAttribute("y");
    }
    const defs = ensureDefs(doc);
    const href = node.getAttribute("xlink:href") || node.getAttribute("href");
    if (href && stock) {
      const refId = href.replace(/^#/, "");
      const ref = state.library.find((p) => p.id === refId);
      if (ref && !doc.getElementById(refId)) {
        const refDoc = new DOMParser().parseFromString(
          `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">${ref.xml}</svg>`,
          "image/svg+xml"
        );
        const refNode = refDoc.documentElement.firstElementChild;
        if (refNode) {
          refNode.removeAttribute("patternTransform");
          refNode.removeAttribute("x");
          refNode.removeAttribute("y");
          defs.appendChild(doc.importNode(refNode, true));
        }
      }
    }
    defs.appendChild(doc.importNode(node, true));
    await writeDefs(doc);
    await C.setStyle({ [kind]: "url(#" + id + ")" });
  }

  function fillPatternLists(kind) {
    const setSel = document.querySelector(`[data-pattern-set="${kind}"]`);
    const list = document.querySelector(`[data-pattern-list="${kind}"]`);
    const gallery = document.querySelector(`[data-pattern-gallery="${kind}"]`);
    const search = (document.querySelector(`[data-pattern-search="${kind}"]`).value || "").toLowerCase();
    if (!setSel.options.length) {
      ["Document", ...window.InkPatternLibrary.SETS.map((s) => s.replace(/\.svg$/, ""))].forEach((name) => {
        const o = document.createElement("option");
        o.value = name;
        o.textContent = name;
        setSel.appendChild(o);
      });
      setSel.value = "Patterns";
    }
    const setName = setSel.value || "Patterns";
    let items = state.library.filter((p) => p.set === setName);
    if (setName === "Document") {
      const doc = parseDefs();
      items = [...doc.querySelectorAll("pattern, hatch")].map((el) => ({
        id: el.id, label: el.getAttribute("inkscape:label") || el.id, kind: el.tagName.toLowerCase(), set: "Document", xml: el.outerHTML,
      }));
    }
    if (search) items = items.filter((p) => (p.label + " " + p.id).toLowerCase().includes(search));
    list.replaceChildren();
    gallery.replaceChildren();
    items.forEach((p) => {
      const o = document.createElement("option");
      o.value = p.id;
      o.textContent = p.label;
      list.appendChild(o);
      const b = document.createElement("button");
      b.type = "button";
      b.title = p.label;
      b.textContent = p.label;
      b.classList.toggle("active", p.id === (list.value || state[kind + "Pattern"]));
      b.addEventListener("click", async () => {
        list.value = p.id;
        state[kind + "Pattern"] = p.id;
        document.querySelector(`[data-hatch-controls="${kind}"]`).hidden = p.kind !== "hatch";
        await applyPattern(kind);
        fillPatternLists(kind);
      });
      gallery.appendChild(b);
    });
    if (!list.value && items[0]) list.value = items[0].id;
  }

  async function applySwatch(kind, existingId) {
    const { hex } = pickerColor(kind);
    const doc = parseDefs();
    const defs = ensureDefs(doc);
    let id = existingId;
    if (!id) {
      id = "swatch" + Date.now();
      defs.insertAdjacentHTML("beforeend", `<linearGradient id="${id}" inkscape:swatch="solid" inkscape:label="${hex}"><stop offset="0" stop-color="${hex}"/></linearGradient>`);
      await writeDefs(doc);
    }
    await C.setStyle({ [kind]: "url(#" + id + ")" });
  }

  function refreshLists() {
    const doc = parseDefs();
    ["fill", "stroke"].forEach((kind) => {
      const mesh = document.querySelector(`[data-mesh-list="${kind}"]`);
      const swatch = document.querySelector(`[data-swatch-list="${kind}"]`);
      mesh.replaceChildren();
      swatch.replaceChildren();
      doc.querySelectorAll("meshgradient").forEach((n) => {
        const o = document.createElement("option");
        o.value = n.id;
        o.textContent = n.id;
        mesh.appendChild(o);
      });
      doc.querySelectorAll("[inkscape\\:swatch], linearGradient, radialGradient").forEach((n) => {
        if (!n.getAttribute("inkscape:swatch") && n.getAttribute("inkscape:swatch") !== "") {
          if (!n.hasAttribute("inkscape:swatch")) return;
        }
        const o = document.createElement("option");
        o.value = n.id;
        o.textContent = n.getAttribute("inkscape:label") || n.id;
        swatch.appendChild(o);
      });
    });
  }

  async function ensureMarkers() {
    const doc = parseDefs();
    const defs = ensureDefs(doc);
    const shapes = {
      Arrow1L: '<path d="M 0,0 L 10,5 L 0,10 L 3,5 z" fill="context-stroke"/>',
      Arrow2L: '<path d="M 0,0 L 10,5 L 0,10 z" fill="context-stroke"/>',
      DotL: '<circle cx="5" cy="5" r="4" fill="context-stroke"/>',
      SquareL: '<rect x="1" y="1" width="8" height="8" fill="context-stroke"/>',
    };
    let changed = false;
    Object.entries(shapes).forEach(([id, inner]) => {
      if (!doc.getElementById(id)) {
        defs.insertAdjacentHTML("beforeend", `<marker id="${id}" orient="auto" markerWidth="10" markerHeight="10" refX="5" refY="5">${inner}</marker>`);
        changed = true;
      }
    });
    if (changed) await writeDefs(doc);
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        default: h = (r - g) / d + 4;
      }
      h /= 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }

  function hslToRgb(h, s, l) {
    h /= 360; s /= 100; l /= 100;
    if (s === 0) {
      const v = Math.round(l * 255);
      return { r: v, g: v, b: v };
    }
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return {
      r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      g: Math.round(hue2rgb(p, q, h) * 255),
      b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    };
  }

  function selectionColors() {
    const colors = new Set();
    C.selectedObjects().forEach((obj) => {
      [obj.fill, obj.stroke].forEach((paint) => {
        if (paint && paint[0] === "#") colors.add(paint.slice(0, 7).toLowerCase());
      });
    });
    return [...colors];
  }

  function renderRecolorList() {
    const host = document.getElementById("recolor-list");
    if (!host) return;
    host.replaceChildren();
    selectionColors().forEach((hex) => {
      const b = document.createElement("button");
      b.type = "button";
      b.style.background = hex;
      b.title = hex;
      b.dataset.recolorFrom = hex;
      b.addEventListener("click", () => {
        host.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      });
      host.appendChild(b);
    });
  }

  async function replaceColor() {
    const active = document.querySelector("#recolor-list button.active");
    if (!active) return;
    const from = active.dataset.recolorFrom;
    const to = document.getElementById("recolor-to").value;
    const objs = C.selectedObjects();
    await InkEngine.call("beginUndo");
    for (const obj of objs) {
      await C.selectOnly(obj.id);
      if (obj.fill && obj.fill.slice(0, 7).toLowerCase() === from) await InkEngine.call("setFill", to);
      if (obj.stroke && obj.stroke.slice(0, 7).toLowerCase() === from) await InkEngine.call("setStroke", to);
    }
    await C.restoreSelection(objs.map((o) => o.id));
    await InkEngine.call("endUndo");
    await C.sync();
  }

  async function recolor() {
    const dh = Number(document.getElementById("recolor-h").value) || 0;
    const ds = Number(document.getElementById("recolor-s").value) || 0;
    const dl = Number(document.getElementById("recolor-l").value) || 0;
    const objs = C.selectedObjects();
    await InkEngine.call("beginUndo");
    for (const obj of objs) {
      await C.selectOnly(obj.id);
      for (const kind of ["fill", "stroke"]) {
        const paint = kind === "fill" ? obj.fill : obj.stroke;
        if (!paint || paint === "none" || paint[0] !== "#") continue;
        const rgb = C.hexToRgb(paint);
        const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
        const next = hslToRgb((hsl.h + dh + 360) % 360, Math.max(0, Math.min(100, hsl.s + ds)), Math.max(0, Math.min(100, hsl.l + dl)));
        await InkEngine.call(kind === "fill" ? "setFill" : "setStroke", C.rgbToHex(next.r, next.g, next.b));
      }
    }
    await C.restoreSelection(objs.map((o) => o.id));
    await InkEngine.call("endUndo");
    await C.sync();
  }

  async function applyBlurOpacity() {
    const blur = Number(document.getElementById("fs-blur").value) || 0;
    const opacity = (Number(document.getElementById("opacity").value) || 0) / 100;
    const blend = document.getElementById("fs-blend").value;
    const props = { opacity: String(opacity), "mix-blend-mode": blend };
    if (blur > 0) {
      const id = "blur" + Date.now();
      const std = blur / 4;
      const doc = parseDefs();
      ensureDefs(doc).insertAdjacentHTML("beforeend", `<filter id="${id}" inkscape:label="blur"><feGaussianBlur stdDeviation="${std}"/></filter>`);
      await writeDefs(doc);
      props.filter = "url(#" + id + ")";
    } else {
      props.filter = "";
    }
    await C.setStyle(props);
  }

  function updateFromSelection() {
    if (state.ignore) return;
    const objs = C.selectedObjects();
    const placeholder = document.getElementById("fs-placeholder");
    const panes = document.querySelectorAll(".fs-pane, .fs-composite");
    if (!objs.length) {
      placeholder.hidden = false;
      placeholder.textContent = "No object selected";
      panes.forEach((p) => { p.style.opacity = "0.5"; });
      return;
    }
    placeholder.hidden = true;
    panes.forEach((p) => { p.style.opacity = "1"; });
    const first = objs[0];
    const fills = new Set(objs.map((o) => o.fill));
    const strokes = new Set(objs.map((o) => o.stroke));
    if (fills.size > 1 || strokes.size > 1) {
      placeholder.hidden = false;
      placeholder.textContent = "Multiple styles";
    }
    const fillMode = modeFromPaint(first.fill);
    const strokeMode = modeFromPaint(first.stroke);
    showMode("fill", fillMode);
    showMode("stroke", strokeMode);
    if (first.fill && first.fill[0] === "#") setPicker("fill", first.fill, first.fillOpacity);
    if (first.stroke && first.stroke[0] === "#") setPicker("stroke", first.stroke, first.strokeOpacity);
    document.querySelectorAll('input[name="fs-fill-rule"]').forEach((r) => {
      r.checked = r.value === (first.fillRule || "nonzero");
    });
    const unit = document.getElementById("stroke-width-unit").value;
    if (unit !== "hairline") document.getElementById("stroke-width").value = C.fromPx(first.strokeWidth, unit).toFixed(3).replace(/\.?0+$/, "");
    document.getElementById("stroke-dash").value = first.strokeDasharray || "";
    document.getElementById("stroke-dash-offset").value = first.strokeDashoffset || 0;
    document.getElementById("stroke-miter").value = first.strokeMiterlimit || 4;
    document.querySelectorAll("#stroke-caps button").forEach((b) => b.classList.toggle("active", b.dataset.cap === (first.strokeLinecap || "butt")));
    document.querySelectorAll("#stroke-joins button").forEach((b) => b.classList.toggle("active", b.dataset.join === (first.strokeLinejoin || "miter")));
    document.getElementById("opacity").value = Math.round((first.opacity == null ? 1 : first.opacity) * 1000) / 10;
    document.getElementById("fs-blend").value = first.mixBlendMode || "normal";
    if (first.colorInterpolation) document.getElementById("fs-interp").value = first.colorInterpolation;
    refreshLists();
    renderStops("fill");
    renderStops("stroke");
    renderMeshNodes("fill");
    renderMeshNodes("stroke");
    renderRecolorList();
    fillPatternLists("fill");
    fillPatternLists("stroke");
  }

  C.ready(() => {
    document.querySelectorAll("[data-fs-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-fs-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll("[data-fs-pane]").forEach((p) => { p.hidden = p.dataset.fsPane !== btn.dataset.fsTab; });
      });
    });

    document.querySelectorAll("[data-paint-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const kind = btn.dataset.paintKind;
        const mode = btn.dataset.paintMode;
        showMode(kind, mode);
        if (mode === "none") await applyNone(kind);
        else if (mode === "solid") await applyFlat(kind);
        else if (mode === "gradient") await makeGradient(kind, "linear");
        else if (mode === "mesh") await makeMesh(kind);
        else if (mode === "pattern") await applyPattern(kind);
        else if (mode === "swatch") await applySwatch(kind);
        else if (mode === "derived") await applyDerived(kind, "unset");
      });
    });

    ["fill", "stroke"].forEach((kind) => {
      const root = document.querySelector(`[data-picker="${kind}"]`);
      const onRgb = async () => {
        ["r", "g", "b", "a"].forEach((ch) => {
          root.querySelector(`[data-chn="${ch}"]`).value = root.querySelector(`[data-ch="${ch}"]`).value;
        });
        await applyFlat(kind);
      };
      root.querySelectorAll("[data-ch]").forEach((el) => el.addEventListener("input", onRgb));
      root.querySelectorAll("[data-chn]").forEach((el) => el.addEventListener("change", async () => {
        root.querySelector(`[data-ch="${el.dataset.chn}"]`).value = el.value;
        await applyFlat(kind);
      }));
      root.querySelector("[data-rgba]").addEventListener("change", async (e) => {
        const v = e.target.value.replace("#", "");
        if (v.length >= 6) {
          setPicker(kind, "#" + v.slice(0, 6), v.length >= 8 ? parseInt(v.slice(6, 8), 16) / 255 : 1);
          await applyFlat(kind);
        }
      });
      document.querySelector(`[data-derived="${kind}"]`).addEventListener("change", async (e) => applyDerived(kind, e.target.value));
      document.querySelector(`[data-grad-type="${kind}"]`).addEventListener("change", async (e) => makeGradient(kind, e.target.value));
      document.querySelector(`[data-grad-rev="${kind}"]`).addEventListener("click", () => editGradient(kind, (node) => {
        const stops = [...node.querySelectorAll("stop")];
        const data = stops.map((s) => ({ o: Number(s.getAttribute("offset") || 0), c: s.getAttribute("stop-color"), a: s.getAttribute("stop-opacity") }));
        data.reverse();
        stops.forEach((s, i) => {
          s.setAttribute("offset", String(1 - data[i].o));
          s.setAttribute("stop-color", data[i].c);
          if (data[i].a) s.setAttribute("stop-opacity", data[i].a);
        });
      }));
      document.querySelector(`[data-grad-dup="${kind}"]`).addEventListener("click", async () => {
        const g = currentGradient(kind);
        if (!g || !g.node) return;
        const copy = g.node.cloneNode(true);
        copy.id = g.id + "copy";
        ensureDefs(g.doc).appendChild(copy);
        await writeDefs(g.doc);
        await C.setStyle({ [kind]: "url(#" + copy.id + ")" });
      });
      document.querySelector(`[data-grad-rot="${kind}"]`).addEventListener("click", () => editGradient(kind, (node) => {
        if (node.tagName.toLowerCase() !== "lineargradient") return;
        const x1 = Number(node.getAttribute("x1") || 0), y1 = Number(node.getAttribute("y1") || 0);
        const x2 = Number(node.getAttribute("x2") || 1), y2 = Number(node.getAttribute("y2") || 0);
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        node.setAttribute("x1", String(cx - (y1 - cy)));
        node.setAttribute("y1", String(cy + (x1 - cx)));
        node.setAttribute("x2", String(cx - (y2 - cy)));
        node.setAttribute("y2", String(cy + (x2 - cx)));
      }));
      document.querySelector(`[data-grad-spread="${kind}"]`).addEventListener("change", (e) => editGradient(kind, (node) => node.setAttribute("spreadMethod", e.target.value)));
      const applyAngle = (deg) => editGradient(kind, (node) => {
        if (node.tagName.toLowerCase() !== "lineargradient") return;
        const box = C.unionBox(C.selectedIds()) || { x0: 0, y0: 0, x1: 100, y1: 100 };
        const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
        const len = Math.max(box.x1 - box.x0, box.y1 - box.y0) / 2;
        const rad = (Number(deg) || 0) * Math.PI / 180;
        node.setAttribute("x1", String(cx - Math.cos(rad) * len));
        node.setAttribute("y1", String(cy - Math.sin(rad) * len));
        node.setAttribute("x2", String(cx + Math.cos(rad) * len));
        node.setAttribute("y2", String(cy + Math.sin(rad) * len));
      });
      document.querySelector(`[data-grad-angle="${kind}"]`).addEventListener("change", (e) => applyAngle(e.target.value));
      document.querySelector(`[data-grad-angle-slider="${kind}"]`).addEventListener("change", (e) => {
        document.querySelector(`[data-grad-angle="${kind}"]`).value = e.target.value;
        applyAngle(e.target.value);
      });
      document.querySelector(`[data-grad-add="${kind}"]`).addEventListener("click", () => editGradient(kind, (node, doc) => {
        const s = doc.createElementNS("http://www.w3.org/2000/svg", "stop");
        s.setAttribute("offset", "0.5");
        s.setAttribute("stop-color", document.querySelector(`[data-stop-color="${kind}"]`).value);
        node.appendChild(s);
      }));
      document.querySelector(`[data-grad-del="${kind}"]`).addEventListener("click", () => editGradient(kind, (node) => {
        const stops = node.querySelectorAll("stop");
        if (stops.length > 2) stops[state[kind + "Stop"]].remove();
      }));
      document.querySelector(`[data-stop-offset="${kind}"]`).addEventListener("change", (e) => editGradient(kind, (node) => {
        const stop = node.querySelectorAll("stop")[state[kind + "Stop"]];
        if (stop) stop.setAttribute("offset", e.target.value);
      }));
      document.querySelector(`[data-stop-color="${kind}"]`).addEventListener("input", (e) => editGradient(kind, (node) => {
        const stop = node.querySelectorAll("stop")[state[kind + "Stop"]];
        if (stop) stop.setAttribute("stop-color", e.target.value);
      }));
      document.querySelectorAll(`[data-plate-row="${kind}"] button`).forEach((btn) => {
        btn.addEventListener("click", async () => {
          state[kind + "Plate"] = btn.dataset.plate;
          document.querySelectorAll(`[data-plate-row="${kind}"] button`).forEach((b) => b.classList.toggle("active", b === btn));
          const { hex, alpha } = pickerColor(kind);
          setPicker(kind, hex, alpha);
          if (btn.dataset.plate === "cms") await applyFlat(kind);
        });
      });
      document.querySelector(`[data-space-picker="${kind}"]`).addEventListener("input", async (e) => {
        if (!e.target.dataset.space && !e.target.dataset.spacen) return;
        const ch = e.target.dataset.space || e.target.dataset.spacen;
        const host = document.querySelector(`[data-space-picker="${kind}"]`);
        host.querySelector(`[data-space="${ch}"]`).value = e.target.value;
        host.querySelector(`[data-spacen="${ch}"]`).value = e.target.value;
        const rgb = spaceToRgb(kind);
        if (rgb) setPicker(kind, C.rgbToHex(rgb.r, rgb.g, rgb.b), rgb.alpha);
        await applyFlat(kind);
      });
      document.querySelector(`[data-wheel="${kind}"]`).addEventListener("pointerdown", async (e) => {
        const canvas = e.currentTarget;
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * canvas.width / rect.width - canvas.width / 2;
        const y = (e.clientY - rect.top) * canvas.height / rect.height - canvas.height / 2;
        const hue = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360;
        const sat = Math.min(100, Math.hypot(x, y) / 62 * 100);
        const rgb = window.InkColorSpaces.hsvToRgb(hue, sat, 100);
        setPicker(kind, C.rgbToHex(rgb.r, rgb.g, rgb.b), pickerColor(kind).alpha);
        await applyFlat(kind);
      });
      document.querySelector(`[data-cms-profile="${kind}"]`).addEventListener("change", () => applyFlat(kind));
      document.querySelector(`[data-cms-file="${kind}"]`).addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const name = file.name.replace(/\.(icc|icm)$/i, "");
        const buf = await file.arrayBuffer();
        state.profiles[name] = window.InkIcc.parse(buf);
        state.profileBytes = state.profileBytes || {};
        state.profileBytes[name] = buf;
        const sel = document.querySelector(`[data-cms-profile="${kind}"]`);
        if (![...sel.options].some((o) => o.value === name)) {
          const o = document.createElement("option");
          o.value = name;
          o.textContent = name;
          sel.appendChild(o);
        }
        sel.value = name;
        const docSel = document.getElementById("fs-doc-profile");
        if (![...docSel.options].some((o) => o.value === name)) {
          const o = document.createElement("option");
          o.value = name;
          o.textContent = name;
          docSel.appendChild(o);
        }
        await applyFlat(kind);
      });
      document.querySelector(`[data-mesh-new="${kind}"]`).addEventListener("click", () => makeMesh(kind));
      document.querySelector(`[data-mesh-list="${kind}"]`).addEventListener("change", async (e) => {
        if (e.target.value) {
          await C.setStyle({ [kind]: "url(#" + e.target.value + ")" });
          renderMeshNodes(kind);
        }
      });
      document.querySelector(`[data-mesh-color="${kind}"]`).addEventListener("input", (e) => editMesh(kind, (node) => {
        const stop = node.querySelectorAll("stop")[state[kind + "MeshNode"]];
        if (stop) stop.setAttribute("stop-color", e.target.value);
      }));
      document.querySelector(`[data-mesh-row="${kind}"]`).addEventListener("click", () => editMesh(kind, (node) => {
        const rows = node.querySelectorAll("meshrow");
        if (!rows.length) return;
        node.appendChild(rows[rows.length - 1].cloneNode(true));
      }));
      document.querySelector(`[data-mesh-col="${kind}"]`).addEventListener("click", () => editMesh(kind, (node) => {
        node.querySelectorAll("meshrow").forEach((row) => {
          const patches = row.querySelectorAll("meshpatch");
          if (patches.length) row.appendChild(patches[patches.length - 1].cloneNode(true));
        });
      }));
      document.querySelector(`[data-pattern-set="${kind}"]`).addEventListener("change", () => fillPatternLists(kind));
      document.querySelector(`[data-pattern-search="${kind}"]`).addEventListener("input", () => fillPatternLists(kind));
      document.querySelector(`[data-pattern-list="${kind}"]`).addEventListener("change", () => applyPattern(kind));
      document.querySelector(`[data-pattern-color="${kind}"]`).addEventListener("change", () => applyPattern(kind));
      ["ox", "oy", "sx", "sy", "angle", "gx", "gy"].forEach((key) => {
        document.querySelector(`[data-pat-${key}="${kind}"]`).addEventListener("change", () => applyPattern(kind));
      });
      ["pitch", "rot", "thick"].forEach((key) => {
        document.querySelector(`[data-hatch-${key}="${kind}"]`).addEventListener("change", () => applyPattern(kind));
      });
      document.querySelector(`[data-swatch-new="${kind}"]`).addEventListener("click", () => applySwatch(kind));
      document.querySelector(`[data-swatch-list="${kind}"]`).addEventListener("change", (e) => applySwatch(kind, e.target.value));
    });

    document.querySelectorAll('input[name="fs-fill-rule"]').forEach((r) => {
      r.addEventListener("change", async () => { if (r.checked) await C.setStyle({ "fill-rule": r.value }); });
    });

    async function applyWidth() {
      const unit = document.getElementById("stroke-width-unit").value;
      if (unit === "hairline") {
        await C.setStyle({ "stroke-width": "1", "vector-effect": "non-scaling-stroke", "-inkscape-stroke": "hairline" });
        return;
      }
      const px = C.toPx(document.getElementById("stroke-width").value, unit);
      await C.setStyle({ "stroke-width": String(px), "vector-effect": "", "-inkscape-stroke": "" });
    }
    document.getElementById("stroke-width").addEventListener("change", applyWidth);
    document.getElementById("stroke-width-unit").addEventListener("change", applyWidth);
    document.getElementById("stroke-dash-preset").addEventListener("change", async (e) => {
      document.getElementById("stroke-dash").value = e.target.value;
      await C.setStyle({ "stroke-dasharray": e.target.value || "none" });
    });
    document.getElementById("stroke-dash").addEventListener("change", async (e) => C.setStyle({ "stroke-dasharray": e.target.value || "none" }));
    document.getElementById("stroke-dash-offset").addEventListener("change", async (e) => C.setStyle({ "stroke-dashoffset": e.target.value }));
    document.getElementById("stroke-miter").addEventListener("change", async (e) => C.setStyle({ "stroke-miterlimit": e.target.value }));
    document.querySelectorAll("#stroke-caps button").forEach((b) => b.addEventListener("click", async () => C.setStyle({ "stroke-linecap": b.dataset.cap })));
    document.querySelectorAll("#stroke-joins button").forEach((b) => b.addEventListener("click", async () => C.setStyle({ "stroke-linejoin": b.dataset.join })));
    document.getElementById("paint-order").addEventListener("change", async (e) => C.setStyle({ "paint-order": e.target.value }));
    ["marker-start", "marker-mid", "marker-end"].forEach((id) => {
      document.getElementById(id).addEventListener("change", async (e) => {
        await ensureMarkers();
        const v = e.target.value ? "url(#" + e.target.value + ")" : "none";
        await C.setStyle({ [id]: v });
      });
    });
    document.getElementById("fs-interp").addEventListener("change", async (e) => C.setStyle({ "color-interpolation": e.target.value }));
    document.getElementById("fs-format").addEventListener("change", (e) => {
      const map = { RGB: "rgb", HSL: "hsl", CMYK: "cmyk", HSV: "hsv", CMS: "cms" };
      const plate = map[e.target.value] || "rgb";
      ["fill", "stroke"].forEach((kind) => {
        state[kind + "Plate"] = plate;
        const btn = document.querySelector(`[data-plate-row="${kind}"] [data-plate="${plate}"]`);
        if (btn) btn.click();
      });
    });
    document.getElementById("recolor-apply").addEventListener("click", recolor);
    document.getElementById("recolor-replace").addEventListener("click", replaceColor);
    ["recolor-h", "recolor-s", "recolor-l"].forEach((id) => {
      document.getElementById(id).addEventListener("change", () => {
        if (document.getElementById("recolor-live").checked) recolor();
      });
    });
    document.getElementById("fs-blur").addEventListener("change", applyBlurOpacity);
    document.getElementById("opacity").addEventListener("change", applyBlurOpacity);
    document.getElementById("fs-blend").addEventListener("change", applyBlurOpacity);

    document.getElementById("fill-color").addEventListener("input", async (e) => {
      setPicker("fill", e.target.value, pickerColor("fill").alpha);
      showMode("fill", "solid");
      await applyFlat("fill");
    });
    document.getElementById("stroke-color").addEventListener("input", async (e) => {
      setPicker("stroke", e.target.value, pickerColor("stroke").alpha);
      showMode("stroke", "solid");
      await applyFlat("stroke");
    });
    document.getElementById("fill-none").addEventListener("change", async (e) => { if (e.target.checked) { showMode("fill", "none"); await applyNone("fill"); } });
    document.getElementById("fill-none").addEventListener("click", async () => { showMode("fill", "none"); await applyNone("fill"); });
    document.getElementById("fill-flat").addEventListener("change", async (e) => { if (e.target.checked) { showMode("fill", "solid"); await applyFlat("fill"); } });
    document.getElementById("stroke-none").addEventListener("change", async (e) => {
      if (e.target.checked) { showMode("stroke", "none"); await applyNone("stroke"); }
      else { showMode("stroke", "solid"); await applyFlat("stroke"); }
    });

    window.addEventListener("ink-sync", updateFromSelection);
    updateFromSelection();
  });
})();
