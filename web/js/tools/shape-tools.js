/* SPDX-License-Identifier: GPL-3.0-or-later
 * Rectangle, ellipse, star, spiral, and 3D box tools matching desktop Inkscape.
 */
(function (global) {
  const G = global.InkShapeGeom;
  const SHAPE_TOOLS = { rect: 1, arc: 1, star: 1, spiral: 1, box3d: 1 };
  const STYLE = 'fill:#4f8cc9;stroke:#1b1b1b;stroke-width:1.5';
  const FACE_FILL = {
    3: "#7eadd6", 11: "#3d6f9e", 5: "#9ec4e4", 13: "#4f8cc9", 6: "#6a9bc4", 14: "#2f5f8a",
  };

  const state = {
    tool: "select",
    prefs: {
      rect: { rx: 0, ry: 0 },
      arc: { start: 0, end: 0, arcType: "slice" },
      star: { sides: 5, flatsided: false, proportion: 0.5, rounded: 0, randomized: 0 },
      spiral: { revo: 3, exp: 1, t0: 0 },
      box3d: { vxParallel: false, vyParallel: true, vzParallel: false },
    },
    draft: null,
    handle: null,
  };

  function $(id) { return document.getElementById(id); }

  function editor() { return global.InkEditor; }

  function docSize() {
    const st = global.InkEngine.state() || {};
    return { w: st.width || 800, h: st.height || 600 };
  }

  function selected() {
    const ed = editor();
    return ed ? ed.selectedObjects() : [];
  }

  function selectedShape() {
    const objs = selected();
    if (objs.length !== 1) return null;
    const o = objs[0];
    if (o.type === "rect" || o.type === "ellipse" || o.type === "star" || o.type === "polygon" ||
        o.type === "arc" || o.type === "spiral" || o.type === "box3d") return o;
    if (o.type === "group" && (o.children || []).some((c) => (c.d || "").length)) return o;
    return o;
  }

  function ensureToolbar() {
    let bar = $("shape-toolbar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "shape-toolbar";
    bar.className = "shape-toolbar";
    bar.hidden = true;
    const host = $("tool-controls");
    if (host) host.appendChild(bar);
    return bar;
  }

  function field(label, id, value, step) {
    return `<label class="tool-opt">${label} <input type="number" id="${id}" value="${value}" step="${step || "any"}"></label>`;
  }

  function renderToolbar(tool) {
    const bar = ensureToolbar();
    const oldSides = $("shape-sides-wrap");
    const oldFlat = $("star-flat-wrap");
    const oldSpiral = $("spiral-wrap");
    if (oldSides) oldSides.hidden = true;
    if (oldFlat) oldFlat.hidden = true;
    if (oldSpiral) oldSpiral.hidden = true;
    if (!SHAPE_TOOLS[tool]) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    bar.hidden = false;
    const sel = selectedShape();
    if (tool === "rect") {
      const rx = sel && sel.type === "rect" ? sel.rx || 0 : state.prefs.rect.rx;
      const ry = sel && sel.type === "rect" ? sel.ry || 0 : state.prefs.rect.ry;
      bar.innerHTML = field("W", "shape-rect-w", sel && sel.w || 0) +
        field("H", "shape-rect-h", sel && sel.h || 0) +
        field("Rx", "shape-rect-rx", rx) + field("Ry", "shape-rect-ry", ry) +
        `<button type="button" id="shape-rect-sharp">Make corners sharp</button>`;
    } else if (tool === "arc") {
      bar.innerHTML = field("Rx", "shape-arc-rx", sel && sel.rx || 0) +
        field("Ry", "shape-arc-ry", sel && sel.ry || 0) +
        field("Start", "shape-arc-start", state.prefs.arc.start, "1") +
        field("End", "shape-arc-end", state.prefs.arc.end, "1") +
        `<button type="button" data-arc="slice">Slice</button>` +
        `<button type="button" data-arc="arc">Arc</button>` +
        `<button type="button" data-arc="chord">Chord</button>` +
        `<button type="button" id="shape-arc-whole">Make whole</button>`;
    } else if (tool === "star") {
      const p = state.prefs.star;
      bar.innerHTML = `<button type="button" id="shape-star-poly">Polygon</button>` +
        `<button type="button" id="shape-star-star">Star</button>` +
        field("Corners", "shape-star-sides", p.sides, "1") +
        field("Spoke ratio", "shape-star-spoke", p.proportion, "0.01") +
        field("Rounded", "shape-star-rounded", p.rounded, "0.01") +
        field("Randomized", "shape-star-rand", p.randomized, "0.01") +
        `<button type="button" id="shape-star-upright">Turn upright</button>`;
    } else if (tool === "spiral") {
      const p = state.prefs.spiral;
      bar.innerHTML = field("Turns", "shape-spiral-revo", p.revo, "0.1") +
        field("Divergence", "shape-spiral-exp", p.exp, "0.1") +
        field("Inner radius", "shape-spiral-t0", p.t0, "0.01") +
        `<button type="button" id="shape-spiral-reset">Defaults</button>`;
    } else if (tool === "box3d") {
      bar.innerHTML = `<span class="tool-opt">Drag the XY face. Hold Shift to change the depth.</span>` +
        field("Angle X", "shape-box-ax", 150, "1") +
        field("Angle Y", "shape-box-ay", 90, "1") +
        field("Angle Z", "shape-box-az", 30, "1");
    }
    bindToolbar(tool);
  }

  function num(id, fallback) {
    const el = $(id);
    const v = el ? Number(el.value) : fallback;
    return Number.isFinite(v) ? v : fallback;
  }

  function bindToolbar(tool) {
    const apply = async () => {
      const sel = selectedShape();
      if (!sel) {
        readPrefs(tool);
        return;
      }
      if (tool === "rect" && sel.type === "rect") {
        await global.InkEngine.call("select", sel.id, 0);
        await global.InkEngine.run("setRect", "", "", sel.x, sel.y, num("shape-rect-w", sel.w), num("shape-rect-h", sel.h));
        await global.InkEngine.run("setRectRadius", "", "", num("shape-rect-rx", 0), num("shape-rect-ry", 0));
      } else if (tool === "star" && (sel.type === "star" || sel.type === "polygon")) {
        readPrefs("star");
        await global.InkEngine.call("select", sel.id, 0);
        await global.InkEngine.run("setStar", state.prefs.star.flatsided ? "polygon" : "star",
          state.prefs.star.rounded + "," + state.prefs.star.randomized + "," + (sel.arg2 || 0),
          state.prefs.star.sides, sel.r1, sel.r1 * state.prefs.star.proportion, sel.arg || 0);
      } else if (tool === "spiral" && sel.type === "spiral") {
        readPrefs("spiral");
        await rewriteSelected(sel);
      } else if (tool === "arc") {
        readPrefs("arc");
        await rewriteSelected(sel);
      }
      if (editor()) await editor().syncFromEngine();
    };
    ensureToolbar().querySelectorAll("input").forEach((el) => el.addEventListener("change", apply));
    const sharp = $("shape-rect-sharp");
    if (sharp) sharp.onclick = async () => {
      state.prefs.rect.rx = state.prefs.rect.ry = 0;
      const sel = selectedShape();
      if (sel && sel.type === "rect") {
        await global.InkEngine.call("select", sel.id, 0);
        await global.InkEngine.run("setRectRadius", "", "", 0, 0);
        if (editor()) await editor().syncFromEngine();
      }
      renderToolbar("rect");
    };
    const whole = $("shape-arc-whole");
    if (whole) whole.onclick = async () => {
      state.prefs.arc.start = 0;
      state.prefs.arc.end = 0;
      await apply();
      renderToolbar("arc");
    };
    ensureToolbar().querySelectorAll("[data-arc]").forEach((btn) => {
      btn.onclick = async () => {
        state.prefs.arc.arcType = btn.dataset.arc;
        await apply();
      };
    });
    const poly = $("shape-star-poly");
    const starBtn = $("shape-star-star");
    if (poly) poly.onclick = () => { state.prefs.star.flatsided = true; apply(); };
    if (starBtn) starBtn.onclick = () => { state.prefs.star.flatsided = false; apply(); };
    const upright = $("shape-star-upright");
    if (upright) upright.onclick = async () => {
      const sel = selectedShape();
      if (!sel) return;
      const sides = sel.sides || 5;
      const odd = sides & 1;
      const arg1 = odd ? -Math.PI / 2 : -Math.PI / 2 - Math.PI / sides;
      await global.InkEngine.call("select", sel.id, 0);
      await global.InkEngine.run("setStar", sel.type === "polygon" ? "polygon" : "star",
        (sel.rounded || 0) + "," + (sel.randomized || 0) + "," + (arg1 + Math.PI / sides),
        sides, sel.r1, sel.r2, arg1);
      if (editor()) await editor().syncFromEngine();
    };
    const reset = $("shape-spiral-reset");
    if (reset) reset.onclick = () => {
      state.prefs.spiral = { revo: 3, exp: 1, t0: 0 };
      renderToolbar("spiral");
      apply();
    };
  }

  function readPrefs(tool) {
    if (tool === "rect") {
      state.prefs.rect.rx = num("shape-rect-rx", 0);
      state.prefs.rect.ry = num("shape-rect-ry", 0);
    } else if (tool === "arc") {
      state.prefs.arc.start = num("shape-arc-start", 0);
      state.prefs.arc.end = num("shape-arc-end", 0);
    } else if (tool === "star") {
      state.prefs.star.sides = Math.max(3, num("shape-star-sides", 5));
      state.prefs.star.proportion = num("shape-star-spoke", 0.5);
      state.prefs.star.rounded = num("shape-star-rounded", 0);
      state.prefs.star.randomized = num("shape-star-rand", 0);
    } else if (tool === "spiral") {
      state.prefs.spiral.revo = Math.max(0.05, num("shape-spiral-revo", 3));
      state.prefs.spiral.exp = num("shape-spiral-exp", 1);
      state.prefs.spiral.t0 = Math.min(0.999, Math.max(0, num("shape-spiral-t0", 0)));
    }
  }

  async function rewriteSelected(sel) {
    const size = docSize();
    if (sel.type === "spiral" || state.tool === "spiral") {
      const xml = await spiralXml(sel.cx, sel.cy, sel.r1, sel.arg || 0, state.prefs.spiral);
      await replaceSelected(sel.id, xml);
    } else if (sel.type === "ellipse" || sel.type === "arc") {
      const start = state.prefs.arc.start * Math.PI / 180;
      const end = state.prefs.arc.end * Math.PI / 180;
      const xml = arcXml(sel.cx, sel.cy, sel.rx, sel.ry, start, end, state.prefs.arc.arcType);
      await replaceSelected(sel.id, xml);
    }
    void size;
  }

  async function replaceSelected(id, xml) {
    await global.InkEngine.call("select", id, 0);
    await global.InkEngine.call("deleteSelection");
    await global.InkEngine.run("addRaw", xml);
  }

  function rectXml(box) {
    const rx = state.prefs.rect.rx;
    const ry = state.prefs.rect.ry || rx;
    return `<rect x="${G.fmt(box.x)}" y="${G.fmt(box.y)}" width="${G.fmt(box.w)}" height="${G.fmt(box.h)}"` +
      (rx ? ` rx="${G.fmt(rx)}"` : "") + (ry ? ` ry="${G.fmt(ry)}"` : "") + ` style="${STYLE}"/>`;
  }

  function arcXml(cx, cy, rx, ry, start, end, arcType) {
    const slice = G.isSlice(start, end);
    if (!slice) {
      if (Math.abs(rx - ry) < 1e-9) return `<circle cx="${G.fmt(cx)}" cy="${G.fmt(cy)}" r="${G.fmt(rx)}" style="${STYLE}"/>`;
      return `<ellipse cx="${G.fmt(cx)}" cy="${G.fmt(cy)}" rx="${G.fmt(rx)}" ry="${G.fmt(ry)}" style="${STYLE}"/>`;
    }
    const d = G.arcPath({ cx, cy, rx, ry, start, end, arcType });
    const open = arcType === "slice" ? "" : ` sodipodi:open="true"`;
    return `<path sodipodi:type="arc" sodipodi:cx="${G.fmt(cx)}" sodipodi:cy="${G.fmt(cy)}" sodipodi:rx="${G.fmt(rx)}" sodipodi:ry="${G.fmt(ry)}" sodipodi:start="${G.fmt(start)}" sodipodi:end="${G.fmt(end)}" sodipodi:arc-type="${arcType}"${open} d="${d}" style="${STYLE}"/>`;
  }

  function starXml(star) {
    const d = G.starPath(star);
    return `<path sodipodi:type="star" sodipodi:sides="${star.sides}" sodipodi:cx="${G.fmt(star.cx)}" sodipodi:cy="${G.fmt(star.cy)}" sodipodi:r1="${G.fmt(star.r1)}" sodipodi:r2="${G.fmt(star.r2)}" sodipodi:arg1="${G.fmt(star.arg1)}" sodipodi:arg2="${G.fmt(star.arg2)}" inkscape:flatsided="${star.flatsided ? "true" : "false"}" inkscape:rounded="${G.fmt(star.rounded)}" inkscape:randomized="${G.fmt(star.randomized)}" d="${d}" style="${STYLE}"/>`;
  }

  async function spiralXml(cx, cy, rad, arg, prefs) {
    let d = G.spiralPreview({ cx, cy, rad, revo: prefs.revo, exp: prefs.exp, arg, t0: prefs.t0 });
    try {
      const fitted = await global.InkEngine.query("spiralPath", [cx, cy, rad, prefs.revo, prefs.exp, arg, prefs.t0].join(","));
      if (fitted) d = fitted;
    } catch (err) { /* preview path until the engine query exists */ }
    return `<path sodipodi:type="spiral" sodipodi:cx="${G.fmt(cx)}" sodipodi:cy="${G.fmt(cy)}" sodipodi:radius="${G.fmt(rad)}" sodipodi:revolution="${G.fmt(prefs.revo)}" sodipodi:expansion="${G.fmt(prefs.exp)}" sodipodi:argument="${G.fmt(arg)}" sodipodi:t0="${G.fmt(prefs.t0)}" d="${d}" style="fill:none;stroke:#1b1b1b;stroke-width:1.5"/>`;
  }

  async function ensurePerspective() {
    const size = docSize();
    const defs = await global.InkEngine.query("defs");
    if (defs && defs.indexOf("inkscape:perspective") >= 0) return defs;
    const p = G.defaultPerspective(size.w, size.h);
    const xml = `<defs id="defs1"><inkscape:perspective id="perspective1" sodipodi:type="inkscape:persp3d" inkscape:vp_x="${G.coordString(p.vpx)}" inkscape:vp_y="${G.coordString(p.vpy)}" inkscape:vp_z="${G.coordString(p.vpz)}" inkscape:persp3d-origin="${G.coordString(p.origin)}"/></defs>`;
    await global.InkEngine.run("setDefs", xml);
    return xml;
  }

  function currentPersp() {
    const size = docSize();
    return G.defaultPerspective(size.w, size.h);
  }

  function boxXml(corner0, corner7) {
    const size = docSize();
    const persp = currentPersp();
    const faces = G.boxFaces({ corner0, corner7 }, persp, size.h);
    const sides = faces.map((f) =>
      `<path sodipodi:type="inkscape:box3dside" inkscape:box3dsidetype="${f.type}" d="${f.d}" style="fill:${FACE_FILL[f.type]};stroke:#1b1b1b;stroke-width:1"/>`
    ).join("");
    return `<g sodipodi:type="inkscape:box3d" inkscape:perspectiveID="#perspective1" inkscape:corner0="${G.coordString(corner0)}" inkscape:corner7="${G.coordString(corner7)}">${sides}</g>`;
  }

  function snapAngle(arg) {
    const snaps = 12;
    const step = Math.PI / snaps;
    return Math.round(arg / step) * step;
  }

  async function finishDraft(pt, mods) {
    const draft = state.draft;
    if (!draft) return;
    const tool = draft.tool;
    if (tool === "rect") {
      const box = G.rectBox(draft.start, pt, mods);
      if (box.w < 0.5 || box.h < 0.5) return;
      await global.InkEngine.run("addRaw", rectXml(box));
    } else if (tool === "arc") {
      const box = G.ellipseBox(draft.start, pt, mods);
      if (box.w < 0.5 || box.h < 0.5) return;
      const start = state.prefs.arc.start * Math.PI / 180;
      const end = state.prefs.arc.end * Math.PI / 180;
      await global.InkEngine.run("addRaw", arcXml(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2, start, end, state.prefs.arc.arcType));
    } else if (tool === "star") {
      let arg = Math.atan2(pt.y - draft.start.y, pt.x - draft.start.x);
      if (mods.ctrl) arg = snapAngle(arg);
      const r = Math.hypot(pt.x - draft.start.x, pt.y - draft.start.y);
      if (r < 0.5) return;
      const star = G.makeStar({
        cx: draft.start.x, cy: draft.start.y, r1: r, r2: r * state.prefs.star.proportion,
        sides: state.prefs.star.sides, flatsided: state.prefs.star.flatsided,
        arg1: arg, rounded: state.prefs.star.rounded, randomized: state.prefs.star.randomized,
      });
      await global.InkEngine.run("addRaw", starXml(star));
    } else if (tool === "spiral") {
      let arg = Math.atan2(pt.y - draft.start.y, pt.x - draft.start.x) - 2 * Math.PI * state.prefs.spiral.revo;
      if (mods.ctrl) arg = snapAngle(arg);
      const r = Math.hypot(pt.x - draft.start.x, pt.y - draft.start.y);
      if (r < 0.5) return;
      await global.InkEngine.run("addRaw", await spiralXml(draft.start.x, draft.start.y, r, arg, state.prefs.spiral));
    } else if (tool === "box3d") {
      await ensurePerspective();
      const size = docSize();
      const persp = currentPersp();
      const cols = G.perspMatrix(persp);
      const c0 = G.preimage(cols, draft.start, 0, 2, size.h);
      let c7;
      if (mods.shift) {
        c7 = G.preimage(cols, pt, c0[0], 0, size.h);
      } else {
        const b = G.preimage(cols, pt, 0, 2, size.h);
        c7 = [b[0], b[1], 0.25, 1];
      }
      await global.InkEngine.run("addRaw", boxXml(c0, c7));
    }
    if (editor()) await editor().syncFromEngine();
  }

  function previewPath(draft, pt, mods) {
    const tool = draft.tool;
    if (tool === "rect") {
      const box = G.rectBox(draft.start, pt, mods);
      return { tag: "rect", attrs: { x: box.x, y: box.y, width: box.w, height: box.h, rx: state.prefs.rect.rx, ry: state.prefs.rect.ry } };
    }
    if (tool === "arc") {
      const box = G.ellipseBox(draft.start, pt, mods);
      return { tag: "path", attrs: { d: G.arcPath({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, rx: box.w / 2, ry: box.h / 2, start: 0, end: Math.PI * 2 }) } };
    }
    if (tool === "star") {
      let arg = Math.atan2(pt.y - draft.start.y, pt.x - draft.start.x);
      if (mods.ctrl) arg = snapAngle(arg);
      const r = Math.hypot(pt.x - draft.start.x, pt.y - draft.start.y);
      const star = G.makeStar({
        cx: draft.start.x, cy: draft.start.y, r1: r, r2: r * state.prefs.star.proportion,
        sides: state.prefs.star.sides, flatsided: state.prefs.star.flatsided, arg1: arg,
        rounded: state.prefs.star.rounded, randomized: state.prefs.star.randomized,
      });
      return { tag: "path", attrs: { d: G.starPath(star) } };
    }
    if (tool === "spiral") {
      let arg = Math.atan2(pt.y - draft.start.y, pt.x - draft.start.x) - 2 * Math.PI * state.prefs.spiral.revo;
      if (mods.ctrl) arg = snapAngle(arg);
      const r = Math.hypot(pt.x - draft.start.x, pt.y - draft.start.y);
      return { tag: "path", attrs: { d: G.spiralPreview({ cx: draft.start.x, cy: draft.start.y, rad: r, revo: state.prefs.spiral.revo, exp: state.prefs.spiral.exp, arg, t0: state.prefs.spiral.t0 }) } };
    }
    if (tool === "box3d") {
      const size = docSize();
      const persp = currentPersp();
      const cols = G.perspMatrix(persp);
      const c0 = G.preimage(cols, draft.start, 0, 2, size.h);
      const b = G.preimage(cols, pt, 0, 2, size.h);
      const c7 = mods.shift ? G.preimage(cols, pt, c0[0], 0, size.h) : [b[0], b[1], 0.25, 1];
      const faces = G.boxFaces({ corner0: c0, corner7: c7 }, persp, size.h);
      return { tag: "g", faces };
    }
    return null;
  }

  function drawHandle(overlay, svgEl, x, y, name, scale) {
    overlay.appendChild(svgEl("rect", {
      class: "handle", "data-shape-handle": name,
      x: x - 4 / scale, y: y - 4 / scale, width: 8 / scale, height: 8 / scale,
      fill: "#fff", stroke: "#c45c26", "stroke-width": 1 / scale,
    }));
  }

  const api = {
    owns(tool) { return !!SHAPE_TOOLS[tool]; },
    setTool(tool) {
      state.tool = tool;
      renderToolbar(tool);
    },
    refreshToolbar() { renderToolbar(state.tool); },
    pointerDown(p, mods, hit) {
      if (!SHAPE_TOOLS[state.tool]) return false;
      if (hit && hit.shapeHandle) {
        state.handle = { name: hit.shapeHandle, start: p };
        return true;
      }
      state.draft = { tool: state.tool, start: p, current: p, mods };
      return true;
    },
    pointerMove(p, mods) {
      if (state.handle) {
        state.handle.current = p;
        return true;
      }
      if (!state.draft) return false;
      state.draft.current = p;
      state.draft.mods = mods;
      return true;
    },
    async pointerUp(p, mods) {
      if (state.handle) {
        await applyHandle(p);
        state.handle = null;
        return true;
      }
      if (!state.draft) return false;
      await finishDraft(p, mods);
      state.draft = null;
      renderToolbar(state.tool);
      return true;
    },
    drawOverlay(overlay, svgEl, view) {
      if (state.draft) {
        const prev = previewPath(state.draft, state.draft.current, state.draft.mods || {});
        if (prev && prev.faces) {
          prev.faces.forEach((f) => overlay.appendChild(svgEl("path", { d: f.d, fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" })));
        } else if (prev) {
          overlay.appendChild(svgEl(prev.tag, Object.assign({ fill: "rgba(79,140,201,0.25)", stroke: "#2b6cb0" }, prev.attrs)));
        }
      }
      if (!SHAPE_TOOLS[state.tool]) return;
      const sel = selectedShape();
      if (!sel) return;
      const scale = view.scale;
      if (sel.type === "rect") {
        drawHandle(overlay, svgEl, sel.x + sel.w, sel.y, "rect-size", scale);
        drawHandle(overlay, svgEl, sel.x + sel.w - (sel.rx || 0), sel.y, "rect-rx", scale);
        drawHandle(overlay, svgEl, sel.x + sel.w, sel.y + (sel.ry || 0), "rect-ry", scale);
      } else if (sel.type === "ellipse" || sel.type === "arc") {
        drawHandle(overlay, svgEl, sel.cx + sel.rx, sel.cy, "arc-rx", scale);
        drawHandle(overlay, svgEl, sel.cx, sel.cy - sel.ry, "arc-ry", scale);
        drawHandle(overlay, svgEl, sel.cx + sel.rx, sel.cy, "arc-start", scale);
      } else if (sel.type === "star" || sel.type === "polygon") {
        const star = G.makeStar({
          cx: sel.cx, cy: sel.cy, r1: sel.r1, r2: sel.r2, sides: sel.sides,
          flatsided: sel.type === "polygon", arg1: sel.arg, arg2: sel.arg2,
          rounded: sel.rounded, randomized: sel.randomized,
        });
        const tip = G.starXY(star, 1, 0, false);
        drawHandle(overlay, svgEl, tip.x, tip.y, "star-r1", scale);
        if (sel.type === "star") {
          const inner = G.starXY(star, 2, 0, false);
          drawHandle(overlay, svgEl, inner.x, inner.y, "star-r2", scale);
        }
      } else if (sel.type === "spiral") {
        const outer = G.spiralXY({ cx: sel.cx, cy: sel.cy, rad: sel.r1, revo: 3, exp: 1, arg: sel.arg || 0, t0: 0 }, 1);
        const inner = G.spiralXY({ cx: sel.cx, cy: sel.cy, rad: sel.r1, revo: 3, exp: 1, arg: sel.arg || 0, t0: 0 }, 0);
        drawHandle(overlay, svgEl, outer.x, outer.y, "spiral-outer", scale);
        drawHandle(overlay, svgEl, inner.x, inner.y, "spiral-inner", scale);
      } else if (sel.type === "box3d") {
        const seen = {};
        (sel.children || []).forEach((child) => {
          const nums = String(child.d || "").match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
          for (let i = 0; i + 1 < nums.length; i += 2) {
            const x = Number(nums[i]);
            const y = Number(nums[i + 1]);
            const key = x.toFixed(2) + "," + y.toFixed(2);
            if (seen[key]) continue;
            seen[key] = true;
            drawHandle(overlay, svgEl, x, y, "box", scale);
          }
        });
      }
    },
    drafting() { return !!(state.draft || state.handle); },
  };

  async function applyHandle(p) {
    const sel = selectedShape();
    if (!sel || !state.handle) return;
    const name = state.handle.name;
    await global.InkEngine.call("select", sel.id, 0);
    if (name === "rect-size") {
      await global.InkEngine.run("setRect", "", "", sel.x, sel.y, Math.max(0.5, p.x - sel.x), Math.max(0.5, p.y - sel.y));
    } else if (name === "rect-rx") {
      await global.InkEngine.run("setRectRadius", "", "", Math.max(0, sel.x + sel.w - p.x), sel.ry || 0);
    } else if (name === "rect-ry") {
      await global.InkEngine.run("setRectRadius", "", "", sel.rx || 0, Math.max(0, p.y - sel.y));
    } else if (name === "arc-rx") {
      await global.InkEngine.run("setEllipse", "", "", sel.cx, sel.cy, Math.abs(p.x - sel.cx), sel.ry);
    } else if (name === "arc-ry") {
      await global.InkEngine.run("setEllipse", "", "", sel.cx, sel.cy, sel.rx, Math.abs(p.y - sel.cy));
    } else if (name === "star-r1" || name === "star-r2") {
      const r = Math.hypot(p.x - sel.cx, p.y - sel.cy);
      const arg = Math.atan2(p.y - sel.cy, p.x - sel.cx);
      if (name === "star-r1") {
        await global.InkEngine.run("setStar", sel.type === "polygon" ? "polygon" : "star",
          (sel.rounded || 0) + "," + (sel.randomized || 0) + "," + (sel.arg2 || 0),
          sel.sides, r, sel.r2, arg);
      } else {
        await global.InkEngine.run("setStar", "star",
          (sel.rounded || 0) + "," + (sel.randomized || 0) + "," + arg,
          sel.sides, sel.r1, r, sel.arg || 0);
      }
    } else if (name === "spiral-outer") {
      const rad = Math.hypot(p.x - sel.cx, p.y - sel.cy);
      const arg = Math.atan2(p.y - sel.cy, p.x - sel.cx) - 2 * Math.PI * state.prefs.spiral.revo;
      await replaceSelected(sel.id, await spiralXml(sel.cx, sel.cy, rad, arg, state.prefs.spiral));
    }
    if (editor()) await editor().syncFromEngine();
  }

  global.InkShapeTools = api;
})(window);
