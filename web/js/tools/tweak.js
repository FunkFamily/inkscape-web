/* SPDX-License-Identifier: GPL-3.0-or-later
 * Tweak tool. Matches Inkscape src/ui/tools/tweak-tool.cpp modes:
 * move, in/out, jitter, scale, rotate, duplicate/delete, push, shrink/grow,
 * attract/repel, roughen, colour paint, colour jitter, blur.
 * Defaults: width 0.2, force 0.2. Radius is 500 * width / zoom.
 */
(function () {
  const T = window.InkTools;
  let last = null;
  let active = false;

  const MODES = [
    "move", "inout", "jitter", "scale", "rotate", "moreless",
    "push", "shrink", "attract", "roughen", "color", "colorjitter", "blur",
  ];

  function mode() {
    const sel = document.getElementById("tweak-mode-select");
    if (sel && sel.value) return sel.value;
    const el = document.querySelector('input[name="tweak-mode"]:checked');
    return (el && el.value) || "push";
  }
  function width() { return Math.max(0.01, T.num("tweak-width", 20) / 100); }
  function force() { return Math.max(0.01, Math.min(1, T.num("tweak-force", 20) / 100)); }
  function radius() { return 500 * width() / Math.max(T.api().view.scale, 0.1); }

  function parsePath(d) {
    const tokens = String(d || "").match(/[MmLlCcQqZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const pts = [];
    let i = 0;
    let cx = 0, cy = 0;
    while (i < tokens.length) {
      const t = tokens[i++];
      if (/[Mm]/.test(t)) {
        cx = Number(tokens[i++]); cy = Number(tokens[i++]);
        pts.push({ x: cx, y: cy, cmd: "M" });
      } else if (/[Ll]/.test(t)) {
        cx = Number(tokens[i++]); cy = Number(tokens[i++]);
        pts.push({ x: cx, y: cy, cmd: "L" });
      } else if (/[Cc]/.test(t)) {
        const x1 = Number(tokens[i++]), y1 = Number(tokens[i++]);
        const x2 = Number(tokens[i++]), y2 = Number(tokens[i++]);
        cx = Number(tokens[i++]); cy = Number(tokens[i++]);
        pts.push({ x: x1, y: y1, cmd: "C1" }, { x: x2, y: y2, cmd: "C2" }, { x: cx, y: cy, cmd: "C" });
      } else if (/[Zz]/.test(t)) {
        pts.push({ close: true });
      }
    }
    return pts;
  }

  function writePath(pts) {
    let d = "";
    pts.forEach((p) => {
      if (p.close) { d += " Z"; return; }
      d += (d ? " " : "") + (p.cmd === "M" ? "M " : p.cmd && p.cmd[0] === "C" ? "" : "L ") + p.x + " " + p.y;
      if (p.cmd === "C1" || p.cmd === "C2") d = d.replace(/ $/, " ");
    });
    d = d.replace(/C1 /g, "C ").replace(/C2 /g, "");
    return d.replace(/\s+/g, " ").trim();
  }

  function falloff(dist, r) {
    if (dist >= r) return 0;
    const t = 1 - dist / r;
    return t * t;
  }

  async function tweakObjects(p, delta, invert) {
    const h = T.api();
    const r = radius();
    const f = force();
    const m = mode();
    const ids = (h.state().selection || []).slice();
    const items = ids.length ? ids.map((id) => h.scene.find(id)).filter(Boolean)
      : h.scene.queryBox(p.x - r, p.y - r, p.x + r, p.y + r).map((it) => it.obj);

    for (const obj of items) {
      const cx = ((h.scene.drawList.find((d) => d.id === obj.id) || {}).box);
      if (!cx) continue;
      const ox = (cx.x0 + cx.x1) / 2;
      const oy = (cx.y0 + cx.y1) / 2;
      const dist = Math.hypot(ox - p.x, oy - p.y);
      const w = falloff(dist, r) * f;
      if (w <= 0 && m !== "push" && m !== "roughen" && m !== "shrink" && m !== "attract") continue;

      if (m === "move") {
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.call("translate", delta.x * w, delta.y * w);
      } else if (m === "inout") {
        await InkEngine.call("select", obj.id, 0);
        const dir = Math.hypot(ox - p.x, oy - p.y) || 1;
        await InkEngine.call("translate", ((ox - p.x) / dir) * f * 4, ((oy - p.y) / dir) * f * 4);
      } else if (m === "jitter") {
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.call("translate", (Math.random() - 0.5) * f * 8, (Math.random() - 0.5) * f * 8);
      } else if (m === "scale") {
        await InkEngine.call("select", obj.id, 0);
        const s = 1 + (delta.x + delta.y) * 0.002 * f;
        await InkEngine.call("scale", s, s, ox, oy);
      } else if (m === "rotate") {
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.call("rotate", (delta.x - delta.y) * 0.2 * f, ox, oy);
      } else if (m === "moreless") {
        if (Math.random() < f * 0.2) {
          await InkEngine.call("select", obj.id, 0);
          await InkEngine.run("duplicate");
        }
      } else if (m === "color") {
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.call("setFill", T.fillColor());
      } else if (m === "colorjitter") {
        await InkEngine.call("select", obj.id, 0);
        const c = T.parseHex(obj.fill) || { r: 80, g: 80, b: 80, a: 1 };
        c.r += (Math.random() - 0.5) * 40 * f;
        c.g += (Math.random() - 0.5) * 40 * f;
        c.b += (Math.random() - 0.5) * 40 * f;
        await InkEngine.call("setFill", T.toHex(c));
      } else if (m === "blur") {
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.run("setAttr", "filter", "url(#tweak-blur)");
      } else {
        await InkEngine.call("select", obj.id, 0);
        await InkEngine.call("convertToPath");
        const fresh = h.scene.find(obj.id) || obj;
        const pts = parsePath(fresh.d || obj.d);
        pts.forEach((pt) => {
          if (pt.close) return;
          const d = Math.hypot(pt.x - p.x, pt.y - p.y);
          const ww = falloff(d, r) * f;
          if (ww <= 0) return;
          if (m === "push") {
            pt.x += delta.x * ww;
            pt.y += delta.y * ww;
          } else if (m === "shrink") {
            const dir = invert ? -1 : 1;
            pt.x += (p.x - pt.x) * ww * 0.2 * dir;
            pt.y += (p.y - pt.y) * ww * 0.2 * dir;
          } else if (m === "attract") {
            const dir = invert ? -1 : 1;
            pt.x += (p.x - pt.x) * ww * 0.25 * dir;
            pt.y += (p.y - pt.y) * ww * 0.25 * dir;
          } else if (m === "roughen") {
            pt.x += (Math.random() - 0.5) * ww * 6;
            pt.y += (Math.random() - 0.5) * ww * 6;
          }
        });
        await InkEngine.run("setPath", writePath(pts));
      }
    }
    await h.syncFromEngine();
    if (ids.length) await InkEngine.call("select", ids.join(","), 0);
  }

  T.register("tweak", {
    hint: "To tweak a path by pushing, select it and drag over it.",
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      last = { x: p.x, y: p.y };
      active = true;
      await InkEngine.call("beginUndo");
    },
    async pointerMove(p, snap) {
      T.api()._tweakCursor = p;
      if (!active || !last) {
        T.api().paint();
        return;
      }
      const invert = snap && snap.shiftKey;
      const delta = { x: (p.x - last.x) * (invert ? -1 : 1), y: (p.y - last.y) * (invert ? -1 : 1) };
      last = { x: p.x, y: p.y };
      await tweakObjects(p, delta, invert);
    },
    async pointerUp() {
      active = false;
      last = null;
      await InkEngine.call("endUndo");
      await T.api().syncFromEngine();
    },
    drawOverlay() {
      const p = T.api()._tweakCursor;
      if (!p) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("circle", {
        cx: p.x, cy: p.y, r: radius(),
        fill: "rgba(43,108,176,0.08)", stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale,
      }));
    },
    MODES,
  });
})();
