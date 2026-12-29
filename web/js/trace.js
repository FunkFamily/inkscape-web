/* Trace Bitmap in the browser with Inkscape's Potrace filters and libpotrace. */
(function () {
  const imageCache = new Map();
  let potraceMod = null;
  let potraceLoading = null;

  function parseAttrs(raw) {
    const attrs = {};
    const re = /([:\w-]+)\s*=\s*"([^"]*)"/g;
    let m;
    while ((m = re.exec(raw || ""))) attrs[m[1]] = m[2];
    return attrs;
  }

  function imageInfo(obj) {
    if (!obj || obj.type !== "raw" || !obj.raw || obj.raw.indexOf("<image") === -1) return null;
    const a = parseAttrs(obj.raw);
    const href = a.href || a["xlink:href"] || "";
    if (!href) return null;
    return {
      id: obj.id,
      href,
      x: Number(a.x || 0),
      y: Number(a.y || 0),
      w: Number(a.width || 0),
      h: Number(a.height || 0),
    };
  }

  function loadImage(href) {
    if (imageCache.has(href)) return imageCache.get(href);
    const pending = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not read that picture"));
      img.src = href;
    });
    imageCache.set(href, pending);
    return pending;
  }

  function patchSceneAndRenderer() {
    if (!window.SceneGraph || SceneGraph.prototype._inkTracePatched) return;
    const origIndex = SceneGraph.prototype.indexObject;
    SceneGraph.prototype.indexObject = function (obj, parentM, visible, z) {
      const info = imageInfo(obj);
      if (!info) return origIndex.call(this, obj, parentM, visible, z);
      const local = SceneMath.parseMatrix(obj.transform);
      const world = SceneMath.multiply(parentM, local);
      obj._world = world;
      obj._z = z.n;
      z.n += 1;
      this.byId.set(obj.id, obj);
      if (!(visible && obj.visible !== false)) return;
      const box = {
        x0: info.x, y0: info.y, x1: info.x + Math.max(info.w, 1), y1: info.y + Math.max(info.h, 1),
      };
      const pts = [
        SceneMath.apply(world, box.x0, box.y0),
        SceneMath.apply(world, box.x1, box.y0),
        SceneMath.apply(world, box.x0, box.y1),
        SceneMath.apply(world, box.x1, box.y1),
      ];
      const item = {
        id: obj.id,
        obj,
        box: {
          x0: Math.min(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
          y0: Math.min(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
          x1: Math.max(pts[0].x, pts[1].x, pts[2].x, pts[3].x),
          y1: Math.max(pts[0].y, pts[1].y, pts[2].y, pts[3].y),
        },
        z: obj._z,
      };
      this.drawList.push(item);
      this.insertHash(item);
    };
    SceneGraph.prototype._inkTracePatched = true;

    if (window.TileRenderer && !TileRenderer.prototype._inkTracePatched) {
      const origDraw = TileRenderer.prototype.drawObject;
      TileRenderer.prototype.drawObject = function (ctx, item, lod) {
        const info = imageInfo(item.obj);
        if (!info) return origDraw.call(this, ctx, item, lod);
        const m = item.obj._world || [1, 0, 0, 1, 0, 0];
        ctx.save();
        ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
        ctx.globalAlpha = item.obj.opacity == null ? 1 : item.obj.opacity;
        const cached = imageCache.get(info.href);
        if (cached && cached.img) {
          ctx.drawImage(cached.img, info.x, info.y, info.w || cached.img.width, info.h || cached.img.height);
        } else {
          loadImage(info.href).then((img) => {
            imageCache.set(info.href, Object.assign(Promise.resolve(img), { img }));
            if (window.InkEditor) window.InkEditor.paint();
          }).catch(() => {});
          ctx.fillStyle = "#ddd";
          ctx.fillRect(info.x, info.y, info.w || 40, info.h || 40);
        }
        ctx.restore();
      };
      TileRenderer.prototype._inkTracePatched = true;
    }
  }

  async function loadPotrace() {
    if (potraceMod) return potraceMod;
    if (potraceLoading) return potraceLoading;
    potraceLoading = (async () => {
      if (!window.InkPotrace) {
        await new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "engine/potrace.js";
          s.onload = resolve;
          s.onerror = () => reject(new Error("Could not load the tracer"));
          document.head.appendChild(s);
        });
      }
      potraceMod = await InkPotrace({ locateFile: (p) => "engine/" + p });
      return potraceMod;
    })();
    return potraceLoading;
  }

  function transformPath(d, info, pixelW, pixelH) {
    const sx = (info.w || pixelW) / pixelW;
    const sy = (info.h || pixelH) / pixelH;
    const tokens = String(d || "").match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    let i = 0;
    let cx = 0;
    let cy = 0;
    let startX = 0;
    let startY = 0;
    const out = [];
    const mapX = (x) => (info.x + x * sx).toFixed(4);
    const mapY = (y) => (info.y + y * sy).toFixed(4);
    const num = () => Number(tokens[i++]);
    while (i < tokens.length) {
      const cmd = tokens[i++];
      if (!/[A-Za-z]/.test(cmd)) break;
      const rel = cmd === cmd.toLowerCase();
      const up = cmd.toUpperCase();
      if (up === "Z") {
        out.push("Z");
        cx = startX;
        cy = startY;
        continue;
      }
      if (up === "H") {
        const x = rel ? cx + num() : num();
        cx = x;
        out.push("L", mapX(cx), mapY(cy));
        continue;
      }
      if (up === "V") {
        const y = rel ? cy + num() : num();
        cy = y;
        out.push("L", mapX(cx), mapY(cy));
        continue;
      }
      const take = up === "C" ? 6 : up === "S" || up === "Q" ? 4 : up === "A" ? 7 : 2;
      const vals = [];
      for (let n = 0; n < take; n++) vals.push(num());
      if (up === "M" || up === "L" || up === "T") {
        const x = rel ? cx + vals[0] : vals[0];
        const y = rel ? cy + vals[1] : vals[1];
        cx = x;
        cy = y;
        if (up === "M") {
          startX = cx;
          startY = cy;
        }
        out.push(up === "M" ? "M" : "L", mapX(cx), mapY(cy));
      } else if (up === "C") {
        const pts = [];
        for (let n = 0; n < 6; n += 2) {
          pts.push(rel ? cx + vals[n] : vals[n], rel ? cy + vals[n + 1] : vals[n + 1]);
        }
        cx = pts[4];
        cy = pts[5];
        out.push("C", mapX(pts[0]), mapY(pts[1]), mapX(pts[2]), mapY(pts[3]), mapX(pts[4]), mapY(pts[5]));
      } else {
        // Pixel-art and Autotrace emit M/L/C/H/V/Z. Keep any other command from dropping the path.
        out.push(up);
      }
    }
    return out.join(" ");
  }

  function selectedImage(ed) {
    const objs = ed.selectedObjects();
    for (const obj of objs) {
      const info = imageInfo(obj);
      if (info) return { obj, info };
    }
    const all = [];
    const walk = (nodes) => {
      (nodes || []).forEach((n) => {
        if (n.type === "layer" || n.type === "group") walk(n.children);
        else if (imageInfo(n)) all.push(n);
      });
    };
    walk(ed.scene.layers);
    if (all.length === 1) return { obj: all[0], info: imageInfo(all[0]) };
    return null;
  }

  async function rgbaFromImage(info) {
    const img = await loadImage(info.href);
    imageCache.set(info.href, Object.assign(Promise.resolve(img), { img }));
    const c = document.createElement("canvas");
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { rgba: ctx.getImageData(0, 0, c.width, c.height), width: c.width, height: c.height };
  }

  function dialogOptions() {
    const page = document.querySelector(".trace-tab.active")?.dataset.page || "single";
    let kind = 0;
    if (page === "pixel") kind = document.getElementById("trace-voronoi").checked ? 9 : 10;
    else if (page === "multi") kind = Number(document.getElementById("trace-kind-multi").value) || 4;
    else kind = Number(document.getElementById("trace-kind").value) || 0;
    const sioxEl = page === "multi" ? document.getElementById("trace-siox-multi") : document.getElementById("trace-siox");
    return {
      page,
      kind,
      invert: document.getElementById("trace-invert").checked ? 1 : 0,
      colors: Number(document.getElementById("trace-colors").value) || 8,
      brightness: Number(document.getElementById("trace-brightness").value) || 0.45,
      canny: Number(document.getElementById("trace-canny").value) || 0.65,
      scans: Number(document.getElementById("trace-scans").value) || 8,
      stack: document.getElementById("trace-stack").checked ? 1 : 0,
      smooth: document.getElementById("trace-smoothscan").checked ? 1 : 0,
      removeBg: document.getElementById("trace-removebg").checked ? 1 : 0,
      speckles: document.getElementById("trace-speckles-on").checked ? (Number(document.getElementById("trace-speckles").value) || 2) : 0,
      corners: document.getElementById("trace-corners-on").checked ? (Number(document.getElementById("trace-corners").value) || 1) : 0,
      optimize: document.getElementById("trace-opt-on").checked ? 1 : 0,
      tolerance: Number(document.getElementById("trace-opt").value) || 0.2,
      siox: sioxEl && sioxEl.checked ? 1 : 0,
      atFilter: Number(document.getElementById("trace-at-filter").value) || 4,
      atError: Number(document.getElementById("trace-at-error").value) || 2,
      paCurves: Number(document.getElementById("trace-pa-curves").value) || 1,
      paIslands: Number(document.getElementById("trace-pa-islands").value) || 5,
      paSparse1: Number(document.getElementById("trace-pa-sparse1").value) || 4,
      paSparse2: Number(document.getElementById("trace-pa-sparse2").value) || 1,
      paOptimize: document.getElementById("trace-pa-optimize").checked ? 1 : 0,
    };
  }

  function sioxMask(ed, picked, width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    const sx = width / Math.max(picked.info.w, 1);
    const sy = height / Math.max(picked.info.h, 1);
    const selected = new Set((ed.state() && ed.state().selection) || []);
    const walk = (nodes) => {
      (nodes || []).forEach((obj) => {
        if (obj.type === "layer" || obj.type === "group") walk(obj.children);
        else if (selected.has(obj.id) && obj.id !== picked.obj.id && obj.d) {
          ctx.save();
          ctx.scale(sx, sy);
          ctx.translate(-picked.info.x, -picked.info.y);
          ctx.fillStyle = "#fff";
          ctx.fill(new Path2D(obj.d));
          ctx.restore();
        }
      });
    };
    walk(ed.scene.layers);
    return ctx.getImageData(0, 0, width, height);
  }

  async function runTrace(previewOnly) {
    const ed = window.InkEditor;
    const picked = selectedImage(ed);
    if (!picked) {
      ed.setStatus("Select a picture, or place one with Choose picture.");
      return null;
    }
    ed.setStatus("Tracing the picture…");
    const mod = await loadPotrace();
    const pix = await rgbaFromImage(picked.info);
    const opt = dialogOptions();
    const ptr = mod._malloc(pix.rgba.data.length);
    mod.HEAPU8.set(pix.rgba.data, ptr);
    if (opt.siox) {
      if (!mod._ink_siox_rgba) throw new Error("SIOX is not in this tracer build.");
      const mask = sioxMask(ed, picked, pix.width, pix.height);
      const maskPtr = mod._malloc(mask.data.length);
      mod.HEAPU8.set(mask.data, maskPtr);
      const ok = mod._ink_siox_rgba(ptr, pix.width, pix.height, maskPtr);
      mod._free(maskPtr);
      if (!ok) {
        mod._free(ptr);
        throw new Error("SIOX needs the picture and at least one shape above it.");
      }
    }
    let json;
    if (opt.kind === 6 || opt.kind === 7 || opt.kind === 8) {
      if (!mod._ink_trace_autotrace) {
        mod._free(ptr);
        throw new Error("Autotrace and centreline tracing are not in this browser build.");
      }
      const colors = opt.kind === 8 ? opt.scans + 1 : 2;
      json = mod.UTF8ToString(mod._ink_trace_autotrace(
        ptr, pix.width, pix.height, colors, opt.kind === 7 ? 1 : 0, opt.atFilter, opt.atError
      ));
    } else if (opt.kind === 9 || opt.kind === 10) {
      if (!mod._ink_trace_depixelize) {
        mod._free(ptr);
        throw new Error("Pixel-art tracing is not in this browser build.");
      }
      json = mod.UTF8ToString(mod._ink_trace_depixelize(
        ptr, pix.width, pix.height, opt.kind === 9 ? 1 : 0,
        opt.paCurves, opt.paIslands, opt.paSparse1, opt.paSparse2, opt.paOptimize
      ));
    } else {
      json = mod.UTF8ToString(mod._ink_trace_rgba(
        ptr, pix.width, pix.height,
        opt.kind, opt.invert, opt.colors,
        opt.brightness, 0, opt.canny,
        opt.scans, opt.stack, opt.smooth, opt.removeBg,
        opt.speckles, opt.corners, opt.optimize, opt.tolerance
      ));
    }
    mod._free(ptr);
    const result = JSON.parse(json);
    if (!result.ok) throw new Error(result.error || "Trace failed");
    const paths = (result.paths || []).map((p) => ({
      style: p.style,
      d: transformPath(p.d, picked.info, pix.width, pix.height),
    }));
    const preview = document.getElementById("trace-preview");
    if (preview) {
      const ctx = preview.getContext("2d");
      preview.width = 220;
      preview.height = 140;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, preview.width, preview.height);
      ctx.save();
      const scale = Math.min(preview.width / Math.max(picked.info.w, 1), preview.height / Math.max(picked.info.h, 1));
      ctx.translate(4, 4);
      ctx.scale(scale, scale);
      ctx.translate(-picked.info.x, -picked.info.y);
      paths.forEach((p) => {
        const fill = /fill:(#[0-9a-fA-F]{6})/.exec(p.style);
        const stroke = /stroke:(#[0-9a-fA-F]{6})/.exec(p.style);
        if (stroke) {
          ctx.strokeStyle = stroke[1];
          ctx.lineWidth = 1;
          ctx.stroke(new Path2D(p.d));
        } else {
          ctx.fillStyle = fill ? fill[1] : "#000";
          ctx.fill(new Path2D(p.d));
        }
      });
      ctx.restore();
    }
    if (previewOnly) {
      ed.setStatus("Trace preview updated.");
      return paths;
    }
    await InkEngine.call("beginUndo");
    const ids = [];
    for (const p of paths) {
      const id = await InkEngine.call("addPath", p.d);
      await InkEngine.call("select", id, 0);
      const fill = /fill:(#[0-9a-fA-F]{6})/.exec(p.style);
      const stroke = /stroke:(#[0-9a-fA-F]{6})/.exec(p.style);
      await InkEngine.call("setFill", stroke ? "none" : (fill ? fill[1] : "#000000"));
      await InkEngine.call("setStroke", stroke ? stroke[1] : "none");
      ids.push(id);
    }
    if (ids.length) await InkEngine.call("select", ids.join(","), 0);
    await InkEngine.call("endUndo");
    await ed.syncFromEngine();
    ed.setStatus("Trace finished. " + ids.length + " path(s) created.");
    return paths;
  }

  async function placePicture(file) {
    const ed = window.InkEditor;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const mime = file.type || "image/png";
    const href = "data:" + mime + ";base64," + btoa(binary);
    const img = await loadImage(href);
    imageCache.set(href, Object.assign(Promise.resolve(img), { img }));
    const maxW = Math.min(img.width, Math.max(80, ed.scene.width - 80));
    const scale = maxW / img.width;
    const w = img.width * scale;
    const h = img.height * scale;
    const id = "image" + Date.now();
    let svg = await InkEngine.saveSvg();
    const tag = `<image id="${id}" x="40" y="40" width="${w}" height="${h}" href="${href}"/>`;
    if (svg.includes("</g>")) svg = svg.replace(/<\/g>(?![\s\S]*<\/g>)/, tag + "</g>");
    else svg = svg.replace("</svg>", tag + "</svg>");
    const ok = await InkEngine.call("loadSvg", svg);
    if (!ok) throw new Error(InkEngine.lastError() || "Could not place the picture");
    await ed.syncFromEngine();
    await InkEngine.call("select", id, 0);
    await ed.syncFromEngine();
    ed.setStatus("Picture placed. Press OK to trace it.");
  }

  function fillDialog() {
    const body = document.querySelector('.dialog-body[data-dialog="trace"]');
    if (!body) return;
    body.innerHTML = `
      <p class="hint">Select a picture, then trace it into paths you can edit. The modes match Inkscape's Trace Bitmap dialog. Tracing runs in this browser.</p>
      <label>Picture <input type="file" id="trace-file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"></label>
      <div class="trace-tabs">
        <button type="button" class="trace-tab active" data-page="single">Single scan</button>
        <button type="button" class="trace-tab" data-page="multi">Multiple scans</button>
        <button type="button" class="trace-tab" data-page="pixel">Pixel art</button>
      </div>
      <div class="trace-page" data-page="single">
        <label>Detection mode
          <select id="trace-kind">
            <option value="0">Brightness cutoff</option>
            <option value="1">Edge detection</option>
            <option value="2">Color quantization</option>
            <option value="6">Autotrace</option>
            <option value="7">Centerline tracing (autotrace)</option>
          </select>
        </label>
        <label>Brightness threshold <input type="number" id="trace-brightness" min="0" max="1" step="0.01" value="0.45"></label>
        <label>Edge threshold <input type="number" id="trace-canny" min="0" max="1" step="0.01" value="0.65"></label>
        <label>Quantization colours <input type="number" id="trace-colors" min="2" max="64" value="8"></label>
        <label>Autotrace filter iterations <input type="number" id="trace-at-filter" min="1" max="20" value="4"></label>
        <label>Autotrace error threshold <input type="number" id="trace-at-error" min="1" max="10" step="0.1" value="2"></label>
        <label class="check"><input type="checkbox" id="trace-invert"> Invert image</label>
        <label class="check"><input type="checkbox" id="trace-siox"> SIOX foreground selection</label>
      </div>
      <div class="trace-page" data-page="multi" hidden>
        <label>Scan mode
          <select id="trace-kind-multi">
            <option value="3">Brightness steps</option>
            <option value="4" selected>Colors</option>
            <option value="5">Grays</option>
            <option value="8">Autotrace (slower)</option>
          </select>
        </label>
        <label>Scans <input type="number" id="trace-scans" min="2" max="256" value="8"></label>
        <label class="check"><input type="checkbox" id="trace-smoothscan" checked> Smooth</label>
        <label class="check"><input type="checkbox" id="trace-stack" checked> Stack scans</label>
        <label class="check"><input type="checkbox" id="trace-removebg"> Remove background</label>
        <label class="check"><input type="checkbox" id="trace-siox-multi"> SIOX foreground selection</label>
      </div>
      <div class="trace-page" data-page="pixel" hidden>
        <label class="check"><input type="radio" name="trace-pa" id="trace-voronoi" checked> Voronoi</label>
        <label class="check"><input type="radio" name="trace-pa" id="trace-bspline"> B-splines</label>
        <label>Curves <input type="number" id="trace-pa-curves" min="-10" max="10" step="0.2" value="1"></label>
        <label>Islands <input type="number" id="trace-pa-islands" min="-20" max="20" value="5"></label>
        <label>Window radius <input type="number" id="trace-pa-sparse1" min="2" max="8" value="4"></label>
        <label>Multiplier <input type="number" id="trace-pa-sparse2" min="-10" max="10" step="0.2" value="1"></label>
        <label class="check"><input type="checkbox" id="trace-pa-optimize"> Optimize</label>
        <p class="hint">Pixel art can make up to one path per pixel. Use it on small pixel drawings.</p>
      </div>
      <label class="check"><input type="checkbox" id="trace-speckles-on" checked> Speckles</label>
      <label>Speckle size <input type="number" id="trace-speckles" min="0" max="1000" value="2"></label>
      <label class="check"><input type="checkbox" id="trace-corners-on" checked> Smooth corners</label>
      <label>Corner threshold <input type="number" id="trace-corners" min="0" max="1.34" step="0.01" value="1"></label>
      <label class="check"><input type="checkbox" id="trace-opt-on" checked> Optimize</label>
      <label>Optimize tolerance <input type="number" id="trace-opt" min="0" max="5" step="0.05" value="0.2"></label>
      <canvas id="trace-preview" class="trace-preview" width="220" height="140"></canvas>
      <button type="button" id="trace-update">Update preview</button>
      <button type="button" id="trace-go">OK</button>
      <p class="hint">SIOX needs the picture and one or more shapes above it. Cover the part to keep, and leave some background outside the shapes.</p>
    `;
    body.querySelectorAll(".trace-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        body.querySelectorAll(".trace-tab").forEach((el) => el.classList.toggle("active", el === btn));
        body.querySelectorAll(".trace-page").forEach((el) => { el.hidden = el.dataset.page !== btn.dataset.page; });
      });
    });
    document.getElementById("trace-file").onchange = (evt) => {
      const file = evt.target.files && evt.target.files[0];
      if (file) placePicture(file).catch((err) => window.InkEditor.setStatus(err.message));
    };
    document.getElementById("trace-update").onclick = () => runTrace(true).catch((err) => window.InkEditor.setStatus(err.message));
    document.getElementById("trace-go").onclick = () => runTrace(false).catch((err) => window.InkEditor.setStatus(err.message));
  }

  function ready(fn) {
    if (window.InkEditor) fn();
    else window.addEventListener("ink-ready", fn, { once: true });
  }

  patchSceneAndRenderer();
  ready(() => {
    patchSceneAndRenderer();
    fillDialog();
    window.InkTrace = { runTrace, placePicture, imageInfo, loadPotrace };
  });
})();
