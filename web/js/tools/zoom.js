/* SPDX-License-Identifier: GPL-3.0-or-later
 * Zoom tool. Matches Inkscape src/ui/tools/zoom-tool.cpp and SPDesktop::set_display_area:
 * click zooms by zoomincrement (sqrt(2)), Shift inverts, drag zooms to the box
 * with a 10 px margin, right-click zooms out, Shift+right-click zooms in,
 * Escape cancels the rubberband. Toolbar matches share/ui/toolbar-zoom.ui.
 */
(function () {
  const T = window.InkTools;
  let rubber = null;
  let escaped = false;
  const history = [];
  let histIndex = -1;

  function snapshotView() {
    const v = T.api().view;
    return { x: v.x, y: v.y, scale: v.scale };
  }

  function pushHistory() {
    const snap = snapshotView();
    if (histIndex >= 0) {
      const cur = history[histIndex];
      if (cur && Math.abs(cur.scale - snap.scale) < 1e-6 && Math.abs(cur.x - snap.x) < 0.5 && Math.abs(cur.y - snap.y) < 0.5) {
        return;
      }
    }
    history.splice(histIndex + 1);
    history.push(snap);
    histIndex = history.length - 1;
  }

  function restoreHistory(i) {
    if (i < 0 || i >= history.length) return;
    histIndex = i;
    const snap = history[i];
    const v = T.api().view;
    v.x = snap.x; v.y = snap.y; v.scale = snap.scale;
    T.api().paint();
  }

  function zoomRelative(docPt, factor) {
    const h = T.api();
    const view = h.view;
    const wrap = h.wrap;
    pushHistory();
    const next = Math.min(32, Math.max(0.1, view.scale * factor));
    const r = wrap.getBoundingClientRect();
    const clientX = r.left + view.x + docPt.x * view.scale;
    const clientY = r.top + view.y + docPt.y * view.scale;
    view.scale = next;
    view.x = clientX - r.left - docPt.x * view.scale;
    view.y = clientY - r.top - docPt.y * view.scale;
    pushHistory();
    h.paint();
  }

  function setDisplayArea(box, borderPx) {
    const h = T.api();
    const view = h.view;
    const wrap = h.wrap;
    pushHistory();
    const w = Math.max(1, wrap.clientWidth);
    const hgt = Math.max(1, wrap.clientHeight);
    const bw = Math.max(box.w, 1e-6);
    const bh = Math.max(box.h, 1e-6);
    const sx = (w - 2 * borderPx) / bw;
    const sy = (hgt - 2 * borderPx) / bh;
    view.scale = Math.min(32, Math.max(0.1, Math.min(sx, sy)));
    view.x = w / 2 - (box.x + box.w / 2) * view.scale;
    view.y = hgt / 2 - (box.y + box.h / 2) * view.scale;
    pushHistory();
    h.paint();
  }

  function zoomAroundCenter(scale) {
    const h = T.api();
    const wrap = h.wrap;
    const view = h.view;
    pushHistory();
    const cx = (wrap.clientWidth / 2 - view.x) / view.scale;
    const cy = (wrap.clientHeight / 2 - view.y) / view.scale;
    view.scale = Math.min(32, Math.max(0.1, scale));
    view.x = wrap.clientWidth / 2 - cx * view.scale;
    view.y = wrap.clientHeight / 2 - cy * view.scale;
    pushHistory();
    h.paint();
  }

  function drawingBox() {
    const list = T.api().scene.drawList;
    if (!list.length) {
      return { x: 0, y: 0, w: T.api().scene.width, h: T.api().scene.height };
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach((item) => {
      x0 = Math.min(x0, item.box.x0);
      y0 = Math.min(y0, item.box.y0);
      x1 = Math.max(x1, item.box.x1);
      y1 = Math.max(y1, item.box.y1);
    });
    return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }

  function pageBox() {
    const pages = T.api().pages && T.api().pages();
    if (pages && pages.length) {
      const p = pages[0];
      return { x: p.x, y: p.y, w: p.w, h: p.h };
    }
    return { x: 0, y: 0, w: T.api().scene.width, h: T.api().scene.height };
  }

  function bindToolbar() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el && !el._zoomBound) {
        el._zoomBound = true;
        el.onclick = fn;
      }
    };
    on("zoom-tool-in", () => zoomAroundCenter(T.api().view.scale * T.ZOOM_INCREMENT));
    on("zoom-tool-out", () => zoomAroundCenter(T.api().view.scale / T.ZOOM_INCREMENT));
    on("zoom-tool-1", () => zoomAroundCenter(1));
    on("zoom-tool-half", () => zoomAroundCenter(0.5));
    on("zoom-tool-double", () => zoomAroundCenter(2));
    on("zoom-tool-sel", () => {
      const box = T.api().bboxOfSelection();
      if (box) setDisplayArea(box, 10);
    });
    on("zoom-tool-draw", () => setDisplayArea(drawingBox(), 10));
    on("zoom-tool-page", () => setDisplayArea(pageBox(), 10));
    on("zoom-tool-width", () => {
      const page = pageBox();
      const wrap = T.api().wrap;
      const view = T.api().view;
      pushHistory();
      view.scale = Math.min(32, Math.max(0.1, (wrap.clientWidth - 20) / Math.max(page.w, 1e-6)));
      view.x = wrap.clientWidth / 2 - (page.x + page.w / 2) * view.scale;
      view.y = wrap.clientHeight / 2 - (page.y + page.h / 2) * view.scale;
      pushHistory();
      T.api().paint();
    });
    on("zoom-tool-center", () => {
      const page = pageBox();
      const wrap = T.api().wrap;
      const view = T.api().view;
      pushHistory();
      view.x = wrap.clientWidth / 2 - (page.x + page.w / 2) * view.scale;
      view.y = wrap.clientHeight / 2 - (page.y + page.h / 2) * view.scale;
      pushHistory();
      T.api().paint();
    });
    on("zoom-tool-prev", () => restoreHistory(histIndex - 1));
    on("zoom-tool-next", () => restoreHistory(histIndex + 1));
  }

  T.register("zoom", {
    hint: "Click or drag around an area to zoom in, Shift+Click to zoom out.",
    activate() {
      rubber = null;
      escaped = false;
      bindToolbar();
      if (!history.length) pushHistory();
    },
    deactivate() { rubber = null; },
    pointerDown(p, snap, drag) {
      escaped = false;
      if (snap.button === 2) {
        const invert = snap.shiftKey;
        zoomRelative(p, invert ? T.ZOOM_INCREMENT : 1 / T.ZOOM_INCREMENT);
        return;
      }
      if (snap.button !== 0) return;
      rubber = { start: p, current: p };
      drag.zoom = rubber;
    },
    pointerMove(p, snap, drag) {
      if (!rubber || snap.buttons === 0) return;
      if (!T.movedPastTolerance(drag.startClient, snap) && T.dist(rubber.start, p) * T.api().view.scale < T.DRAG_TOLERANCE) return;
      rubber.current = p;
      T.api().paint();
    },
    pointerUp(p, snap) {
      if (snap.button !== 0) return;
      const invert = snap.shiftKey;
      if (rubber && !escaped) {
        const moved = T.dist(rubber.start, rubber.current) * T.api().view.scale >= T.DRAG_TOLERANCE;
        if (moved && !invert) {
          const x = Math.min(rubber.start.x, rubber.current.x);
          const y = Math.min(rubber.start.y, rubber.current.y);
          setDisplayArea({
            x, y,
            w: Math.abs(rubber.current.x - rubber.start.x),
            h: Math.abs(rubber.current.y - rubber.start.y),
          }, 10);
        } else {
          zoomRelative(p, invert ? 1 / T.ZOOM_INCREMENT : T.ZOOM_INCREMENT);
        }
      }
      rubber = null;
      T.api().paint();
    },
    keyDown(evt) {
      if (evt.key === "Escape") {
        escaped = true;
        rubber = null;
        T.api().paint();
        return true;
      }
      return false;
    },
    contextMenu(evt) { evt.preventDefault(); },
    drawOverlay() {
      if (!rubber) return;
      const h = T.api();
      const x = Math.min(rubber.start.x, rubber.current.x);
      const y = Math.min(rubber.start.y, rubber.current.y);
      h.overlay.appendChild(h.svgEl("rect", {
        x, y,
        width: Math.abs(rubber.current.x - rubber.start.x),
        height: Math.abs(rubber.current.y - rubber.start.y),
        fill: "rgba(43,108,176,0.08)", stroke: "#2b6cb0", "stroke-width": 1 / h.view.scale,
      }));
    },
    zoomRelative,
    setDisplayArea,
    zoomAroundCenter,
  });
})();
