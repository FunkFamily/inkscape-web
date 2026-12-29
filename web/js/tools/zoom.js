/* SPDX-License-Identifier: GPL-3.0-or-later
 * Zoom tool. Matches Inkscape src/ui/tools/zoom-tool.cpp:
 * click zooms by zoomincrement (sqrt(2)), Shift inverts, drag zooms to the box
 * with a 10 px margin (SPDesktop::set_display_area), right-click zooms out.
 */
(function () {
  const T = window.InkTools;
  let rubber = null;
  let escaped = false;

  function zoomRelative(docPt, factor) {
    const h = T.api();
    const view = h.view;
    const wrap = h.wrap;
    const next = Math.min(32, Math.max(0.1, view.scale * factor));
    const r = wrap.getBoundingClientRect();
    const clientX = r.left + view.x + docPt.x * view.scale;
    const clientY = r.top + view.y + docPt.y * view.scale;
    view.scale = next;
    view.x = clientX - r.left - docPt.x * view.scale;
    view.y = clientY - r.top - docPt.y * view.scale;
    h.paint();
  }

  function setDisplayArea(box, borderPx) {
    const h = T.api();
    const view = h.view;
    const wrap = h.wrap;
    const w = Math.max(1, wrap.clientWidth);
    const hgt = Math.max(1, wrap.clientHeight);
    const bw = Math.max(box.w, 1e-6);
    const bh = Math.max(box.h, 1e-6);
    const sx = (w - 2 * borderPx) / bw;
    const sy = (hgt - 2 * borderPx) / bh;
    view.scale = Math.min(32, Math.max(0.1, Math.min(sx, sy)));
    view.x = w / 2 - (box.x + box.w / 2) * view.scale;
    view.y = hgt / 2 - (box.y + box.h / 2) * view.scale;
    h.paint();
  }

  T.register("zoom", {
    hint: "Click or drag around an area to zoom in, Shift+Click to zoom out.",
    activate() { rubber = null; escaped = false; },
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
  });
})();
