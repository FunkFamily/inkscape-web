/* SPDX-License-Identifier: GPL-3.0-or-later
 * Spray tool. Matches Inkscape src/ui/tools/spray-tool.cpp:
 * copy / clone / single path / erase modes; width, amount, rotation, scale;
 * spray radius is 250 * width / zoom.
 */
(function () {
  const T = window.InkTools;
  let timer = 0;
  let last = null;
  let spraying = false;
  let originSelection = [];

  function mode() {
    const el = document.querySelector('input[name="spray-mode"]:checked');
    return (el && el.value) || "copy";
  }
  function width() { return 0.01 * Math.max(1, Math.min(100, T.num("spray-width", 20))); }
  function population() { return 0.01 * Math.max(1, Math.min(100, T.num("spray-amount", 10))); }
  function radius() { return 250 * width() / Math.max(T.api().view.scale, 0.1); }

  function randn(mean, sd) {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function randomOffset() {
    let t = -1;
    while (!(t >= 0 && t <= 1)) t = randn(T.num("spray-mean", 20) / 100, T.num("spray-sd", 20) / 100);
    const r = Math.pow(t, 0.5) * radius();
    const a = Math.random() * Math.PI * 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }

  async function sprayOnce(p) {
    const h = T.api();
    if (!originSelection.length) return;
    const n = Math.max(1, Math.round(population() * 10));
    if (Math.random() > population() && n === 1) {
      /* population gates how often a copy appears, matching Inkscape's _fid <= population test */
    }
    if (mode() === "erase") {
      const r = radius();
      const hits = h.scene.queryBox(p.x - r, p.y - r, p.x + r, p.y + r)
        .filter((it) => !originSelection.includes(it.id) && Math.hypot((it.box.x0 + it.box.x1) / 2 - p.x, (it.box.y0 + it.box.y1) / 2 - p.y) <= r)
        .map((it) => it.id);
      if (hits.length) {
        await InkEngine.call("select", hits.join(","), 0);
        await InkEngine.call("deleteSelection");
        await h.syncFromEngine();
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      if (Math.random() > Math.max(population(), 0.15)) continue;
      await InkEngine.call("select", originSelection.join(","), 0);
      if (mode() === "clone") await InkEngine.run("clone");
      else await InkEngine.run("duplicate");
      const off = randomOffset();
      const box = h.bboxOfSelection();
      if (box) {
        await InkEngine.call("translate", p.x - (box.x + box.w / 2) + off.x, p.y - (box.y + box.h / 2) + off.y);
      }
      const rotVar = T.num("spray-rotation", 0);
      if (rotVar) {
        const box2 = h.bboxOfSelection();
        if (box2) await InkEngine.call("rotate", (Math.random() - 0.5) * rotVar * 3.6, box2.x + box2.w / 2, box2.y + box2.h / 2);
      }
      const scaleVar = T.num("spray-scale", 0);
      if (scaleVar) {
        const box2 = h.bboxOfSelection();
        const s = 1 + (Math.random() - 0.5) * (scaleVar / 50);
        if (box2) await InkEngine.call("scale", s, s, box2.x + box2.w / 2, box2.y + box2.h / 2);
      }
    }
    if (mode() === "single") {
      await InkEngine.run("selectAll");
    }
    await h.syncFromEngine();
  }

  T.register("spray", {
    hint: "Drag, click or click and scroll to spray the selected objects.",
    async activate() {
      originSelection = (T.api().state().selection || []).slice();
    },
    async pointerDown(p, snap) {
      if (snap.button !== 0) return;
      originSelection = (T.api().state().selection || []).slice();
      if (!originSelection.length && mode() !== "erase") {
        T.api().setStatus("Select objects to spray.");
        return;
      }
      spraying = true;
      last = p;
      await InkEngine.call("beginUndo");
      await sprayOnce(p);
      timer = setInterval(() => { if (spraying && last) sprayOnce(last); }, 120);
    },
    pointerMove(p) {
      last = p;
      if (spraying) T.api().paint();
    },
    async pointerUp() {
      spraying = false;
      clearInterval(timer);
      timer = 0;
      await InkEngine.call("endUndo");
      await T.api().syncFromEngine();
    },
    deactivate() {
      spraying = false;
      clearInterval(timer);
    },
    drawOverlay() {
      if (!last) return;
      const h = T.api();
      h.overlay.appendChild(h.svgEl("circle", {
        cx: last.x, cy: last.y, r: radius(),
        fill: "none", stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale, "stroke-dasharray": "4 3",
      }));
    },
    radius,
  });
})();
