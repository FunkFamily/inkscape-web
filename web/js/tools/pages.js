/* SPDX-License-Identifier: GPL-3.0-or-later
 * Pages tool. Matches Inkscape src/ui/tools/pages-tool.cpp and page-manager.cpp:
 * drag on empty canvas creates a page; pages are stored as <view viewBox="x y w h"> in defs;
 * click selects a page; drag moves it; Delete removes the selected page.
 */
(function () {
  const T = window.InkTools;
  let selected = 0;
  let draft = null;
  let moving = null;
  let resizing = null;

  function hitResize(p, pg) {
    const tol = 8 / T.api().view.scale;
    const corners = [
      { k: "nw", x: pg.x, y: pg.y },
      { k: "ne", x: pg.x + pg.w, y: pg.y },
      { k: "sw", x: pg.x, y: pg.y + pg.h },
      { k: "se", x: pg.x + pg.w, y: pg.y + pg.h },
    ];
    return corners.find((c) => T.dist(p, c) <= tol) || null;
  }

  function parsePages(defs, docW, docH) {
    const pages = [];
    const re = /<view\b[^>]*>/g;
    let m;
    const src = defs || "";
    while ((m = re.exec(src))) {
      const tag = m[0];
      const vb = /viewBox="([^"]+)"/.exec(tag);
      const id = /id="([^"]+)"/.exec(tag);
      if (!vb) continue;
      const p = vb[1].trim().split(/[\s,]+/).map(Number);
      if (p.length < 4) continue;
      pages.push({ id: id ? id[1] : ("page" + (pages.length + 1)), x: p[0], y: p[1], w: p[2], h: p[3] });
    }
    if (!pages.length) pages.push({ id: "page1", x: 0, y: 0, w: docW || 800, h: docH || 600 });
    return pages;
  }

  async function writePages(pages) {
    let defs = (await InkEngine.query("defs")) || "<defs id=\"defs1\"></defs>";
    defs = defs.replace(/<view\b[^>]*\/>/g, "").replace(/<view\b[^>]*>[\s\S]*?<\/view>/g, "");
    const xml = pages.map((pg, i) =>
      '<view id="' + (pg.id || ("page" + (i + 1))) + '" viewBox="' + pg.x + " " + pg.y + " " + pg.w + " " + pg.h + '"/>'
    ).join("");
    if (!/<\/defs>/.test(defs)) defs = "<defs id=\"defs1\">" + defs + "</defs>";
    defs = defs.replace(/<\/defs>/, xml + "</defs>");
    await InkEngine.run("setDefs", defs);
    T.api().setPages(pages);
    await T.api().syncFromEngine();
  }

  function pageUnder(p) {
    const pages = T.api().pages();
    for (let i = pages.length - 1; i >= 0; i--) {
      const pg = pages[i];
      if (p.x >= pg.x && p.x <= pg.x + pg.w && p.y >= pg.y && p.y <= pg.y + pg.h) return i;
    }
    return -1;
  }

  async function refreshFromDefs() {
    const h = T.api();
    const defs = (await InkEngine.query("defs")) || h.scene.defs || "";
    const pages = parsePages(defs, h.scene.width, h.scene.height);
    h.setPages(pages);
  }

  T.register("pages", {
    hint: "Create and manage pages.",
    async activate() {
      await refreshFromDefs();
      const btn = document.getElementById("pages-new");
      if (btn && !btn._bound) {
        btn._bound = true;
        btn.onclick = async () => {
          const h = T.api();
          const pages = h.pages().map((pg) => ({ ...pg }));
          const last = pages[pages.length - 1] || { x: 0, y: 0, w: h.scene.width, h: h.scene.height };
          pages.push({ id: "page" + (pages.length + 1), x: last.x + last.w + 20, y: last.y, w: last.w, h: last.h });
          selected = pages.length - 1;
          await writePages(pages);
        };
      }
      T.api().paint();
    },
    pointerDown(p, snap) {
      if (snap.button !== 0) return;
      const i = pageUnder(p);
      if (i >= 0) {
        selected = i;
        const handle = hitResize(p, T.api().pages()[i]);
        if (handle) resizing = { i, k: handle.k };
        else moving = { i, last: { x: p.x, y: p.y } };
      } else {
        draft = { start: { x: p.x, y: p.y }, current: { x: p.x, y: p.y } };
      }
      T.api().paint();
    },
    pointerMove(p) {
      if (draft) {
        draft.current = { x: p.x, y: p.y };
        T.api().paint();
      } else if (resizing) {
        const pages = T.api().pages().map((pg) => ({ ...pg }));
        const pg = pages[resizing.i];
        if (resizing.k.includes("w")) { pg.w += pg.x - p.x; pg.x = p.x; }
        if (resizing.k.includes("e")) pg.w = p.x - pg.x;
        if (resizing.k.includes("n")) { pg.h += pg.y - p.y; pg.y = p.y; }
        if (resizing.k.includes("s")) pg.h = p.y - pg.y;
        pg.w = Math.max(1, pg.w);
        pg.h = Math.max(1, pg.h);
        T.api().setPages(pages);
        T.api().paint();
      } else if (moving) {
        const pages = T.api().pages().map((pg) => ({ ...pg }));
        const dx = p.x - moving.last.x;
        const dy = p.y - moving.last.y;
        pages[moving.i].x += dx;
        pages[moving.i].y += dy;
        moving.last = { x: p.x, y: p.y };
        T.api().setPages(pages);
        T.api().paint();
      }
    },
    async pointerUp(p, snap, drag) {
      const h = T.api();
      if (draft) {
        const moved = drag && T.movedPastTolerance(drag.startClient, snap);
        if (moved) {
          const x = Math.min(draft.start.x, p.x);
          const y = Math.min(draft.start.y, p.y);
          const w = Math.abs(p.x - draft.start.x);
          const hgt = Math.abs(p.y - draft.start.y);
          let pages = h.pages().map((pg) => ({ ...pg }));
          if (pages.length === 1 && pages[0].x === 0 && pages[0].y === 0 &&
              pages[0].w === h.scene.width && pages[0].h === h.scene.height) {
            /* enablePages: keep the viewBox page, then add the drawn page */
          }
          pages.push({ id: "page" + (pages.length + 1), x, y, w, h: hgt });
          selected = pages.length - 1;
          await writePages(pages);
        }
        draft = null;
      } else if (moving || resizing) {
        await writePages(h.pages());
        moving = null;
        resizing = null;
      }
      h.paint();
    },
    async keyDown(evt) {
      if (evt.key === "Delete" || evt.key === "Backspace") {
        const pages = T.api().pages().filter((_, i) => i !== selected);
        if (!pages.length) pages.push({ id: "page1", x: 0, y: 0, w: T.api().scene.width, h: T.api().scene.height });
        selected = Math.max(0, selected - 1);
        await writePages(pages);
        return true;
      }
      return false;
    },
    drawOverlay() {
      const h = T.api();
      h.pages().forEach((pg, i) => {
        h.overlay.appendChild(h.svgEl("rect", {
          x: pg.x, y: pg.y, width: pg.w, height: pg.h,
          fill: "none",
          stroke: i === selected ? "#1a73e8" : "#888",
          "stroke-width": (i === selected ? 1.6 : 1) / h.view.scale,
        }));
      });
      if (draft) {
        const x = Math.min(draft.start.x, draft.current.x);
        const y = Math.min(draft.start.y, draft.current.y);
        h.overlay.appendChild(h.svgEl("rect", {
          x, y,
          width: Math.abs(draft.current.x - draft.start.x),
          height: Math.abs(draft.current.y - draft.start.y),
          fill: "rgba(26,115,232,0.08)", stroke: "#1a73e8", "stroke-width": 1 / h.view.scale,
        }));
      }
    },
    parsePages,
    writePages,
  });
})();
